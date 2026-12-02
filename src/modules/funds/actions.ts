'use server'

import { revalidatePath } from 'next/cache'
import { AccessError, requirePermission } from '@/lib/permissions'
import {
  allocationCommitmentSchema, allocationExpenseSchema, allocationReceiptSchema,
  allocationCommitmentReleaseSchema, allocationSchema, allocationStatusSchema,
} from './schema'
import {
  createAllocationCommitment, createUniversityAllocation, FundsServiceError,
  recordAllocationExpense, recordUniversityAllocationReceipt, releaseAllocationCommitment,
  updateUniversityAllocationStatus,
} from './service'

export type FundsActionState = { error?: string; success?: boolean; message?: string }

function value(form: FormData, key: string) {
  const raw = form.get(key)
  return typeof raw === 'string' ? raw : ''
}

function number(form: FormData, key: string) {
  const raw = value(form, key)
  return raw ? Number(raw) : Number.NaN
}

function parse<T>(result: { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } }): T {
  if (result.success) return result.data
  throw new FundsServiceError(result.error.issues[0]?.message ?? 'Check the allocation details.')
}

async function run(work: () => Promise<unknown>, message: string): Promise<FundsActionState> {
  try {
    await work()
    revalidatePath('/admin/funds')
    revalidatePath('/admin/finance')
    revalidatePath('/admin/creators')
    return { success: true, message }
  } catch (error) {
    if (error instanceof AccessError || error instanceof FundsServiceError) return { error: error.message }
    return { error: 'Could not save this fund allocation change. Please try again.' }
  }
}

export async function createUniversityAllocationAction(_state: FundsActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('funds:manage')
    const input = parse(allocationSchema.safeParse({
      projectName: value(form, 'projectName'), purpose: value(form, 'purpose'),
      restrictions: value(form, 'restrictions'), awardAmount: number(form, 'awardAmount'),
      awardReference: value(form, 'awardReference'), awardedAt: value(form, 'awardedAt'),
      expectedReceivedAt: value(form, 'expectedReceivedAt'), productionId: value(form, 'productionId'),
      festivalId: value(form, 'festivalId'),
    }))
    await createUniversityAllocation(input, actor.id)
  }, 'University project allocation recorded as awarded. No money is counted as received until receipt is recorded.')
}

export async function recordUniversityAllocationReceiptAction(_state: FundsActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('funds:manage')
    const input = parse(allocationReceiptSchema.safeParse({
      allocationId: value(form, 'allocationId'), amount: number(form, 'amount'),
      receivedAt: value(form, 'receivedAt'), reference: value(form, 'reference'),
    }))
    await recordUniversityAllocationReceipt(input, actor.id)
  }, 'Receipt recorded and linked to the finance ledger.')
}

export async function createAllocationCommitmentAction(_state: FundsActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('funds:manage')
    const input = parse(allocationCommitmentSchema.safeParse({
      allocationId: value(form, 'allocationId'), title: value(form, 'title'), amount: number(form, 'amount'),
    }))
    await createAllocationCommitment(input, actor.id)
  }, 'Project spending commitment recorded.')
}

export async function recordAllocationExpenseAction(_state: FundsActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('funds:manage')
    const input = parse(allocationExpenseSchema.safeParse({
      allocationId: value(form, 'allocationId'), commitmentId: value(form, 'commitmentId'),
      category: value(form, 'category'), description: value(form, 'description'),
      amount: number(form, 'amount'), occurredAt: value(form, 'occurredAt'),
      receiptReference: value(form, 'receiptReference'),
    }))
    await recordAllocationExpense(input, actor.id)
  }, 'Project expense recorded and linked to the finance ledger.')
}

export async function releaseAllocationCommitmentAction(_state: FundsActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('funds:manage')
    const input = parse(allocationCommitmentReleaseSchema.safeParse({
      allocationId: value(form, 'allocationId'), commitmentId: value(form, 'commitmentId'),
    }))
    await releaseAllocationCommitment(input, actor.id)
  }, 'Project commitment released.')
}

export async function updateUniversityAllocationStatusAction(_state: FundsActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('funds:manage')
    const input = parse(allocationStatusSchema.safeParse({
      allocationId: value(form, 'allocationId'), status: value(form, 'status'),
    }))
    await updateUniversityAllocationStatus(input, actor.id)
  }, 'University allocation status updated.')
}
