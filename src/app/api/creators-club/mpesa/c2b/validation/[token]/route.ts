import { NextResponse } from 'next/server'
import { authorizeClubWebhook, readBoundedJson } from '@/modules/creators-club/webhook-security'

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params
  const auth = await authorizeClubWebhook(request, token, 'c2b-validation')
  if (!auth.authorized) return NextResponse.json({ ResultCode: 1, ResultDesc: auth.message }, { status: auth.status })
  try { await readBoundedJson(request) } catch { return NextResponse.json({ ResultCode: 1, ResultDesc: 'Invalid callback payload' }, { status: 400 }) }
  return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' })
}
