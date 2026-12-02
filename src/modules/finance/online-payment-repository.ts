import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

type Transaction = Prisma.TransactionClient

export const onlinePaymentRepository = {
  transaction: <T>(work: (tx: Transaction) => Promise<T>) => prisma.$transaction(work),
  memberForRegistration: (tx: Transaction, memberId: string) => tx.member.findUnique({
    where: { id: memberId },
    select: { id: true, userId: true, phone: true, status: true },
  }),
  effectiveRegistrationFee: (tx: Transaction, at: Date) => tx.feeSetting.findFirst({
    where: { type: 'REGISTRATION', effectiveFrom: { lte: at } },
    orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
    select: { amount: true },
  }),
  currentSeasonId: (tx: Transaction, at: Date) => tx.season.findFirst({
    where: { isCurrent: true, startDate: { lte: at }, endDate: { gte: at } },
    select: { id: true },
  }),
  successfulRegistration: (tx: Transaction, memberId: string) => tx.payment.findFirst({
    where: { memberId, type: 'REGISTRATION', status: 'SUCCESS' },
    select: { id: true },
  }),
  pendingRegistration: (tx: Transaction, memberId: string) => tx.payment.findFirst({
    where: { memberId, type: 'REGISTRATION', method: 'MPESA', status: 'PENDING' },
    orderBy: [{ createdAt: 'desc' }],
    select: { id: true, checkoutRequestId: true },
  }),
  updatePendingDescription: (tx: Transaction, id: string, resultDesc: string) => tx.payment.updateMany({
    where: { id, status: 'PENDING' }, data: { resultDesc },
  }),
  createPendingRegistration: (tx: Transaction, data: Prisma.PaymentUncheckedCreateInput) =>
    tx.payment.create({ data, select: { id: true, amount: true, phone: true } }),
  updateInitiation: (tx: Transaction, id: string, input: {
    checkoutRequestId: string; merchantRequestId: string
  }) => tx.payment.updateMany({
    where: { id, status: 'PENDING' },
    data: { checkoutRequestId: input.checkoutRequestId, merchantRequestId: input.merchantRequestId },
  }),
  failPendingPayment: (tx: Transaction, id: string, resultDesc: string, status: 'FAILED' | 'CANCELLED' = 'FAILED') =>
    tx.payment.updateMany({
      where: { id, status: 'PENDING' },
      data: { status, resultDesc },
    }),
  paymentByCheckoutId: (checkoutRequestId: string) => prisma.payment.findUnique({
    where: { checkoutRequestId },
    select: {
      id: true, memberId: true, seasonId: true, merchantRequestId: true, type: true, method: true, amount: true, phone: true, status: true,
      checkoutRequestId: true,
    },
  }),
  paymentForCallback: (tx: Transaction, id: string) => tx.payment.findUnique({
    where: { id },
    select: {
      id: true, memberId: true, seasonId: true, merchantRequestId: true, type: true, method: true, amount: true, phone: true, status: true,
      checkoutRequestId: true, recordedById: true, member: { select: { status: true } },
    },
  }),
  confirmPayment: (tx: Transaction, id: string, input: {
    receipt: string; paidAt: Date; resultDesc: string
  }) => tx.payment.updateMany({
    where: { id, status: 'PENDING' },
    data: {
      status: 'SUCCESS', reference: input.receipt, mpesaReceipt: input.receipt,
      paidAt: input.paidAt, resultDesc: input.resultDesc,
    },
  }),
  listMemberPaymentHistory: (memberId: string) => prisma.payment.findMany({
    where: { memberId },
    orderBy: [{ createdAt: 'desc' }],
    take: 10,
    select: { id: true, type: true, amount: true, status: true, method: true, createdAt: true, paidAt: true, resultDesc: true },
  }),
  memberPendingPayment: (memberId: string) => prisma.payment.findFirst({
    where: { memberId, type: 'REGISTRATION', method: 'MPESA', status: 'PENDING' },
    orderBy: [{ createdAt: 'desc' }],
    select: { id: true, amount: true, createdAt: true },
  }),
  pendingRegistrationPayments: () => prisma.payment.findMany({
    where: { type: 'REGISTRATION', method: 'MPESA', status: 'PENDING' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: 100,
    select: {
      id: true, amount: true, phone: true, createdAt: true, checkoutRequestId: true,
      merchantRequestId: true, member: { select: { fullName: true } },
    },
  }),
  pendingPaymentForResolution: (tx: Transaction, id: string) => tx.payment.findFirst({
    where: { id, type: 'REGISTRATION', method: 'MPESA', status: 'PENDING' },
    select: { id: true, memberId: true },
  }),
  resolvePendingPayment: (tx: Transaction, id: string, status: 'FAILED' | 'CANCELLED', resultDesc: string) =>
    tx.payment.updateMany({
      where: { id, type: 'REGISTRATION', method: 'MPESA', status: 'PENDING' },
      data: { status, resultDesc },
    }),
}
