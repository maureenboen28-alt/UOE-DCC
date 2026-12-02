import 'server-only'
import { Buffer } from 'node:buffer'

export async function sendClubPaymentReceipt(input: { phone: string; amount: number; receipt: string }) {
  const username = process.env.CLUB_SMS_USERNAME
  const apiKey = process.env.CLUB_SMS_API_KEY
  const sender = process.env.CLUB_SMS_SENDER_ID
  const environment = process.env.CLUB_SMS_ENV ?? 'sandbox'
  if (!username || !apiKey || environment === 'disabled') return { sent: false, reason: 'not_configured' as const }
  if (environment !== 'sandbox' && environment !== 'production') return { sent: false, reason: 'invalid_environment' as const }
  const endpoint = environment === 'sandbox' ? 'https://api.sandbox.africastalking.com/version1/messaging' : 'https://api.africastalking.com/version1/messaging'
  const body = new URLSearchParams({ username, to: input.phone, message: `Creators Club: KES ${input.amount} paid. M-Pesa receipt ${input.receipt}.` })
  if (sender) body.set('from', sender)
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${username}:${apiKey}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) return { sent: false, reason: 'provider_error' as const }
    return { sent: true, reason: 'sent' as const }
  } catch {
    return { sent: false, reason: 'provider_error' as const }
  }
}

export async function sendClubTextMessage(input: { phone: string; message: string }) {
  const username = process.env.CLUB_SMS_USERNAME
  const apiKey = process.env.CLUB_SMS_API_KEY
  const sender = process.env.CLUB_SMS_SENDER_ID
  const environment = process.env.CLUB_SMS_ENV ?? 'sandbox'
  if (!username || !apiKey || environment === 'disabled') return { sent: false, reason: 'not_configured' as const }
  if (environment !== 'sandbox' && environment !== 'production') return { sent: false, reason: 'invalid_environment' as const }
  const endpoint = environment === 'sandbox' ? 'https://api.sandbox.africastalking.com/version1/messaging' : 'https://api.africastalking.com/version1/messaging'
  const body = new URLSearchParams({ username, to: input.phone, message: input.message.slice(0, 480) })
  if (sender) body.set('from', sender)
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${username}:${apiKey}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body, cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    return response.ok ? { sent: true, reason: 'sent' as const } : { sent: false, reason: 'provider_error' as const }
  } catch { return { sent: false, reason: 'provider_error' as const } }
}
