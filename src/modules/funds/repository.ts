import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

type Transaction = Prisma.TransactionClient

export const fundsRepository = {
  transaction: <T>(work: (tx: Transaction) => Promise<T>) => prisma.$transaction(work),
  productionExists: (tx: Transaction, id: string) => tx.production.findUnique({ where: { id }, select: { id: true } }),
  festivalExists: (tx: Transaction, id: string) => tx.festival.findUnique({ where: { id }, select: { id: true } }),
  createAllocation: (tx: Transaction, data: Prisma.UniversityFundAllocationUncheckedCreateInput) =>
    tx.universityFundAllocation.create({ data }),
  allocationForUpdate: (tx: Transaction, id: string) => tx.universityFundAllocation.findUnique({
    where: { id },
    select: { id: true, source: true, projectName: true, awardAmount: true, status: true, productionId: true },
  }),
  allocationEntries: (tx: Transaction, id: string) => tx.financeEntry.findMany({
    where: { fundAllocationId: id },
    select: { id: true, type: true, amount: true },
  }),
  hasAllocationReceiptReference: (tx: Transaction, allocationId: string, reference: string) => tx.financeEntry.findFirst({
    where: { fundAllocationId: allocationId, type: 'INCOME', receiptReference: reference },
    select: { id: true },
  }),
  openCommitments: (tx: Transaction, id: string) => tx.allocationCommitment.findMany({
    where: { allocationId: id, status: 'COMMITTED' },
    select: { id: true, amount: true },
  }),
  commitmentForRelease: (tx: Transaction, id: string) => tx.allocationCommitment.findUnique({
    where: { id },
    select: { id: true, allocationId: true, status: true, assignment: { select: { id: true } } },
  }),
  createCommitment: (tx: Transaction, data: Prisma.AllocationCommitmentUncheckedCreateInput) =>
    tx.allocationCommitment.create({ data }),
  commitmentForExpense: (tx: Transaction, id: string) => tx.allocationCommitment.findUnique({
    where: { id },
    select: { id: true, allocationId: true, amount: true, status: true, assignment: { select: { id: true } } },
  }),
  markCommitmentSpent: (tx: Transaction, id: string) => tx.allocationCommitment.updateMany({
    where: { id, status: 'COMMITTED' }, data: { status: 'SPENT' },
  }),
  releaseCommitment: (tx: Transaction, id: string) => tx.allocationCommitment.updateMany({
    where: { id, status: 'COMMITTED' }, data: { status: 'RELEASED' },
  }),
  closeAllocation: (tx: Transaction, id: string, status: 'OPEN' | 'CLOSED') =>
    tx.universityFundAllocation.update({ where: { id }, data: { status } }),
  createFinanceEntry: (tx: Transaction, data: Prisma.FinanceEntryUncheckedCreateInput) =>
    tx.financeEntry.create({ data }),
  currentSeasonId: (tx: Transaction, at: Date) => tx.season.findFirst({
    where: { startDate: { lte: at }, endDate: { gte: at } },
    select: { id: true },
  }),
  listAllocations: () => prisma.universityFundAllocation.findMany({
    orderBy: [{ awardedAt: 'desc' }, { createdAt: 'desc' }],
    take: 100,
    include: {
      production: { select: { id: true, title: true } },
      festival: { select: { id: true, name: true, year: true } },
      financeEntries: { select: { id: true, type: true, category: true, amount: true, occurredAt: true, receiptReference: true } },
      commitments: {
        orderBy: [{ createdAt: 'desc' }],
        select: {
          id: true, title: true, amount: true, status: true, createdAt: true,
          assignment: { select: { id: true, status: true, compensationStatus: true } },
        },
      },
    },
  }),
  listProductionOptions: () => prisma.production.findMany({
    where: { status: { in: ['PLANNING', 'ACTIVE'] } },
    orderBy: [{ title: 'asc' }],
    select: { id: true, title: true },
  }),
  listFestivalOptions: () => prisma.festival.findMany({
    orderBy: [{ year: 'desc' }, { name: 'asc' }],
    take: 100,
    select: { id: true, name: true, year: true },
  }),
}
