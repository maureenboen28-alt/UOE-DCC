import 'server-only'

import { createHash, randomBytes } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { consumeRateLimit } from '@/lib/rate-limit'
import { normalizeKenyanPhone } from '@/lib/validation/phone'
import { callbackMatchesPayment, parseStkCallback } from '@/modules/finance/mpesa-rules'
import { initiateStkPush, MpesaProviderError, verifyStkPushSuccess } from '@/modules/finance/mpesa-provider'
import { canManageClubPayments } from './rules'
import { ClubServiceError, requireClubActor } from './service'

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function callbackUrl() {
  const token = process.env.CLUB_MPESA_CALLBACK_TOKEN || process.env.MPESA_CALLBACK_TOKEN
  const appUrl = process.env.AUTH_URL
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token) || !appUrl) {
    throw new ClubServiceError('Creators Club M-Pesa callback settings are incomplete.')
  }
  try {
    const origin = new URL(appUrl)
    if (origin.protocol !== 'https:') throw new Error('HTTPS required')
    return new URL(`/api/creators-club/mpesa/stk/result/${token}`, origin).toString()
  } catch {
    throw new ClubServiceError('M-Pesa payment links need a public HTTPS AUTH_URL so Safaricom can call back.')
  }
}

export async function createClubJobInvoiceLink(jobId: string) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  const job = await prisma.clubJob.findUnique({ where: { id: jobId }, select: { id: true, title: true, referenceCode: true, budget: true, status: true } })
  if (!job || job.status === 'CANCELLED') throw new ClubServiceError('A payment link is only available for an active job.')
  if (!Number.isSafeInteger(job.budget) || job.budget < 1) throw new ClubServiceError('The job must have a positive budget before creating a payment link.')
  const plainToken = randomBytes(32).toString('base64url')
  const tokenHash = hashToken(plainToken)
  const url = process.env.AUTH_URL
  if (!url) throw new ClubServiceError('Set AUTH_URL before creating shareable payment links.')
  let paymentUrl: string
  try { paymentUrl = new URL(`/pay/creators-club/${plainToken}`, url).toString() }
  catch { throw new ClubServiceError('AUTH_URL must be a valid application URL.') }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.clubJobInvoice.findUnique({ where: { jobId } })
    if (existing && ['PAID', 'PROCESSING', 'DISPUTED'].includes(existing.status)) {
      throw new ClubServiceError(`This invoice is ${existing.status.toLowerCase()} and cannot be replaced.`)
    }
    if (existing) {
      await tx.clubJobInvoice.update({
        where: { id: existing.id },
        data: { tokenHash, amount: job.budget, status: 'OPEN', phone: null, merchantRequestId: null, checkoutRequestId: null, mpesaReceipt: null, paidAt: null, resultCode: null, resultDescription: null, rawCallback: Prisma.DbNull },
      })
    } else {
      await tx.clubJobInvoice.create({ data: { jobId, createdById: actor.id, tokenHash, amount: job.budget } })
    }
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_job_invoice_link_created', entity: 'ClubJobInvoice', entityId: existing?.id ?? jobId, after: { jobId, referenceCode: job.referenceCode, amount: job.budget } } })
  })
  return { paymentUrl, amount: job.budget, jobTitle: job.title }
}

export async function getClubJobInvoiceForFinance(jobId: string) {
  const { roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) return null
  return prisma.clubJobInvoice.findUnique({ where: { jobId }, select: { status: true, amount: true } })
}

export async function getPublicClubJobInvoice(token: string) {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) return null
  return prisma.clubJobInvoice.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, amount: true, status: true, mpesaReceipt: true, paidAt: true, resultDescription: true, job: { select: { title: true, referenceCode: true, requester: true, status: true } } },
  })
}

export async function startClubJobInvoicePayment(token: string, rawPhone: string) {
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) throw new ClubServiceError('This payment link is invalid.')
  const phone = normalizeKenyanPhone(rawPhone)
  if (!phone) throw new ClubServiceError('Enter a valid Kenyan M-Pesa number, such as 0712345678.')
  const tokenHash = hashToken(token)
  const invoice = await prisma.clubJobInvoice.findUnique({ where: { tokenHash }, include: { job: { select: { referenceCode: true, status: true } } } })
  if (!invoice || invoice.job.status === 'CANCELLED') throw new ClubServiceError('This payment link is unavailable.')
  if (invoice.status === 'PAID') throw new ClubServiceError('This invoice has already been paid.')
  if (invoice.status === 'DISPUTED') throw new ClubServiceError('This payment is under review. Contact the club before trying again.')
  if (invoice.status === 'PROCESSING') throw new ClubServiceError('A payment request is already in progress. Check your phone and wait for confirmation.')

  const claimed = await prisma.$transaction(async (tx) => {
    const result = await tx.clubJobInvoice.updateMany({ where: { id: invoice.id, status: { in: ['OPEN', 'FAILED'] } }, data: { status: 'PROCESSING', phone, resultCode: null, resultDescription: 'Waiting for the M-Pesa prompt and confirmation.', rawCallback: Prisma.DbNull } })
    if (result.count) await tx.clubAuditLog.create({ data: { actorId: invoice.createdById, action: 'club_job_invoice_payment_started', entity: 'ClubJobInvoice', entityId: invoice.id, before: { status: invoice.status }, after: { status: 'PROCESSING', amount: invoice.amount, phone } } })
    return result
  })
  if (!claimed.count) throw new ClubServiceError('A payment request is already in progress. Refresh this page to check its status.')
  try {
    const initiated = await initiateStkPush({
      amount: invoice.amount,
      phone,
      accountReference: invoice.job.referenceCode,
      callbackUrl: callbackUrl(),
      transactionDesc: invoice.job.referenceCode,
    })
    await prisma.clubJobInvoice.updateMany({ where: { id: invoice.id, status: 'PROCESSING' }, data: { merchantRequestId: initiated.merchantRequestId, checkoutRequestId: initiated.checkoutRequestId, resultDescription: 'M-Pesa prompt sent; awaiting confirmed payment.' } })
    return { status: 'PROCESSING' as const, message: 'M-Pesa prompt sent. Enter your PIN on your phone, then wait for confirmation.' }
  } catch (error) {
    if (!(error instanceof MpesaProviderError && error.outcomeUncertain)) {
      await prisma.clubJobInvoice.updateMany({ where: { id: invoice.id, status: 'PROCESSING', checkoutRequestId: null }, data: { status: 'FAILED', resultDescription: error instanceof Error ? error.message.slice(0, 500) : 'Could not start M-Pesa payment.' } })
    } else {
      await prisma.clubJobInvoice.updateMany({ where: { id: invoice.id, status: 'PROCESSING', checkoutRequestId: null }, data: { resultDescription: 'M-Pesa start status is uncertain. Do not retry until finance has checked the provider.' } })
    }
    throw error instanceof ClubServiceError ? error : new ClubServiceError(error instanceof Error ? error.message : 'Could not start M-Pesa payment.')
  }
}

export async function recordClubJobInvoiceStkCallback(payload: unknown) {
  const callback = parseStkCallback(payload)
  if (!callback) throw new ClubServiceError('Invalid M-Pesa callback payload.')
  const invoice = await prisma.clubJobInvoice.findFirst({ where: { checkoutRequestId: callback.checkoutRequestId, merchantRequestId: callback.merchantRequestId } })
  if (!invoice) throw new MpesaProviderError('The M-Pesa checkout is not linked yet; confirmation will be retried.', true)
  if (invoice.status === 'PAID') return { outcome: 'already-paid' as const }
  if (invoice.status !== 'PROCESSING') return { outcome: 'already-final' as const }

  if (callback.resultCode !== 0) {
    await prisma.$transaction(async (tx) => {
      const result = await tx.clubJobInvoice.updateMany({
        where: { id: invoice.id, status: 'PROCESSING', checkoutRequestId: callback.checkoutRequestId },
        data: { status: 'FAILED', resultCode: callback.resultCode, resultDescription: callback.resultDescription.slice(0, 500), rawCallback: payload as Prisma.InputJsonValue },
      })
      if (result.count) await tx.clubAuditLog.create({ data: { actorId: invoice.createdById, action: 'club_job_invoice_payment_failed', entity: 'ClubJobInvoice', entityId: invoice.id, before: { status: 'PROCESSING' }, after: { status: 'FAILED', resultCode: callback.resultCode, resultDescription: callback.resultDescription.slice(0, 500) } } })
    })
    return { outcome: 'failed' as const }
  }

  const phone = callback.phone ? normalizeKenyanPhone(callback.phone) : null
  const matches = phone !== null && callbackMatchesPayment({
    callback,
    amount: invoice.amount,
    phone,
    merchantRequestId: invoice.merchantRequestId!,
    checkoutRequestId: invoice.checkoutRequestId!,
  })
  if (!matches || !callback.receipt) {
    await prisma.$transaction(async (tx) => {
      const result = await tx.clubJobInvoice.updateMany({
        where: { id: invoice.id, status: 'PROCESSING', checkoutRequestId: callback.checkoutRequestId },
        data: { status: 'DISPUTED', resultCode: callback.resultCode, resultDescription: 'Callback data did not match the invoice amount, phone, or checkout. Finance review is required.', rawCallback: payload as Prisma.InputJsonValue },
      })
      if (result.count) {
        const reviewers = await tx.user.findMany({ where: { isActive: true, OR: [{ role: 'SUPER_ADMIN' }, { clubRoleAssignments: { some: { role: { in: ['CHAIRPERSON', 'TREASURER'] } } } }] }, select: { id: true } })
        const userIds = new Set([invoice.createdById, ...reviewers.map(({ id }) => id)])
        await tx.clubNotification.createMany({ data: [...userIds].map((userId) => ({ userId, title: 'Client invoice needs review', message: `An M-Pesa callback for invoice ${invoice.id} did not match the expected amount or phone.` })) })
        await tx.clubAuditLog.create({ data: { actorId: invoice.createdById, action: 'club_job_invoice_payment_disputed', entity: 'ClubJobInvoice', entityId: invoice.id, before: { status: 'PROCESSING' }, after: { status: 'DISPUTED', callbackAmount: callback.amount, callbackPhone: callback.phone, resultCode: callback.resultCode } } })
      }
    })
    return { outcome: 'disputed' as const }
  }

  try { await verifyStkPushSuccess(callback.checkoutRequestId) }
  catch (error) {
    if (error instanceof MpesaProviderError) throw error
    throw new MpesaProviderError('M-Pesa confirmation could not be verified.')
  }

  await prisma.$transaction(async (tx) => {
    const current = await tx.clubJobInvoice.findUnique({ where: { id: invoice.id }, include: { job: { select: { title: true, referenceCode: true } } } })
    if (!current || current.status === 'PAID') return
    if (current.status !== 'PROCESSING' || current.checkoutRequestId !== callback.checkoutRequestId || current.merchantRequestId !== callback.merchantRequestId || current.amount !== callback.amount || current.phone !== phone) {
      throw new ClubServiceError('Invoice changed while its payment callback was being verified.')
    }
    const now = new Date()
    const updated = await tx.clubJobInvoice.updateMany({ where: { id: current.id, status: 'PROCESSING', checkoutRequestId: callback.checkoutRequestId }, data: { status: 'PAID', mpesaReceipt: callback.receipt, paidAt: now, resultCode: 0, resultDescription: 'Confirmed by M-Pesa.', rawCallback: payload as Prisma.InputJsonValue } })
    if (!updated.count) return
    const financeUsers = await tx.user.findMany({
      where: { isActive: true, OR: [{ role: 'SUPER_ADMIN' }, { clubRoleAssignments: { some: { role: { in: ['CHAIRPERSON', 'TREASURER'] } } } }] },
      select: { id: true },
    })
    const userIds = new Set([current.createdById, ...financeUsers.map(({ id }) => id)])
    await tx.clubNotification.createMany({ data: [...userIds].map((userId) => ({ userId, title: 'Client job payment confirmed', message: `KES ${current.amount} for ${current.job.referenceCode} (${current.job.title}) is confirmed. M-Pesa receipt: ${callback.receipt}.` })) })
    await tx.clubAuditLog.create({ data: { actorId: current.createdById, action: 'club_job_invoice_paid', entity: 'ClubJobInvoice', entityId: current.id, before: { status: current.status }, after: { status: 'PAID', amount: current.amount, receipt: callback.receipt, checkoutRequestId: callback.checkoutRequestId } } })
  })
  return { outcome: 'confirmed' as const }
}

export async function getPublicClubJobInvoiceStatus(token: string) {
  const invoice = await getPublicClubJobInvoice(token)
  if (!invoice) return null
  return { status: invoice.status, amount: invoice.amount, receipt: invoice.mpesaReceipt, paidAt: invoice.paidAt, message: invoice.resultDescription }
}

export async function rateLimitClubInvoiceRequest(scope: string, identity: string, limit: number, windowMs: number) {
  return consumeRateLimit(`club-invoice:${scope}`, identity, limit, windowMs)
}
