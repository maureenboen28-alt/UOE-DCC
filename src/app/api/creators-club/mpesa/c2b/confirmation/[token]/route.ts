import { NextResponse } from 'next/server'
import { authorizeClubWebhook, readBoundedJson } from '@/modules/creators-club/webhook-security'
import { recordClubC2BPayment } from '@/modules/creators-club/mpesa-service'

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params
  const auth = await authorizeClubWebhook(request, token, 'c2b-confirmation')
  if (!auth.authorized) return NextResponse.json({ ResultCode: 1, ResultDesc: auth.message }, { status: auth.status })
  try {
    const result = await recordClubC2BPayment(await readBoundedJson(request))
    return NextResponse.json({ ResultCode: 0, ResultDesc: result.duplicate ? 'Duplicate receipt' : 'Accepted' })
  } catch (error) {
    if (error instanceof Error && error.message === 'Request body too large.') return NextResponse.json({ ResultCode: 1, ResultDesc: 'Payload too large' }, { status: 413 })
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Invalid payment callback' }, { status: 400 })
  }
}
