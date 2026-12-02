import 'server-only'
import { Buffer } from 'node:buffer'
import { normalizeKenyanPhone } from '@/lib/validation/phone'

export class MpesaProviderError extends Error {
  constructor(message: string, public readonly outcomeUncertain = false) {
    super(message)
  }
}

type MpesaConfig = {
  environment: 'sandbox' | 'production'
  baseUrl: string
  consumerKey: string
  consumerSecret: string
  shortcode: string
  passkey: string
  callbackUrl: string | null
}

type MpesaResponse = Record<string, unknown>

function getConfig(): MpesaConfig {
  const environment = process.env.MPESA_ENV
  const consumerKey = process.env.MPESA_CONSUMER_KEY
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET
  const shortcode = process.env.MPESA_SHORTCODE
  const passkey = process.env.MPESA_PASSKEY
  const callbackToken = process.env.MPESA_CALLBACK_TOKEN
  const appUrl = process.env.AUTH_URL
  if ((environment !== 'sandbox' && environment !== 'production')
    || !consumerKey || !consumerSecret || !shortcode || !passkey) {
    throw new MpesaProviderError('Online M-Pesa payments are not configured.')
  }
  const baseUrl = environment === 'sandbox' ? 'https://sandbox.safaricom.co.ke' : 'https://api.safaricom.co.ke'
  let callbackUrl: string | null = null
  try {
    if (callbackToken && /^[A-Za-z0-9_-]{32,128}$/.test(callbackToken) && appUrl) {
      const origin = new URL(appUrl)
      if (origin.protocol === 'https:') callbackUrl = new URL(`/api/mpesa/callback/${callbackToken}`, origin).toString()
    }
  } catch { /* The registration flow reports a missing public callback when initiated. */ }
  return { environment, baseUrl, consumerKey, consumerSecret, shortcode, passkey, callbackUrl }
}

export function isMpesaConfigured() {
  try {
    return Boolean(getConfig().callbackUrl)
  } catch {
    return false
  }
}

async function fetchJson(url: string, init: RequestInit): Promise<MpesaResponse> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)
  let response: Response
  try {
    response = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
  } catch {
    throw new MpesaProviderError('M-Pesa is temporarily unavailable. The payment was not confirmed.')
  } finally {
    clearTimeout(timeout)
  }
  if (!response.ok) throw new MpesaProviderError('M-Pesa is temporarily unavailable. The payment was not confirmed.')
  const result: unknown = await response.json()
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new MpesaProviderError('M-Pesa returned an invalid response.')
  }
  return result as MpesaResponse
}

async function accessToken(config: MpesaConfig) {
  const credentials = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString('base64')
  const result = await fetchJson(`${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    method: 'GET',
    headers: { Authorization: `Basic ${credentials}` },
  })
  if (typeof result.access_token !== 'string' || !result.access_token) {
    throw new MpesaProviderError('M-Pesa authentication failed.')
  }
  return result.access_token
}

function timestamp(now: Date) {
  const parts = new Map(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now).map((part) => [part.type, part.value]))
  return `${parts.get('year')}${parts.get('month')}${parts.get('day')}${parts.get('hour')}${parts.get('minute')}${parts.get('second')}`
}

function password(shortcode: string, passkey: string, time: string) {
  return Buffer.from(`${shortcode}${passkey}${time}`).toString('base64')
}

function normalizePhone(phone: string) {
  const normalized = normalizeKenyanPhone(phone)
  if (!normalized) throw new MpesaProviderError('Enter a valid Kenyan M-Pesa phone number.')
  return normalized
}

export async function initiateStkPush(input: {
  amount: number
  phone: string
  accountReference: string
  callbackUrl?: string
  transactionDesc?: string
}) {
  const config = getConfig()
  const callbackUrl = input.callbackUrl ?? config.callbackUrl
  if (!callbackUrl) throw new MpesaProviderError('Online M-Pesa payments require a public HTTPS callback URL.')
  const token = await accessToken(config)
  const time = timestamp(new Date())
  const phone = normalizePhone(input.phone)
  let result: MpesaResponse
  try {
    result = await fetchJson(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        BusinessShortCode: config.shortcode,
        Password: password(config.shortcode, config.passkey, time),
        Timestamp: time,
        TransactionType: 'CustomerPayBillOnline',
        Amount: input.amount,
        PartyA: phone,
        PartyB: config.shortcode,
        PhoneNumber: phone,
        CallBackURL: callbackUrl,
        AccountReference: input.accountReference.slice(0, 12),
        TransactionDesc: input.transactionDesc ?? 'Club registration',
      }),
    })
  } catch (error) {
    if (error instanceof MpesaProviderError) {
      throw new MpesaProviderError('M-Pesa did not confirm whether it started the request. Do not retry until its status is checked.', true)
    }
    throw error
  }
  if (result.ResponseCode !== '0'
    || typeof result.CheckoutRequestID !== 'string'
    || typeof result.MerchantRequestID !== 'string') {
    throw new MpesaProviderError('M-Pesa could not start the payment request.')
  }
  return {
    checkoutRequestId: result.CheckoutRequestID,
    merchantRequestId: result.MerchantRequestID,
  }
}

export async function verifyStkPushSuccess(checkoutRequestId: string) {
  const config = getConfig()
  const token = await accessToken(config)
  const time = timestamp(new Date())
  const result = await fetchJson(`${config.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: config.shortcode,
      Password: password(config.shortcode, config.passkey, time),
      Timestamp: time,
      CheckoutRequestID: checkoutRequestId,
    }),
  })
  if (result.ResponseCode !== '0' || String(result.ResultCode) !== '0') {
    throw new MpesaProviderError('M-Pesa has not confirmed this payment yet.')
  }
}
