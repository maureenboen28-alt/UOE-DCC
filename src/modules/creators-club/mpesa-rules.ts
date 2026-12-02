import { z } from 'zod'

const c2bSchema = z.object({
  TransID: z.string().trim().min(5).max(32),
  TransTime: z.string().regex(/^\d{14}$/),
  TransAmount: z.union([z.string(), z.number()]),
  BillRefNumber: z.string().trim().max(100),
  MSISDN: z.union([z.string(), z.number()]).optional(),
  FirstName: z.string().max(80).optional(),
  MiddleName: z.string().max(80).optional(),
  LastName: z.string().max(80).optional(),
}).passthrough()

export function parseClubC2BCallback(value: unknown) {
  const parsed = c2bSchema.safeParse(value)
  if (!parsed.success) return null
  const amount = Number(String(parsed.data.TransAmount).replace(/,/g, ''))
  if (!Number.isSafeInteger(amount) || amount < 1) return null
  const reference = parsed.data.BillRefNumber.trim().toUpperCase()
  if (!reference) return null
  const payer = [parsed.data.FirstName, parsed.data.MiddleName, parsed.data.LastName].filter(Boolean).join(' ') || null
  return {
    receipt: parsed.data.TransID,
    amount,
    accountReference: reference,
    phone: parsed.data.MSISDN === undefined ? null : String(parsed.data.MSISDN),
    payer,
  }
}

export function parseClubPayoutSms(message: string) {
  const receipt = message.match(/\b([A-Z0-9]{9,12})\s+Confirmed\b/i)?.[1]?.toUpperCase()
    ?? message.match(/\b([A-Z0-9]{10,12})\b/i)?.[1]?.toUpperCase()
  const amountText = message.match(/\bK(?:ES|sh)\s*([\d,]+)(?:\.\d{1,2})?/i)?.[1]
  const phoneText = message.match(/(?:\+?254|0)7\d{8}/)?.[0]
  const dateText = message.match(/\b(\d{1,2}[/-](?:\d{1,2}|[A-Za-z]{3})[/-]\d{2,4})\b/)?.[1]
  if (!receipt || !amountText || !phoneText || !dateText) return null
  const amount = Number(amountText.replace(/,/g, ''))
  const parts = dateText.split(/[/-]/)
  let parsedDate: Date
  if (/^\d+$/.test(parts[1])) {
    const day = Number(parts[0]); const month = Number(parts[1]) - 1
    let year = Number(parts[2]); if (year < 100) year += year < 70 ? 2000 : 1900
    parsedDate = new Date(year, month, day)
    if (parsedDate.getFullYear() !== year || parsedDate.getMonth() !== month || parsedDate.getDate() !== day) return null
  } else {
    const month = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(parts[1].toLowerCase())
    let year = Number(parts[2]); if (year < 100) year += year < 70 ? 2000 : 1900
    parsedDate = new Date(year, month, Number(parts[0]))
    if (month < 0 || parsedDate.getMonth() !== month) return null
  }
  const rawPhone = phoneText.replace(/\D/g, '')
  const phone = rawPhone.startsWith('254') ? `0${rawPhone.slice(3)}` : rawPhone
  if (!Number.isSafeInteger(amount) || amount < 1 || Number.isNaN(parsedDate.getTime())) return null
  return { receipt, amount, phone, date: parsedDate }
}
