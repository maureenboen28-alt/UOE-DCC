import { NextResponse } from 'next/server'
import { sendClubDeadlineReminders } from '@/modules/creators-club/notifications-service'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: { 'Cache-Control': 'no-store' } })
  try { return NextResponse.json(await sendClubDeadlineReminders(), { headers: { 'Cache-Control': 'no-store' } }) }
  catch (error) { console.error('Creators Club deadline notifications failed.', error); return NextResponse.json({ error: 'Could not send deadline notifications.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } }) }
}
