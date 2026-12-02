import 'server-only'
import type { Prisma } from '@prisma/client'
import { parseNairobiDate } from '@/lib/dates'
import { writeAuditLog } from '@/lib/audit'
import { lockRow } from '@/lib/row-lock'
import { calculateAllocationAvailability } from '@/modules/creators/rules'
import { fundsRepository } from './repository'
import type {
  allocationCommitmentSchema, allocationExpenseSchema, allocationReceiptSchema,
  allocationCommitmentReleaseSchema, allocationSchema, allocationStatusSchema,
} from './schema'
import type { z } from 'zod'

export class FundsServiceError extends Error {}

type AllocationInput = z.infer<typeof allocationSchema>
type ReceiptInput = z.infer<typeof allocationReceiptSchema>
type CommitmentInput = z.infer<typeof allocationCommitmentSchema>
type ExpenseInput = z.infer<typeof allocationExpenseSchema>
type StatusInput = z.infer<typeof allocationStatusSchema>
type CommitmentReleaseInput = z.infer<typeof allocationCommitmentReleaseSchema>
type Transaction = Prisma.TransactionClient

async function allocationBalance(tx: Transaction, id: string) {
  const [allocation, entries, commitments] = await Promise.all([
    fundsRepository.allocationForUpdate(tx, id),
    fundsRepository.allocationEntries(tx, id),
    fundsRepository.openCommitments(tx, id),
  ])
  if (!allocation) throw new FundsServiceError('University allocation not found.')
  return {
    allocation,
    ...calculateAllocationAvailability({
      awardAmount: allocation.awardAmount,
      received: entries.filter((entry) => entry.type === 'INCOME').reduce((sum, entry) => sum + entry.amount, 0),
      spent: entries.filter((entry) => entry.type === 'EXPENSE').reduce((sum, entry) => sum + entry.amount, 0),
      committed: commitments.reduce((sum, commitment) => sum + commitment.amount, 0),
    }),
  }
}

function assertWithinAvailable(balance: Awaited<ReturnType<typeof allocationBalance>>, amount: number) {
  if (balance.allocation.status !== 'OPEN') throw new FundsServiceError('This allocation is closed.')
  if (balance.overCommitted || amount > balance.available) {
    throw new FundsServiceError('This allocation does not have enough received funds available.')
  }
}

export async function createUniversityAllocation(input: AllocationInput, actorId: string) {
  const awardedAt = parseNairobiDate(input.awardedAt)
  const expectedReceivedAt = input.expectedReceivedAt ? parseNairobiDate(input.expectedReceivedAt) : null
  if (awardedAt > new Date()) throw new FundsServiceError('Award date cannot be in the future.')
  if (expectedReceivedAt && expectedReceivedAt < awardedAt) throw new FundsServiceError('Expected receipt date cannot be before award date.')
  return fundsRepository.transaction(async (tx) => {
    const [production, festival] = await Promise.all([
      input.productionId ? fundsRepository.productionExists(tx, input.productionId) : Promise.resolve(null),
      input.festivalId ? fundsRepository.festivalExists(tx, input.festivalId) : Promise.resolve(null),
    ])
    if (input.productionId && !production) throw new FundsServiceError('Choose a valid production.')
    if (input.festivalId && !festival) {
      throw new FundsServiceError('Choose a valid festival or event.')
    }
    const allocation = await fundsRepository.createAllocation(tx, {
      source: 'University of Eldoret',
      projectName: input.projectName,
      purpose: input.purpose,
      restrictions: input.restrictions || null,
      awardAmount: input.awardAmount,
      awardReference: input.awardReference || null,
      awardedAt,
      expectedReceivedAt,
      productionId: input.productionId || null,
      festivalId: input.festivalId || null,
      createdById: actorId,
    })
    await writeAuditLog(tx, {
      actorId, action: 'UNIVERSITY_FUND_AWARDED', entity: 'UniversityFundAllocation', entityId: allocation.id,
      details: { projectName: allocation.projectName, awardAmount: allocation.awardAmount, productionId: allocation.productionId },
    })
    return allocation
  })
}

export async function recordUniversityAllocationReceipt(input: ReceiptInput, actorId: string) {
  const occurredAt = parseNairobiDate(input.receivedAt)
  if (occurredAt > new Date()) throw new FundsServiceError('Receipt date cannot be in the future.')
  return fundsRepository.transaction(async (tx) => {
    await lockRow(tx, 'UniversityFundAllocation', input.allocationId)
    const balance = await allocationBalance(tx, input.allocationId)
    if (balance.allocation.status !== 'OPEN') throw new FundsServiceError('This allocation is closed.')
    if (await fundsRepository.hasAllocationReceiptReference(tx, input.allocationId, input.reference)) {
      throw new FundsServiceError('This receipt reference has already been recorded for the allocation.')
    }
    if (balance.received + input.amount > balance.awarded) {
      throw new FundsServiceError('Received funds cannot exceed the university award amount.')
    }
    const season = await fundsRepository.currentSeasonId(tx, occurredAt)
    const entry = await fundsRepository.createFinanceEntry(tx, {
      type: 'INCOME',
      category: 'University project allocation',
      description: `University allocation received for ${balance.allocation.projectName}`,
      amount: input.amount,
      occurredAt,
      receiptReference: input.reference,
      seasonId: season?.id ?? null,
      productionId: balance.allocation.productionId,
      fundAllocationId: balance.allocation.id,
      recordedById: actorId,
    })
    await writeAuditLog(tx, {
      actorId, action: 'UNIVERSITY_FUND_RECEIVED', entity: 'UniversityFundAllocation', entityId: balance.allocation.id,
      details: { amount: input.amount, financeEntryId: entry.id, reference: input.reference },
    })
    return entry
  })
}

export async function createAllocationCommitment(input: CommitmentInput, actorId: string) {
  return fundsRepository.transaction(async (tx) => {
    await lockRow(tx, 'UniversityFundAllocation', input.allocationId)
    const balance = await allocationBalance(tx, input.allocationId)
    assertWithinAvailable(balance, input.amount)
    const commitment = await fundsRepository.createCommitment(tx, {
      allocationId: input.allocationId,
      title: input.title,
      amount: input.amount,
      status: 'COMMITTED',
      createdById: actorId,
    })
    await writeAuditLog(tx, {
      actorId, action: 'UNIVERSITY_FUND_COMMITTED', entity: 'AllocationCommitment', entityId: commitment.id,
      details: { allocationId: input.allocationId, amount: input.amount },
    })
    return commitment
  })
}

export async function releaseAllocationCommitment(input: CommitmentReleaseInput, actorId: string) {
  return fundsRepository.transaction(async (tx) => {
    await lockRow(tx, 'UniversityFundAllocation', input.allocationId)
    const commitment = await fundsRepository.commitmentForRelease(tx, input.commitmentId)
    if (!commitment || commitment.allocationId !== input.allocationId || commitment.status !== 'COMMITTED') {
      throw new FundsServiceError('This project commitment is no longer active.')
    }
    if (commitment.assignment) throw new FundsServiceError('Creator commitments are released through the assignment response workflow.')
    const updated = await fundsRepository.releaseCommitment(tx, commitment.id)
    if (!updated.count) throw new FundsServiceError('This project commitment has already been resolved.')
    await writeAuditLog(tx, {
      actorId, action: 'UNIVERSITY_FUND_COMMITMENT_RELEASED', entity: 'AllocationCommitment', entityId: commitment.id,
      details: { allocationId: input.allocationId },
    })
  })
}

export async function recordAllocationExpense(input: ExpenseInput, actorId: string) {
  const occurredAt = parseNairobiDate(input.occurredAt)
  if (occurredAt > new Date()) throw new FundsServiceError('Expense date cannot be in the future.')
  return fundsRepository.transaction(async (tx) => {
    await lockRow(tx, 'UniversityFundAllocation', input.allocationId)
    const balance = await allocationBalance(tx, input.allocationId)
    if (input.commitmentId) {
      const commitment = await fundsRepository.commitmentForExpense(tx, input.commitmentId)
      if (!commitment || commitment.allocationId !== input.allocationId || commitment.status !== 'COMMITTED') {
        throw new FundsServiceError('Choose an active commitment from this allocation.')
      }
      if (commitment.assignment) throw new FundsServiceError('Creator-assignment commitments are paid from the creator review workflow.')
      if (commitment.amount !== input.amount) throw new FundsServiceError('The expense must match the full committed amount.')
    } else {
      assertWithinAvailable(balance, input.amount)
    }
    const season = await fundsRepository.currentSeasonId(tx, occurredAt)
    const entry = await fundsRepository.createFinanceEntry(tx, {
      type: 'EXPENSE',
      category: input.category,
      description: input.description,
      amount: input.amount,
      occurredAt,
      receiptReference: input.receiptReference || null,
      seasonId: season?.id ?? null,
      productionId: balance.allocation.productionId,
      fundAllocationId: balance.allocation.id,
      allocationCommitmentId: input.commitmentId || null,
      recordedById: actorId,
    })
    if (input.commitmentId) {
      const updated = await fundsRepository.markCommitmentSpent(tx, input.commitmentId)
      if (!updated.count) throw new FundsServiceError('The commitment changed before this expense was recorded.')
    }
    await writeAuditLog(tx, {
      actorId, action: 'UNIVERSITY_FUND_SPENT', entity: 'UniversityFundAllocation', entityId: balance.allocation.id,
      details: { amount: input.amount, category: input.category, financeEntryId: entry.id, commitmentId: input.commitmentId || null },
    })
    return entry
  })
}

export async function updateUniversityAllocationStatus(input: StatusInput, actorId: string) {
  return fundsRepository.transaction(async (tx) => {
    await lockRow(tx, 'UniversityFundAllocation', input.allocationId)
    const balance = await allocationBalance(tx, input.allocationId)
    if (input.status === 'CLOSED' && balance.committed > 0) {
      throw new FundsServiceError('Release or complete all project commitments before closing the allocation.')
    }
    const updated = await fundsRepository.closeAllocation(tx, input.allocationId, input.status)
    await writeAuditLog(tx, {
      actorId, action: 'UNIVERSITY_FUND_STATUS_CHANGED', entity: 'UniversityFundAllocation', entityId: updated.id,
      details: { status: input.status },
    })
  })
}

export async function getUniversityFundDashboard() {
  const [allocations, productions, festivals] = await Promise.all([
    fundsRepository.listAllocations(),
    fundsRepository.listProductionOptions(),
    fundsRepository.listFestivalOptions(),
  ])
  return {
    allocations: allocations.map((allocation) => {
      const received = allocation.financeEntries.filter((entry) => entry.type === 'INCOME').reduce((sum, entry) => sum + entry.amount, 0)
      const spent = allocation.financeEntries.filter((entry) => entry.type === 'EXPENSE').reduce((sum, entry) => sum + entry.amount, 0)
      const committed = allocation.commitments.filter((commitment) => commitment.status === 'COMMITTED').reduce((sum, commitment) => sum + commitment.amount, 0)
      return {
        ...allocation,
        balance: calculateAllocationAvailability({ awardAmount: allocation.awardAmount, received, spent, committed }),
      }
    }),
    productions,
    festivals,
  }
}
