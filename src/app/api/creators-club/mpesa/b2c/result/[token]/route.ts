import { NextResponse } from 'next/server'
import { authorizeClubWebhook, readBoundedJson } from '@/modules/creators-club/webhook-security'
import { recordClubB2CResult } from '@/modules/creators-club/mpesa-service'

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params
  const auth = await authorizeClubWebhook(request, token, 'b2c-result')
  if (!auth.authorized) return NextResponse.json({ ResultCode: 1, ResultDesc: auth.message }, { status: auth.status })
  try {
    await recordClubB2CResult(token, await readBoundedJson(request))
    return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' })
  } catch (error) {
    if (error instanceof Error && error.message === 'Request body too large.') return NextResponse.json({ ResultCode: 1, ResultDesc: 'Payload too large' }, { status: 413 })
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Invalid payout callback' }, { status: 400 })
  }
}
