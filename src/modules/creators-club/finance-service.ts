import 'server-only'
import { prisma } from '@/lib/db'
import { ClubServiceError, requireClubActor } from './service'
import { canManageClubPayments } from './rules'
import { clubExpenseReceiptStorage } from '@/modules/festivals/storage'

const DUAL_APPROVAL_KES = Number.isSafeInteger(Number(process.env.CLUB_EXPENSE_DUAL_APPROVAL_KES)) && Number(process.env.CLUB_EXPENSE_DUAL_APPROVAL_KES) >= 0 ? Number(process.env.CLUB_EXPENSE_DUAL_APPROVAL_KES) : 5_000

function requireFinance(roles: Parameters<typeof canManageClubPayments>[0]) {
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
}

export async function getClubFinanceWorkspace(page = 1) {
  const { roles } = await requireClubActor(); requireFinance(roles)
  const forecastStart = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
  const forecastEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  const [budgets, aggregates, upcoming] = await Promise.all([
    prisma.clubBudget.findMany({ orderBy: [{ fiscalYear: 'desc' }, { name: 'asc' }], skip: (page - 1) * 20, take: 20, include: { expenses: { orderBy: { createdAt: 'desc' }, take: 20 }, allocations: true, disbursements: { orderBy: { receivedAt: 'desc' }, take: 20 } } }),
    prisma.clubExpense.groupBy({ by: ['budgetId'], where: { status: { in: ['APPROVED', 'PAID'] } }, _sum: { amount: true } }),
    prisma.clubJobAssignment.aggregate({ where: { status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'APPROVED'] }, job: { startsAt: { gte: new Date(), lte: forecastEnd } } }, _sum: { agreedAmount: true } }),
  ])
  const spentByBudget = new Map(aggregates.map((item) => [item.budgetId, item._sum.amount ?? 0]))
  const paidLast90Days = await prisma.clubExpense.aggregate({ where: { status: 'PAID', paidAt: { gte: forecastStart } }, _sum: { amount: true } })
  const monthlyForecast = Math.round((paidLast90Days._sum.amount ?? 0) / 3)
  const budgetRows = budgets.map((budget) => ({ ...budget, spent: spentByBudget.get(budget.id) ?? 0, alertLevel: budget.allocated > 0 ? (budget.reserved / budget.allocated >= 1 ? 100 : budget.reserved / budget.allocated >= 0.9 ? 90 : budget.reserved / budget.allocated >= 0.7 ? 70 : 0) : 0 }))
  const totalAllocated = await prisma.clubBudget.aggregate({ _sum: { allocated: true, reserved: true } })
  return { budgets: budgetRows, hasNext: budgets.length === 20, page, outlook: { monthlyForecast, upcomingCosts: upcoming._sum.agreedAmount ?? 0, available: Math.max(0, (totalAllocated._sum.allocated ?? 0) - (totalAllocated._sum.reserved ?? 0)), dualApprovalThreshold: DUAL_APPROVAL_KES } }
}

export async function createClubBudget(input: { name: string; fiscalYear: number; category: string; allocated: number; source?: 'SCHOOL' | 'SPONSOR' | 'EVENT' | 'MEMBERSHIP' | 'CLIENT' }) {
  const { actor, roles } = await requireClubActor(); requireFinance(roles)
  if (!input.name.trim() || !input.category.trim() || !Number.isInteger(input.fiscalYear) || input.fiscalYear < 2020 || input.fiscalYear > 2100 || !Number.isSafeInteger(input.allocated) || input.allocated < 0) throw new ClubServiceError('Check budget details and amount.')
  return prisma.$transaction(async (tx) => {
    const budget = await tx.clubBudget.create({ data: { ...input, name: input.name.trim(), category: input.category.trim() } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_budget_created', entity: 'ClubBudget', entityId: budget.id, after: { name: budget.name, fiscalYear: budget.fiscalYear, allocated: budget.allocated, category: budget.category } } })
    return budget
  })
}

export async function setClubBudgetAllocation(input: { budgetId: string; category: string; amount: number }) {
  const { actor, roles } = await requireClubActor(); requireFinance(roles)
  if (!input.category.trim() || input.category.length > 100 || !Number.isSafeInteger(input.amount) || input.amount < 0) throw new ClubServiceError('Check allocation category and amount.')
  return prisma.$transaction(async (tx) => {
    const budget = await tx.clubBudget.findUnique({ where: { id: input.budgetId }, include: { allocations: true } })
    if (!budget) throw new ClubServiceError('Budget not found.')
    const current = budget.allocations.find((allocation) => allocation.category === input.category.trim())?.amount ?? 0
    const allocatedCategories = budget.allocations.reduce((sum, allocation) => sum + allocation.amount, 0)
    if (allocatedCategories - current + input.amount > budget.allocated) throw new ClubServiceError('Category allocations cannot exceed the budget total.')
    const allocation = await tx.clubBudgetAllocation.upsert({ where: { budgetId_category: { budgetId: budget.id, category: input.category.trim() } }, create: { budgetId: budget.id, category: input.category.trim(), amount: input.amount }, update: { amount: input.amount } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_budget_category_allocated', entity: 'ClubBudgetAllocation', entityId: allocation.id, before: { amount: current }, after: { budgetId: budget.id, category: allocation.category, amount: allocation.amount } } })
    return allocation
  })
}

export async function createClubExpense(input: { budgetId: string; title: string; amount: number; receiptUrl?: string; receiptStorageKey?: string; receiptFileName?: string; receiptContentType?: string; receiptSizeBytes?: number }) {
  const { actor, roles } = await requireClubActor(); requireFinance(roles)
  if (!input.title.trim() || !Number.isSafeInteger(input.amount) || input.amount < 1 || (input.receiptUrl && !/^https:\/\//i.test(input.receiptUrl))) throw new ClubServiceError('Check expense details. Receipt links must use HTTPS.')
  let receipt: { key: string; name: string; type: string; size: number } | null = null
  if (input.receiptStorageKey || input.receiptFileName || input.receiptContentType || input.receiptSizeBytes) {
    const keyPrefix = `club-expenses/${actor.id}/`
    if (!input.receiptStorageKey?.startsWith(keyPrefix) || !input.receiptFileName || !['application/pdf', 'image/jpeg', 'image/png'].includes(input.receiptContentType || '') || !Number.isInteger(input.receiptSizeBytes) || (input.receiptSizeBytes ?? 0) <= 0 || (input.receiptSizeBytes ?? 0) > 10 * 1024 * 1024) throw new ClubServiceError('Upload a valid private receipt first.')
    const object = await clubExpenseReceiptStorage.headObject(input.receiptStorageKey)
    if (!object || object.sizeBytes !== input.receiptSizeBytes || object.contentType !== input.receiptContentType) throw new ClubServiceError('Private receipt upload could not be verified.')
    receipt = { key: input.receiptStorageKey, name: input.receiptFileName.slice(0, 160), type: input.receiptContentType!, size: input.receiptSizeBytes! }
  }
  return prisma.$transaction(async (tx) => {
    const budget = await tx.clubBudget.findUnique({ where: { id: input.budgetId } })
    if (!budget) throw new ClubServiceError('Budget not found.')
    const autoApprove = input.amount <= DUAL_APPROVAL_KES
    if (autoApprove) {
      const reserved = await tx.$executeRaw`UPDATE "ClubBudget" SET "reserved" = "reserved" + ${input.amount}, "updatedAt" = NOW() WHERE "id" = ${budget.id} AND "reserved" + ${input.amount} <= "allocated"`
      if (!reserved) throw new ClubServiceError('Expense exceeds the remaining budget.')
    }
    const expense = await tx.clubExpense.create({ data: { budgetId: budget.id, title: input.title.trim(), amount: input.amount, receiptUrl: input.receiptUrl || null, receiptStorageKey: receipt?.key, receiptFileName: receipt?.name, receiptContentType: receipt?.type, receiptSizeBytes: receipt?.size, createdById: actor.id, status: autoApprove ? 'APPROVED' : 'PENDING_APPROVAL', approvedById: autoApprove ? actor.id : null, approvedAt: autoApprove ? new Date() : null } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: autoApprove ? 'club_expense_auto_approved' : 'club_expense_submitted', entity: 'ClubExpense', entityId: expense.id, after: { budgetId: budget.id, amount: expense.amount, status: expense.status, approvalThreshold: DUAL_APPROVAL_KES } } })
    return expense
  })
}

export async function recordClubSchoolDisbursement(input: { budgetId: string; amount: number; purpose: string; reference?: string; receivedAt: string }) {
  const { actor, roles } = await requireClubActor(); requireFinance(roles)
  if (!Number.isSafeInteger(input.amount) || input.amount < 1 || !input.purpose.trim() || input.purpose.length > 300 || Number.isNaN(new Date(input.receivedAt).getTime())) throw new ClubServiceError('Check disbursement details and amount.')
  return prisma.$transaction(async (tx) => {
    const budget = await tx.clubBudget.findUnique({ where: { id: input.budgetId } })
    if (!budget || budget.source !== 'SCHOOL') throw new ClubServiceError('Select a school allocation budget.')
    const disbursement = await tx.clubSchoolDisbursement.create({ data: { budgetId: budget.id, amount: input.amount, purpose: input.purpose.trim(), reference: input.reference?.trim() || null, receivedAt: new Date(input.receivedAt), recordedById: actor.id } })
    await tx.clubBudget.update({ where: { id: budget.id }, data: { allocated: { increment: input.amount } } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_school_disbursement_recorded', entity: 'ClubSchoolDisbursement', entityId: disbursement.id, after: { budgetId: budget.id, amount: input.amount, purpose: disbursement.purpose, reference: disbursement.reference } } })
    return disbursement
  })
}

export async function approveClubExpense(expenseId: string, decision: 'APPROVED' | 'REJECTED') {
  const { actor, roles } = await requireClubActor(); requireFinance(roles)
  return prisma.$transaction(async (tx) => {
    const before = await tx.clubExpense.findUnique({ where: { id: expenseId } })
    if (!before || before.status !== 'PENDING_APPROVAL') throw new ClubServiceError('Expense is no longer awaiting approval.')
    if (before.createdById === actor.id) throw new ClubServiceError('A different finance officer must review this expense.')
    if (decision === 'APPROVED') {
      const reserved = await tx.$executeRaw`UPDATE "ClubBudget" SET "reserved" = "reserved" + ${before.amount}, "updatedAt" = NOW() WHERE "id" = ${before.budgetId} AND "reserved" + ${before.amount} <= "allocated"`
      if (!reserved) throw new ClubServiceError('The budget no longer has enough remaining funds.')
    }
    const expense = await tx.clubExpense.update({ where: { id: expenseId }, data: { status: decision, approvedById: actor.id, approvedAt: new Date() } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: `club_expense_${decision.toLowerCase()}`, entity: 'ClubExpense', entityId: expenseId, before: { status: before.status }, after: { status: expense.status, amount: expense.amount } } })
    return expense
  })
}

export async function markClubExpensePaid(expenseId: string) {
  const { actor, roles } = await requireClubActor(); requireFinance(roles)
  return prisma.$transaction(async (tx) => {
    const before = await tx.clubExpense.findUnique({ where: { id: expenseId } })
    if (!before || before.status !== 'APPROVED') throw new ClubServiceError('Only an approved expense can be paid.')
    const expense = await tx.clubExpense.update({ where: { id: expenseId }, data: { status: 'PAID', paidAt: new Date() } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_expense_paid', entity: 'ClubExpense', entityId: expenseId, before: { status: before.status }, after: { status: expense.status, paidAt: expense.paidAt } } })
    return expense
  })
}
