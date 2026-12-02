import { NextResponse } from 'next/server'
import { processClubPayoutQueue } from '@/modules/creators-club/mpesa-service'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try { return NextResponse.json(await processClubPayoutQueue()) }
  catch { return NextResponse.json({ error: 'Payout queue processing failed.' }, { status: 500 }) }
}
