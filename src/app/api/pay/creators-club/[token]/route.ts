import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { readBoundedJson } from '@/lib/read-bounded-json'
import { requestIdentity } from '@/lib/rate-limit'
import { getPublicClubJobInvoiceStatus, rateLimitClubInvoiceRequest, startClubJobInvoicePayment } from '@/modules/creators-club/job-invoice-service'
import { ClubServiceError } from '@/modules/creators-club/service'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store, max-age=0' }
type RouteContext = { params: Promise<{ token: string }> }

export async function GET(_request: Request, context: RouteContext) {
  const { token } = await context.params
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return NextResponse.json({ error: 'Payment link not found.' }, { status: 404, headers })
  const result = await rateLimitClubInvoiceRequest('status', createHash('sha256').update(token).digest('hex'), 90, 60_000)
  if (!result.allowed) return NextResponse.json({ error: 'Too many status checks. Try again shortly.' }, { status: 429, headers })
  const invoice = await getPublicClubJobInvoiceStatus(token)
  if (!invoice) return NextResponse.json({ error: 'Payment link not found.' }, { status: 404, headers })
  return NextResponse.json(invoice, { headers })
}

export async function POST(request: Request, context: RouteContext) {
  const { token } = await context.params
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return NextResponse.json({ error: 'Payment link not found.' }, { status: 404, headers })
  if (!(request.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: 'Send a JSON payment request.' }, { status: 415, headers })
  }
  const ipLimit = await rateLimitClubInvoiceRequest('start-ip', requestIdentity(request), 20, 15 * 60_000)
  const linkLimit = await rateLimitClubInvoiceRequest('start-link', createHash('sha256').update(token).digest('hex'), 4, 10 * 60_000)
  if (!ipLimit.allowed || !linkLimit.allowed) return NextResponse.json({ error: 'Too many payment attempts. Try again later.' }, { status: 429, headers })
  try {
    const body = await readBoundedJson(request, 2048)
    if (!body || typeof body !== 'object' || Array.isArray(body) || typeof (body as { phone?: unknown }).phone !== 'string') {
      return NextResponse.json({ error: 'Enter a valid M-Pesa phone number.' }, { status: 400, headers })
    }
    const result = await startClubJobInvoicePayment(token, (body as { phone: string }).phone)
    return NextResponse.json(result, { headers })
  } catch (error) {
    if (error instanceof Error && error.message === 'Request body too large.') return NextResponse.json({ error: 'Payment request is too large.' }, { status: 413, headers })
    const current = await getPublicClubJobInvoiceStatus(token).catch(() => null)
    if (current?.status === 'PROCESSING') {
      return NextResponse.json({ status: 'PROCESSING', message: current.message || 'M-Pesa request status is being checked. Do not retry the payment.' }, { status: 202, headers })
    }
    return NextResponse.json({ error: error instanceof ClubServiceError ? error.message : 'Could not start the payment. Try again later.' }, { status: 400, headers })
  }
}
