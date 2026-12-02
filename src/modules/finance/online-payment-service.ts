import 'server-only'
import { randomUUID } from 'node:crypto'
import { writeAuditLog } from '@/lib/audit'
import { lockRow } from '@/lib/row-lock'
import { normalizeKenyanPhone } from '@/lib/validation/phone'
import { memberDetailsRepository } from '@/modules/members/repository'
import { syncCurrentSeasonMemberStatus } from '@/modules/seasons/service'
import { financeRepository } from './repository'
import { onlinePaymentRepository } from './online-payment-repository'
import { isMpesaConfigured, initiateStkPush, MpesaProviderError, verifyStkPushSuccess } from './mpesa-provider'
import { callbackMatchesPayment, parseStkCallback } from './mpesa-rules'
import { recordSeasonPayment } from './service'
import type { PendingPaymentResolution } from './online-payment-schema'

export class OnlinePaymentError extends Error {
  constructor(message: string, public readonly retryable = false) {
    super(message)
  }
}

export function getRegistrationPaymentAvailability() {
  return { enabled: isMpesaConfigured() }
}

export async function startRegistrationPayment(memberId: string, userId: string) {
  if (!isMpesaConfigured()) throw new OnlinePaymentError('Online M-Pesa payments are not configured. Contact the committee.')
  const payment = await onlinePaymentRepository.transaction(async (tx) => {
    await lockRow(tx, 'Member', memberId)
    const member = await onlinePaymentRepository.memberForRegistration(tx, memberId)
    if (!member || member.userId !== userId) throw new OnlinePaymentError('A linked club member account is required.')
    if (member.status !== 'PENDING_REGISTRATION') {
      throw new OnlinePaymentError('A registration payment is only available to members awaiting registration.')
    }
    const priorSuccess = await onlinePaymentRepository.successfulRegistration(tx, member.id)
    if (priorSuccess) throw new OnlinePaymentError('A registration payment has already been confirmed.')
    const existing = await onlinePaymentRepository.pendingRegistration(tx, member.id)
    if (existing) return { ...existing, amount: null, phone: null, reused: true }
    const season = await onlinePaymentRepository.currentSeasonId(tx, new Date())
    if (!season) throw new OnlinePaymentError('There is no current season available for registration. Contact the committee.')
    const fee = await onlinePaymentRepository.effectiveRegistrationFee(tx, new Date())
    if (!fee) throw new OnlinePaymentError('The registration fee has not been configured.')
    if (!Number.isSafeInteger(fee.amount) || fee.amount < 1) throw new OnlinePaymentError('The configured registration fee is invalid.')
    const phone = normalizeKenyanPhone(member.phone)
    if (!phone) throw new OnlinePaymentError('The member phone number is not a valid Kenyan M-Pesa number. Contact the committee.')
    const created = await onlinePaymentRepository.createPendingRegistration(tx, {
      memberId: member.id,
      seasonId: season.id,
      type: 'REGISTRATION',
      amount: fee.amount,
      status: 'PENDING',
      method: 'MPESA',
      phone,
      reference: `REG-${randomUUID()}`,
      recordedById: userId,
      resultDesc: 'Awaiting M-Pesa confirmation.',
    })
    await writeAuditLog(tx, {
      actorId: userId,
      action: 'REGISTRATION_PAYMENT_INITIATED',
      entity: 'Payment',
      entityId: created.id,
      details: { amount: created.amount, method: 'MPESA' },
    })
    return { ...created, reused: false }
  })

  if (payment.reused) {
    return { paymentId: payment.id, status: 'PENDING' as const, message: 'A payment request is already awaiting confirmation. Do not start another request.' }
  }
  const amount = payment.amount
  const phone = payment.phone
  if (amount === null || phone === null) throw new OnlinePaymentError('Could not prepare the registration payment.')

  try {
    const initiated = await initiateStkPush({
      amount,
      phone,
      accountReference: `REG-${payment.id}`,
    })
    const saved = await onlinePaymentRepository.transaction(async (tx) => {
      const updated = await onlinePaymentRepository.updateInitiation(tx, payment.id, initiated)
      return updated.count
    })
    if (!saved) throw new OnlinePaymentError('The payment request changed before it could be saved.')
    return { paymentId: payment.id, status: 'PENDING' as const, message: 'M-Pesa prompt sent. Your registration is confirmed only after provider confirmation.' }
  } catch (error) {
    if (error instanceof MpesaProviderError && error.outcomeUncertain) {
      await onlinePaymentRepository.transaction((tx) => onlinePaymentRepository.updatePendingDescription(
        tx, payment.id, 'M-Pesa initiation outcome is uncertain; do not retry before checking the provider status.',
      ).then(() => undefined))
      return { paymentId: payment.id, status: 'PENDING' as const, message: error.message }
    }
    await onlinePaymentRepository.transaction(async (tx) => {
      await onlinePaymentRepository.failPendingPayment(tx, payment.id, 'M-Pesa did not accept the payment request.')
      await writeAuditLog(tx, {
        actorId: userId,
        action: 'REGISTRATION_PAYMENT_INITIATION_FAILED',
        entity: 'Payment',
        entityId: payment.id,
        details: { amount },
      })
    })
    if (error instanceof MpesaProviderError) throw new OnlinePaymentError(error.message)
    throw error
  }
}

export async function handleMpesaCallback(payload: unknown) {
  const callback = parseStkCallback(payload)
  if (!callback) throw new OnlinePaymentError('Invalid M-Pesa callback.')
  const initialPayment = await onlinePaymentRepository.paymentByCheckoutId(callback.checkoutRequestId)
  if (!initialPayment) throw new OnlinePaymentError('Payment request is not yet available for confirmation.', true)
  if (initialPayment.status !== 'PENDING') return { outcome: 'already-final' as const }

  if (callback.resultCode !== 0) {
    await onlinePaymentRepository.transaction(async (tx) => {
      await lockRow(tx, 'Member', initialPayment.memberId)
      await lockRow(tx, 'Payment', initialPayment.id)
      const payment = await onlinePaymentRepository.paymentForCallback(tx, initialPayment.id)
      if (!payment || payment.status !== 'PENDING') return
      const status = callback.resultCode === 1032 ? 'CANCELLED' : 'FAILED'
      await onlinePaymentRepository.failPendingPayment(tx, payment.id, callback.resultDescription, status)
      await writeAuditLog(tx, {
        actorId: payment.recordedById,
        action: status === 'CANCELLED' ? 'REGISTRATION_PAYMENT_CANCELLED' : 'REGISTRATION_PAYMENT_FAILED',
        entity: 'Payment',
        entityId: payment.id,
        details: { resultCode: callback.resultCode },
      })
    })
    return { outcome: 'failed' as const }
  }

  if (!initialPayment.phone || !initialPayment.merchantRequestId || !initialPayment.checkoutRequestId || !callbackMatchesPayment({
    callback,
    amount: initialPayment.amount,
    phone: initialPayment.phone,
    merchantRequestId: initialPayment.merchantRequestId,
    checkoutRequestId: initialPayment.checkoutRequestId,
  })) {
    throw new OnlinePaymentError('M-Pesa callback details do not match the pending payment.')
  }
  try {
    await verifyStkPushSuccess(callback.checkoutRequestId)
  } catch (error) {
    if (error instanceof MpesaProviderError) throw new OnlinePaymentError(error.message, true)
    throw error
  }

  const paidAt = new Date()
  await onlinePaymentRepository.transaction(async (tx) => {
    await lockRow(tx, 'Member', initialPayment.memberId)
    await lockRow(tx, 'Payment', initialPayment.id)
    const payment = await onlinePaymentRepository.paymentForCallback(tx, initialPayment.id)
    if (!payment || payment.status !== 'PENDING' || payment.checkoutRequestId !== callback.checkoutRequestId) return
    if (payment.type !== 'REGISTRATION' || payment.method !== 'MPESA'
      || payment.amount !== callback.amount || payment.phone !== callback.phone
      || payment.merchantRequestId !== callback.merchantRequestId) {
      throw new OnlinePaymentError('M-Pesa callback details do not match the pending payment.')
    }
    const updated = await onlinePaymentRepository.confirmPayment(tx, payment.id, {
      receipt: callback.receipt!,
      paidAt,
      resultDesc: 'Confirmed by M-Pesa.',
    })
    if (!updated.count) return
    await recordSeasonPayment(tx, {
      paymentId: payment.id, memberId: payment.memberId, paidAt, amount: payment.amount,
      seasonId: payment.seasonId ?? undefined,
    })
    if (payment.member.status === 'PENDING_REGISTRATION') {
      await financeRepository.activateMember(tx, payment.memberId, paidAt)
      await syncCurrentSeasonMemberStatus(tx, payment.memberId, 'ACTIVE')
      await memberDetailsRepository.recordStatusChange(tx, payment.memberId, 'PENDING_REGISTRATION', 'ACTIVE', paidAt)
    }
    await writeAuditLog(tx, {
      actorId: payment.recordedById,
      action: 'REGISTRATION_PAYMENT_CONFIRMED',
      entity: 'Payment',
      entityId: payment.id,
      details: { amount: payment.amount, method: 'MPESA', receipt: callback.receipt },
    })
  })
  return { outcome: 'confirmed' as const }
}

export async function getMemberOnlinePaymentStatus(memberId: string) {
  const [history, pending] = await Promise.all([
    onlinePaymentRepository.listMemberPaymentHistory(memberId),
    onlinePaymentRepository.memberPendingPayment(memberId),
  ])
  return { history, pending, mpesaEnabled: isMpesaConfigured() }
}

export async function listPendingRegistrationPayments() {
  return onlinePaymentRepository.pendingRegistrationPayments()
}

export async function resolvePendingRegistrationPayment(input: PendingPaymentResolution, actorId: string) {
  return onlinePaymentRepository.transaction(async (tx) => {
    const pending = await onlinePaymentRepository.pendingPaymentForResolution(tx, input.paymentId)
    if (!pending) throw new OnlinePaymentError('This registration payment is no longer pending.')
    await lockRow(tx, 'Member', pending.memberId)
    await lockRow(tx, 'Payment', pending.id)
    const current = await onlinePaymentRepository.pendingPaymentForResolution(tx, pending.id)
    if (!current) throw new OnlinePaymentError('This registration payment has already been resolved.')
    const resultDesc = `Committee verified with Safaricom and reconciled as ${input.status.toLowerCase()}: ${input.providerReview}`
    const updated = await onlinePaymentRepository.resolvePendingPayment(tx, current.id, input.status, resultDesc)
    if (!updated.count) throw new OnlinePaymentError('This registration payment has already been resolved.')
    await writeAuditLog(tx, {
      actorId,
      action: 'REGISTRATION_PAYMENT_MANUALLY_RECONCILED',
      entity: 'Payment',
      entityId: current.id,
      details: { status: input.status },
    })
    return { paymentId: current.id, status: input.status }
  })
}
