import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  memberForRegistration: vi.fn(),
  successfulRegistration: vi.fn(),
  pendingRegistration: vi.fn(),
  currentSeasonId: vi.fn(),
  effectiveRegistrationFee: vi.fn(),
  createPendingRegistration: vi.fn(),
  updateInitiation: vi.fn(),
  pendingPaymentForResolution: vi.fn(),
  resolvePendingPayment: vi.fn(),
  paymentByCheckoutId: vi.fn(),
  paymentForCallback: vi.fn(),
  confirmPayment: vi.fn(),
  failPendingPayment: vi.fn(),
  isMpesaConfigured: vi.fn(),
  initiateStkPush: vi.fn(),
  verifyStkPushSuccess: vi.fn(),
  activateMember: vi.fn(),
  recordSeasonPayment: vi.fn(),
  syncCurrentSeasonMemberStatus: vi.fn(),
  recordStatusChange: vi.fn(),
  lockRow: vi.fn(),
  writeAuditLog: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('../src/modules/finance/online-payment-repository', () => ({
  onlinePaymentRepository: {
    transaction: mocks.transaction,
    memberForRegistration: mocks.memberForRegistration,
    successfulRegistration: mocks.successfulRegistration,
    pendingRegistration: mocks.pendingRegistration,
    currentSeasonId: mocks.currentSeasonId,
    effectiveRegistrationFee: mocks.effectiveRegistrationFee,
    createPendingRegistration: mocks.createPendingRegistration,
    updateInitiation: mocks.updateInitiation,
    pendingPaymentForResolution: mocks.pendingPaymentForResolution,
    resolvePendingPayment: mocks.resolvePendingPayment,
    paymentByCheckoutId: mocks.paymentByCheckoutId,
    paymentForCallback: mocks.paymentForCallback,
    confirmPayment: mocks.confirmPayment,
    failPendingPayment: mocks.failPendingPayment,
  },
}))
vi.mock('../src/modules/finance/mpesa-provider', () => ({
  isMpesaConfigured: mocks.isMpesaConfigured,
  initiateStkPush: mocks.initiateStkPush,
  MpesaProviderError: class MpesaProviderError extends Error {
    constructor(message: string, public readonly outcomeUncertain = false) { super(message) }
  },
  verifyStkPushSuccess: mocks.verifyStkPushSuccess,
}))
vi.mock('../src/modules/finance/repository', () => ({
  financeRepository: { activateMember: mocks.activateMember },
}))
vi.mock('../src/modules/finance/service', () => ({
  recordSeasonPayment: mocks.recordSeasonPayment,
}))
vi.mock('../src/modules/members/repository', () => ({
  memberDetailsRepository: { recordStatusChange: mocks.recordStatusChange },
}))
vi.mock('../src/modules/seasons/service', () => ({
  syncCurrentSeasonMemberStatus: mocks.syncCurrentSeasonMemberStatus,
}))
vi.mock('@/lib/row-lock', () => ({ lockRow: mocks.lockRow }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }))

import {
  handleMpesaCallback, OnlinePaymentError, resolvePendingRegistrationPayment, startRegistrationPayment,
} from '../src/modules/finance/online-payment-service'
import { pendingPaymentResolutionSchema } from '../src/modules/finance/online-payment-schema'

const checkoutRequestId = 'ws_CO_12345'
const initialPayment = {
  id: 'payment-id', memberId: 'member-id', type: 'REGISTRATION', method: 'MPESA',
  amount: 500, phone: '254700000000', status: 'PENDING', checkoutRequestId, merchantRequestId: 'merchant-request-id',
}
const callback = (amount = 500) => ({
  Body: { stkCallback: {
    MerchantRequestID: 'merchant-request-id', CheckoutRequestID: checkoutRequestId, ResultCode: 0, ResultDesc: 'Success',
    CallbackMetadata: { Item: [
      { Name: 'Amount', Value: amount },
      { Name: 'MpesaReceiptNumber', Value: 'RCP123' },
      { Name: 'PhoneNumber', Value: '254700000000' },
    ] },
  } },
})

describe('online registration callback confirmation', () => {
  let finalStatus: 'PENDING' | 'SUCCESS'

  beforeEach(() => {
    vi.clearAllMocks()
    finalStatus = 'PENDING'
    mocks.transaction.mockImplementation(async (work) => work({}))
    mocks.isMpesaConfigured.mockReturnValue(false)
    mocks.paymentByCheckoutId.mockImplementation(async () => ({ ...initialPayment, status: finalStatus }))
    mocks.paymentForCallback.mockResolvedValue({
      ...initialPayment,
      recordedById: 'member-user-id',
      member: { status: 'PENDING_REGISTRATION' },
    })
    mocks.confirmPayment.mockImplementation(async () => {
      if (finalStatus !== 'PENDING') return { count: 0 }
      finalStatus = 'SUCCESS'
      return { count: 1 }
    })
    mocks.verifyStkPushSuccess.mockResolvedValue(undefined)
  })

  it('creates a pending payment associated with the current season before requesting STK Push', async () => {
    mocks.isMpesaConfigured.mockReturnValue(true)
    mocks.initiateStkPush.mockResolvedValue({
      checkoutRequestId, merchantRequestId: 'merchant-request-id',
    })
    mocks.memberForRegistration.mockResolvedValue({
      id: 'member-id', userId: 'user-id', phone: '0700000000', status: 'PENDING_REGISTRATION',
    })
    mocks.successfulRegistration.mockResolvedValue(null)
    mocks.pendingRegistration.mockResolvedValue(null)
    mocks.currentSeasonId.mockResolvedValue({ id: 'season-id' })
    mocks.effectiveRegistrationFee.mockResolvedValue({ amount: 500 })
    mocks.createPendingRegistration.mockResolvedValue({
      id: 'payment-id', amount: 500, phone: '254700000000',
    })
    mocks.updateInitiation.mockResolvedValue({ count: 1 })

    await expect(startRegistrationPayment('member-id', 'user-id')).resolves.toMatchObject({ status: 'PENDING' })
    expect(mocks.createPendingRegistration).toHaveBeenCalledWith({}, expect.objectContaining({
      memberId: 'member-id', seasonId: 'season-id', amount: 500, status: 'PENDING', method: 'MPESA',
    }))
    expect(mocks.createPendingRegistration.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.initiateStkPush.mock.invocationCallOrder[0],
    )
  })

  it('does not confirm a payment until Daraja status verification succeeds', async () => {
    mocks.verifyStkPushSuccess.mockRejectedValue(new Error('Provider query is pending'))
    await expect(handleMpesaCallback(callback())).rejects.toThrow('Provider query is pending')
    expect(mocks.confirmPayment).not.toHaveBeenCalled()
    expect(mocks.recordSeasonPayment).not.toHaveBeenCalled()
  })

  it('rejects callbacks with a mismatched amount before contacting confirmation', async () => {
    await expect(handleMpesaCallback(callback(501))).rejects.toThrow(OnlinePaymentError)
    expect(mocks.verifyStkPushSuccess).not.toHaveBeenCalled()
    expect(mocks.confirmPayment).not.toHaveBeenCalled()
  })

  it('records a provider-confirmed member cancellation as cancelled', async () => {
    const cancelled = callback()
    cancelled.Body.stkCallback.ResultCode = 1032
    cancelled.Body.stkCallback.ResultDesc = 'Request cancelled by user'
    await expect(handleMpesaCallback(cancelled)).resolves.toEqual({ outcome: 'failed' })
    expect(mocks.failPendingPayment).toHaveBeenCalledWith({}, 'payment-id', 'Request cancelled by user', 'CANCELLED')
    expect(mocks.confirmPayment).not.toHaveBeenCalled()
  })

  it('lets staff reconcile only to failed/cancelled, never successful', async () => {
    mocks.pendingPaymentForResolution
      .mockResolvedValueOnce({ id: 'payment-id', memberId: 'member-id' })
      .mockResolvedValueOnce({ id: 'payment-id', memberId: 'member-id' })
    mocks.resolvePendingPayment.mockResolvedValue({ count: 1 })
    await expect(resolvePendingRegistrationPayment({
      paymentId: 'payment-id', status: 'CANCELLED', providerReview: 'Safaricom support ref 12345',
    }, 'committee-id')).resolves.toEqual({ paymentId: 'payment-id', status: 'CANCELLED' })
    expect(mocks.resolvePendingPayment).toHaveBeenCalledWith(
      {}, 'payment-id', 'CANCELLED', expect.stringContaining('Safaricom support ref 12345'),
    )
    expect(mocks.writeAuditLog).toHaveBeenCalledWith({}, expect.objectContaining({
      action: 'REGISTRATION_PAYMENT_MANUALLY_RECONCILED', details: { status: 'CANCELLED' },
    }))
    expect(pendingPaymentResolutionSchema.safeParse({
      paymentId: 'payment-id', status: 'SUCCESS', providerReview: 'Provider confirmation reference',
    }).success).toBe(false)
  })

  it('finalizes a valid payment once and treats duplicate callbacks as already final', async () => {
    await expect(handleMpesaCallback(callback())).resolves.toEqual({ outcome: 'confirmed' })
    await expect(handleMpesaCallback(callback())).resolves.toEqual({ outcome: 'already-final' })
    expect(mocks.confirmPayment).toHaveBeenCalledTimes(1)
    expect(mocks.recordSeasonPayment).toHaveBeenCalledTimes(1)
    expect(mocks.activateMember).toHaveBeenCalledTimes(1)
  })
})
