import 'server-only'
import { randomUUID } from 'node:crypto'
import { timingSafeEqual } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { normalizeKenyanPhone } from '@/lib/validation/phone'

export class ClubDarajaError extends Error {
  constructor(message: string, public outcomeUncertain = false) { super(message) }
}

type DarajaConfig = { baseUrl: string; key: string; secret: string; shortcode: string; initiator: string; credential: string; callbackToken: string; origin: string }

function config(): DarajaConfig {
  const environment = process.env.MPESA_ENV
  const key = process.env.MPESA_CONSUMER_KEY
  const secret = process.env.MPESA_CONSUMER_SECRET
  const shortcode = process.env.MPESA_SHORTCODE
  const initiator = process.env.CLUB_MPESA_B2C_INITIATOR
  const credential = process.env.CLUB_MPESA_B2C_SECURITY_CREDENTIAL
  const callbackToken = process.env.CLUB_MPESA_CALLBACK_TOKEN || process.env.MPESA_CALLBACK_TOKEN
  const appUrl = process.env.AUTH_URL
  if ((environment !== 'sandbox' && environment !== 'production') || !key || !secret || !shortcode || !initiator || !credential || !callbackToken || !/^[A-Za-z0-9_-]{32,128}$/.test(callbackToken) || !appUrl) {
    throw new ClubDarajaError('Creators Club Daraja payout settings are incomplete.')
  }
  try {
    const origin = new URL(appUrl)
    if (origin.protocol !== 'https:') throw new Error('HTTPS required')
    return { baseUrl: environment === 'sandbox' ? 'https://sandbox.safaricom.co.ke' : 'https://api.safaricom.co.ke', key, secret, shortcode, initiator, credential, callbackToken, origin: origin.origin }
  } catch {
    throw new ClubDarajaError('Creators Club Daraja callbacks require a valid HTTPS AUTH_URL.')
  }
}

export function isClubPayoutMockEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.CLUB_MPESA_MOCK_MODE === 'true'
}

async function requestJson(url: string, init: RequestInit) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)
  let response: Response
  try { response = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' }) }
  catch { throw new ClubDarajaError('Daraja could not be reached; check the transaction callback before retrying.', true) }
  finally { clearTimeout(timeout) }
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok || !data || typeof data !== 'object' || Array.isArray(data)) throw new ClubDarajaError('Daraja returned an unsuccessful or invalid response.', true)
  return data as Record<string, unknown>
}

async function token(cfg: DarajaConfig) {
  const auth = Buffer.from(`${cfg.key}:${cfg.secret}`).toString('base64')
  const result = await requestJson(`${cfg.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${auth}` } })
  if (typeof result.access_token !== 'string') throw new ClubDarajaError('Daraja authentication failed.')
  return result.access_token
}

export async function initiateClubB2CPayout(input: { amount: number; phone: string; reference: string }) {
  if (isClubPayoutMockEnabled()) return { conversationId: `MOCK-${randomUUID()}`, originatorConversationId: `MOCK-${randomUUID()}`, mock: true }
  const cfg = config()
  const phone = normalizeKenyanPhone(input.phone)
  if (!phone) throw new ClubDarajaError('Creator has an invalid Kenyan M-Pesa number.')
  const bearer = await token(cfg)
  const result = await requestJson(`${cfg.baseUrl}/mpesa/b2c/v1/paymentrequest`, {
    method: 'POST', headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      InitiatorName: cfg.initiator,
      SecurityCredential: cfg.credential,
      CommandID: 'BusinessPayment',
      Amount: input.amount,
      PartyA: cfg.shortcode,
      PartyB: phone,
      Remarks: 'Content Creators Club payout',
      QueueTimeOutURL: `${cfg.origin}/api/creators-club/mpesa/b2c/timeout/${cfg.callbackToken}`,
      ResultURL: `${cfg.origin}/api/creators-club/mpesa/b2c/result/${cfg.callbackToken}`,
      Occasion: input.reference.slice(0, 80),
    }),
  })
  if (typeof result.ConversationID !== 'string' || typeof result.OriginatorConversationID !== 'string') throw new ClubDarajaError('Daraja did not return payout conversation identifiers.', true)
  return { conversationId: result.ConversationID, originatorConversationId: result.OriginatorConversationID, mock: false }
}

export async function registerClubC2BUrls() {
  const cfg = config()
  const bearer = await token(cfg)
  return requestJson(`${cfg.baseUrl}/mpesa/c2b/v1/registerurl`, {
    method: 'POST', headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ShortCode: cfg.shortcode,
      ResponseType: 'Completed',
      ConfirmationURL: `${cfg.origin}/api/creators-club/mpesa/c2b/confirmation/${cfg.callbackToken}`,
      ValidationURL: `${cfg.origin}/api/creators-club/mpesa/c2b/validation/${cfg.callbackToken}`,
    }),
  })
}

export function isClubDarajaCallbackTokenValid(provided: string) {
  const expected = process.env.CLUB_MPESA_CALLBACK_TOKEN || process.env.MPESA_CALLBACK_TOKEN
  if (!expected || !/^[A-Za-z0-9_-]{32,128}$/.test(expected)) return false
  const left = Buffer.from(expected)
  const right = Buffer.from(provided)
  return left.length === right.length && timingSafeEqual(left, right)
}

