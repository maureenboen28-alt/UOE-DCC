import { z } from 'zod'
import { timingSafeEqual } from 'node:crypto'

const callbackValue = z.union([z.string(), z.number()])
const stkCallbackSchema = z.object({
  Body: z.object({
    stkCallback: z.object({
      MerchantRequestID: z.string().min(1).max(200),
      CheckoutRequestID: z.string().min(1).max(200),
      ResultCode: z.union([z.number().int(), z.string().regex(/^-?\d+$/)]),
      ResultDesc: z.string().max(500),
      CallbackMetadata: z.object({ Item: z.array(z.object({ Name: z.string(), Value: callbackValue }).passthrough()) }).optional(),
    }).passthrough(),
  }).passthrough(),
}).passthrough()

export type ParsedStkCallback = {
  merchantRequestId: string
  checkoutRequestId: string
  resultCode: number
  resultDescription: string
  amount: number | null
  receipt: string | null
  phone: string | null
}

export function parseStkCallback(payload: unknown): ParsedStkCallback | null {
  const parsed = stkCallbackSchema.safeParse(payload)
  if (!parsed.success) return null
  const callback = parsed.data.Body.stkCallback
  const values = new Map(callback.CallbackMetadata?.Item.map((item) => [item.Name, item.Value]) ?? [])
  const amountValue = values.get('Amount')
  const receiptValue = values.get('MpesaReceiptNumber')
  const phoneValue = values.get('PhoneNumber')
  const amount = typeof amountValue === 'number' ? amountValue : typeof amountValue === 'string' ? Number(amountValue) : null
  return {
    merchantRequestId: callback.MerchantRequestID,
    checkoutRequestId: callback.CheckoutRequestID,
    resultCode: Number(callback.ResultCode),
    resultDescription: callback.ResultDesc,
    amount: amount !== null && Number.isSafeInteger(amount) && amount >= 0 ? amount : null,
    receipt: typeof receiptValue === 'string' ? receiptValue : null,
    phone: typeof phoneValue === 'string' || typeof phoneValue === 'number' ? String(phoneValue) : null,
  }
}

export function callbackMatchesPayment(input: {
  callback: ParsedStkCallback
  amount: number
  phone: string
  merchantRequestId: string
  checkoutRequestId: string
}) {
  return input.callback.resultCode === 0
    && input.callback.checkoutRequestId === input.checkoutRequestId
    && input.callback.merchantRequestId === input.merchantRequestId
    && input.callback.amount === input.amount
    && input.callback.phone === input.phone
    && Boolean(input.callback.receipt?.trim())
}

export function isCallbackTokenValid(expected: string | undefined, provided: string) {
  if (!expected || expected.length < 32 || expected.length !== provided.length) return false
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided))
}
