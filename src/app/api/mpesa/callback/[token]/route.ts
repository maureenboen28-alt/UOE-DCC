import { NextResponse } from 'next/server'
import { handleMpesaCallback, OnlinePaymentError } from '@/modules/finance/online-payment-service'
import { isCallbackTokenValid } from '@/modules/finance/mpesa-rules'

const noStore = { 'Cache-Control': 'no-store, max-age=0' }

type RouteContext = { params: Promise<{ token: string }> }

export async function POST(request: Request, context: RouteContext) {
  const { token } = await context.params
  if (!isCallbackTokenValid(process.env.MPESA_CALLBACK_TOKEN, token)) {
    return NextResponse.json({ error: 'Callback not authorized.' }, { status: 404, headers: noStore })
  }
  const contentType = request.headers.get('content-type') ?? ''
  const contentLength = Number(request.headers.get('content-length') ?? 0)
  if (!contentType.toLowerCase().includes('application/json') || contentLength > 16_384) {
    return NextResponse.json({ error: 'Invalid callback request.' }, { status: 400, headers: noStore })
  }
  let payload: unknown
  try {
    const body = await request.text()
    if (body.length > 16_384) return NextResponse.json({ error: 'Callback is too large.' }, { status: 413, headers: noStore })
    payload = JSON.parse(body)
  } catch {
    return NextResponse.json({ error: 'Invalid callback body.' }, { status: 400, headers: noStore })
  }
  try {
    const result = await handleMpesaCallback(payload)
    return NextResponse.json({ ResultCode: 0, ResultDesc: result.outcome }, { headers: noStore })
  } catch (error) {
    if (error instanceof OnlinePaymentError && error.retryable) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: 'Payment confirmation is pending.' }, { status: 503, headers: noStore })
    }
    if (error instanceof OnlinePaymentError) {
      return NextResponse.json({ ResultCode: 1, ResultDesc: 'Payment confirmation was rejected.' }, { status: 400, headers: noStore })
    }
    return NextResponse.json({ ResultCode: 1, ResultDesc: 'Payment confirmation could not be processed.' }, { status: 500, headers: noStore })
  }
}
