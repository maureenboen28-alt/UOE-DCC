import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireClubActor, ClubServiceError } from '@/modules/creators-club/service'
import { canManageClubPayments } from '@/modules/creators-club/rules'
import { clubExpenseReceiptStorage } from '@/modules/festivals/storage'
import { consumeRateLimit } from '@/lib/rate-limit'
import { readBoundedJson } from '@/lib/read-bounded-json'

const inputSchema = z.object({ fileName: z.string().trim().min(1).max(160), contentType: z.enum(['application/pdf', 'image/jpeg', 'image/png']), sizeBytes: z.number().int().positive().max(10 * 1024 * 1024) })

export async function POST(request: Request) {
  try {
    const { actor, roles } = await requireClubActor()
    if (!canManageClubPayments(roles)) return NextResponse.json({ error: 'Finance access is required.' }, { status: 403 })
    const limit = await consumeRateLimit('club-receipt-upload', actor.id, 10, 60 * 60_000)
    if (!limit.allowed) return NextResponse.json({ error: 'Upload limit reached. Try again later.' }, { status: 429 })
    const length = Number(request.headers.get('content-length') || 0)
    if (length > 4_000) return NextResponse.json({ error: 'Invalid upload request.' }, { status: 413 })
    const parsed = inputSchema.safeParse(await readBoundedJson(request, 4_000))
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid file.' }, { status: 400 })
    const extension = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[parsed.data.contentType]
    const safeName = parsed.data.fileName.normalize('NFKC').replace(/[^A-Za-z0-9._-]/g, '_').slice(-100) || `receipt.${extension}`
    const storageKey = `club-expenses/${actor.id}/${randomUUID()}/${safeName}`
    const uploadUrl = await clubExpenseReceiptStorage.createUploadUrl(storageKey, parsed.data.contentType)
    return NextResponse.json({ uploadUrl, storageKey, fileName: safeName, contentType: parsed.data.contentType, sizeBytes: parsed.data.sizeBytes }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof Error && error.message === 'Request body too large.') return NextResponse.json({ error: 'Invalid upload request.' }, { status: 413 })
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid upload request.' }, { status: 400 })
    const status = error instanceof ClubServiceError ? 403 : 500
    return NextResponse.json({ error: error instanceof ClubServiceError ? error.message : 'Could not prepare private receipt upload.' }, { status })
  }
}
