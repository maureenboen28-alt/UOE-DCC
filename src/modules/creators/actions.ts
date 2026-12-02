'use server'

import { revalidatePath } from 'next/cache'
import { AccessError, requirePermission } from '@/lib/permissions'
import {
  applicationDecisionSchema, applicationSchema, applicationUpdateSchema, applicationWithdrawalSchema,
  assignmentPaymentSchema, assignmentResponseSchema, assignmentReviewSchema, creatorProfileSchema,
  deliverableSchema, followerAccountSchema, followerReviewSchema, opportunitySchema,
} from './schema'
import {
  applyForCreatorOpportunity, createCreatorOpportunity, CreatorServiceError, payCreatorAssignment,
  respondToCreatorAssignment, reviewCreatorApplication, reviewCreatorDeliverable, reviewFollowerAccount,
  saveCreatorProfile, submitCreatorDeliverable, submitFollowerAccount, updateCreatorApplication,
  withdrawCreatorApplication,
} from './service'

export type CreatorActionState = { error?: string; success?: boolean; message?: string }

function value(form: FormData, key: string) {
  const raw = form.get(key)
  return typeof raw === 'string' ? raw : ''
}

function parsedData<T>(result: { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } }): T {
  if (result.success) return result.data
  throw new CreatorServiceError(result.error.issues[0]?.message ?? 'Check the creator details.')
}

async function run(work: () => Promise<unknown>, successMessage: string): Promise<CreatorActionState> {
  try {
    await work()
    revalidatePath('/member/creators')
    revalidatePath('/admin/creators')
    revalidatePath('/admin/funds')
    revalidatePath('/admin/finance')
    return { success: true, message: successMessage }
  } catch (error) {
    if (error instanceof AccessError || error instanceof CreatorServiceError) return { error: error.message }
    return { error: 'Could not save this creator change. Please try again.' }
  }
}

export async function saveCreatorProfileAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(creatorProfileSchema.safeParse({
      bio: value(form, 'bio'), skills: value(form, 'skills'),
      availability: value(form, 'availability'), portfolioUrl: value(form, 'portfolioUrl'),
    }))
    await saveCreatorProfile(actor.member.id, input)
  }, 'Creator profile saved.')
}

export async function submitFollowerAccountAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(followerAccountSchema.safeParse({
      platform: value(form, 'platform'), handle: value(form, 'handle'),
      followerCount: Number(value(form, 'followerCount')),
      evidenceUrl: value(form, 'evidenceUrl'),
    }))
    await submitFollowerAccount(actor.member.id, input, actor.id)
  }, 'Follower details submitted for committee verification.')
}

export async function applyForCreatorOpportunityAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(applicationSchema.safeParse({
      opportunityId: value(form, 'opportunityId'), proposal: value(form, 'proposal'),
    }))
    await applyForCreatorOpportunity(actor.member.id, input, actor.id)
  }, 'Application submitted.')
}

export async function updateCreatorApplicationAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(applicationUpdateSchema.safeParse({
      applicationId: value(form, 'applicationId'), proposal: value(form, 'proposal'),
    }))
    await updateCreatorApplication(actor.member.id, input)
  }, 'Application updated.')
}

export async function withdrawCreatorApplicationAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(applicationWithdrawalSchema.safeParse({ applicationId: value(form, 'applicationId') }))
    await withdrawCreatorApplication(actor.member.id, input, actor.id)
  }, 'Application withdrawn.')
}

export async function respondToCreatorAssignmentAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(assignmentResponseSchema.safeParse({
      assignmentId: value(form, 'assignmentId'), decision: value(form, 'decision'),
    }))
    await respondToCreatorAssignment(actor.member.id, input, actor.id)
  }, 'Assignment status updated.')
}

export async function submitCreatorDeliverableAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:read')
    if (!actor.member) throw new CreatorServiceError('A linked club member account is required.')
    const input = parsedData(deliverableSchema.safeParse({
      assignmentId: value(form, 'assignmentId'), deliverableUrl: value(form, 'deliverableUrl'),
    }))
    await submitCreatorDeliverable(actor.member.id, input, actor.id)
  }, 'Deliverable submitted for review.')
}

export async function createCreatorOpportunityAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:manage')
    const min = value(form, 'feeMin')
    const max = value(form, 'feeMax')
    const input = parsedData(opportunitySchema.safeParse({
      title: value(form, 'title'), projectName: value(form, 'projectName'),
      brief: value(form, 'brief'), requiredSkills: value(form, 'requiredSkills'),
      deliverables: value(form, 'deliverables'), selectionCriteria: value(form, 'selectionCriteria'),
      deadline: value(form, 'deadline'), feeMin: min ? Number(min) : null,
      feeMax: max ? Number(max) : null, productionId: value(form, 'productionId'),
      festivalId: value(form, 'festivalId'),
      fundAllocationId: value(form, 'fundAllocationId'),
    }))
    await createCreatorOpportunity(input, actor.id)
  }, 'Creator opportunity published.')
}

export async function reviewCreatorApplicationAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:manage')
    const input = parsedData(applicationDecisionSchema.safeParse({
      applicationId: value(form, 'applicationId'), decision: value(form, 'decision'),
      note: value(form, 'note'),
      agreedFee: value(form, 'agreedFee') ? Number(value(form, 'agreedFee')) : undefined,
    }))
    await reviewCreatorApplication(input, actor.id)
  }, 'Application decision saved.')
}

export async function reviewFollowerAccountAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:manage')
    const input = parsedData(followerReviewSchema.safeParse({
      accountId: value(form, 'accountId'), decision: value(form, 'decision'), note: value(form, 'note'),
    }))
    await reviewFollowerAccount(input, actor.id)
  }, 'Follower account review saved.')
}

export async function reviewCreatorDeliverableAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('creators:manage')
    const input = parsedData(assignmentReviewSchema.safeParse({
      assignmentId: value(form, 'assignmentId'), decision: value(form, 'decision'), note: value(form, 'note'),
    }))
    await reviewCreatorDeliverable(input, actor.id)
  }, 'Deliverable review saved.')
}

export async function payCreatorAssignmentAction(_state: CreatorActionState, form: FormData) {
  return run(async () => {
    const actor = await requirePermission('finance:manage')
    const input = parsedData(assignmentPaymentSchema.safeParse({
      assignmentId: value(form, 'assignmentId'), paymentReference: value(form, 'paymentReference'),
    }))
    await payCreatorAssignment(input, actor.id)
  }, 'Creator compensation recorded.')
}
