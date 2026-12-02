import { NextResponse } from 'next/server'
import { recordClubJobInvoiceStkCallback } from '@/modules/creators-club/job-invoice-service'
import { ClubServiceError } from '@/modules/creators-club/service'
import { MpesaProviderError } from '@/modules/finance/mpesa-provider'
import { authorizeClubWebhook, readBoundedJson } from '@/modules/creators-club/webhook-security'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'no-store, max-age=0' }

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params
  const auth = await authorizeClubWebhook(request, token, 'stk-result')
  if (!auth.authorized) return NextResponse.json({ ResultCode: 1, ResultDesc: auth.message }, { status: auth.status, headers })
  if (!(request.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Invalid callback request.' }, { status: 400, headers })
  }
  try {
    const result = await recordClubJobInvoiceStkCallback(await readBoundedJson(request, 16_384))
    return NextResponse.json({ ResultCode: 0, ResultDesc: result.outcome }, { headers })
  } catch (error) {
    if (error instanceof MpesaProviderError) return NextResponse.json({ ResultCode: 1, ResultDesc: 'Payment confirmation is pending.' }, { status: 503, headers })
    if (error instanceof Error && error.message === 'Request body too large.') return NextResponse.json({ ResultCode: 1, ResultDesc: 'Callback payload is too large.' }, { status: 413, headers })
    return NextResponse.json({ ResultCode: 1, ResultDesc: error instanceof ClubServiceError ? 'Callback could not be matched to a valid invoice.' : 'Payment callback could not be processed.' }, { status: error instanceof ClubServiceError ? 400 : 500, headers })
  }
}
