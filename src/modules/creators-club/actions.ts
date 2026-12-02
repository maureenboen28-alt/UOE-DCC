'use server'

import { revalidatePath } from 'next/cache'
import { ClubServiceError, createClubJob, duplicateClubJob, updateClubJob, assignClubCreator, acceptOpenClubJob,
  submitClubClientRequest, approveClubClientRequest,
  decideClubAssignment, checkInClubAssignment, submitClubDeliverable, reviewClubDeliverable, startClubReview,
  recordManualClubPayment, suggestClubCreators } from './service'
import { createClubCreator } from './service'
import {
  clubJobCreateSchema, clubJobUpdateSchema, clubJobDuplicateSchema, clubAssignmentSchema,
  clubAssignmentDecisionSchema, clubOpenJobAcceptSchema, clubCreatorSuggestionSchema, clubRequestApprovalSchema, clubCheckInSchema, clubReviewStartSchema, clubDeliverableSchema,
  clubDeliverableReviewSchema, clubManualPaymentSchema, clubCreatorCreateSchema,
} from './schema'
import { clubDashboardConfigSchema } from './dashboard-config'
import { saveClubDashboardConfig } from './dashboard-service'
import { approveClubPayoutBatch, createClubPayoutBatch, reconcileClubIncomingPayment, retryConfirmedClubPayout, recordClubPayoutSms, disputeCreatorPayment } from './mpesa-service'
import { approveClubExpense, createClubBudget, createClubExpense, markClubExpensePaid, recordClubSchoolDisbursement, setClubBudgetAllocation } from './finance-service'
import { updateClubPortfolio } from './portfolio-service'
import { recordClubEquipment } from './equipment-service'
import { createClubJobInvoiceLink } from './job-invoice-service'

export type ClubActionState = { error?: string; success?: boolean; message?: string }
export type DashboardConfigActionState = { error?: string; success?: boolean }
export type ClubInvoiceLinkActionState = { error?: string; paymentUrl?: string; amount?: number }

export async function createClubJobInvoiceLinkAction(_previous: ClubInvoiceLinkActionState, form: FormData): Promise<ClubInvoiceLinkActionState> {
  try {
    const jobId = text(form, 'jobId')
    if (!jobId || jobId.length > 100) return { error: 'Select a valid job.' }
    return await createClubJobInvoiceLink(jobId)
  } catch (error) {
    return { error: error instanceof ClubServiceError ? error.message : 'Could not create the client payment link.' }
  }
}

export async function createClubPayoutBatchAction(form: FormData): Promise<void> {
  try {
    const ids = form.getAll('paymentIds').filter((id): id is string => typeof id === 'string' && id.length <= 100)
    await createClubPayoutBatch(ids)
    revalidatePath('/creators-club/payments')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not queue payout.') }
}

export async function approveClubPayoutBatchAction(form: FormData): Promise<void> {
  try {
    const id = text(form, 'batchId')
    if (!id || id.length > 100) return
    await approveClubPayoutBatch(id)
    revalidatePath('/creators-club/payments')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not approve payout batch.') }
}

export async function reconcileClubIncomingPaymentAction(form: FormData): Promise<void> {
  try {
    await reconcileClubIncomingPayment(text(form, 'incomingId'), text(form, 'jobId'))
    revalidatePath('/creators-club/payments')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not reconcile incoming payment.') }
}

export async function retryClubPayoutAction(form: FormData): Promise<void> {
  try {
    await retryConfirmedClubPayout(text(form, 'paymentId'))
    revalidatePath('/creators-club/payments')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not queue payout retry.') }
}

export async function recordClubPayoutSmsAction(form: FormData): Promise<void> {
  try {
    await recordClubPayoutSms(text(form, 'sms'))
    revalidatePath('/creators-club/payments')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not record the M-Pesa SMS.') }
}

export async function disputeClubPaymentAction(form: FormData): Promise<void> {
  try {
    await disputeCreatorPayment(text(form, 'paymentId'), text(form, 'note'))
    revalidatePath('/creators-club/my-statement')
    revalidatePath('/creators-club')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not submit payment dispute.') }
}

export async function clubFinanceAction(form: FormData): Promise<void> {
  try {
    const intent = text(form, 'intent')
    if (intent === 'budget') await createClubBudget({ name: text(form, 'name'), fiscalYear: Number(text(form, 'fiscalYear')), category: text(form, 'category'), allocated: Number(text(form, 'allocated')), source: text(form, 'source') as 'SCHOOL' | 'SPONSOR' | 'EVENT' | 'MEMBERSHIP' | 'CLIENT' })
    if (intent === 'expense') await createClubExpense({ budgetId: text(form, 'budgetId'), title: text(form, 'title'), amount: Number(text(form, 'amount')), receiptUrl: text(form, 'receiptUrl') || undefined, receiptStorageKey: text(form, 'receiptStorageKey') || undefined, receiptFileName: text(form, 'receiptFileName') || undefined, receiptContentType: text(form, 'receiptContentType') || undefined, receiptSizeBytes: text(form, 'receiptSizeBytes') ? Number(text(form, 'receiptSizeBytes')) : undefined })
    if (intent === 'disbursement') await recordClubSchoolDisbursement({ budgetId: text(form, 'budgetId'), amount: Number(text(form, 'amount')), purpose: text(form, 'purpose'), reference: text(form, 'reference') || undefined, receivedAt: text(form, 'receivedAt') })
    if (intent === 'allocation') await setClubBudgetAllocation({ budgetId: text(form, 'budgetId'), category: text(form, 'allocationCategory'), amount: Number(text(form, 'allocationAmount')) })
    if (intent === 'approve' || intent === 'reject') await approveClubExpense(text(form, 'expenseId'), intent === 'approve' ? 'APPROVED' : 'REJECTED')
    if (intent === 'paid') await markClubExpensePaid(text(form, 'expenseId'))
    revalidatePath('/creators-club/finance')
    revalidatePath('/creators-club')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not save finance record.') }
}

export async function updateClubPortfolioAction(form: FormData): Promise<void> {
  try {
    await updateClubPortfolio({ bio: text(form, 'bio'), portfolioUrl: text(form, 'portfolioUrl'), publicProfile: form.get('publicProfile') === 'on', smsOptIn: form.get('smsOptIn') === 'on' })
    revalidatePath('/creators-club/portfolio')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not update portfolio.') }
}

export async function clubEquipmentAction(form: FormData): Promise<void> {
  try {
    const action = text(form, 'action')
    if (!['ADD', 'CHECKOUT', 'RETURN', 'DAMAGE', 'REPAIR', 'RETIRE'].includes(action)) return
    await recordClubEquipment({ action: action as 'ADD' | 'CHECKOUT' | 'RETURN' | 'DAMAGE' | 'REPAIR' | 'RETIRE', equipmentId: text(form, 'equipmentId') || undefined, name: text(form, 'name') || undefined, serial: text(form, 'serial') || undefined, creatorId: text(form, 'creatorId') || undefined, notes: text(form, 'notes') || undefined })
    revalidatePath('/creators-club/equipment')
  } catch (error) { console.error(error instanceof ClubServiceError ? error.message : 'Could not update equipment.') }
}

function text(form: FormData, key: string) {
  const value = form.get(key)
  return typeof value === 'string' ? value : ''
}

function parse<T>(result: { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } }): T {
  if (result.success) return result.data
  throw new ClubServiceError(result.error.issues[0]?.message ?? 'Check the submitted details.')
}

async function run(work: () => Promise<unknown>, message: string): Promise<ClubActionState> {
  try {
    await work()
    revalidatePath('/creators-club')
    revalidatePath('/creators-club/jobs')
    revalidatePath('/creators-club/jobs/[jobId]', 'page')
    return { success: true, message }
  } catch (error) {
    if (error instanceof ClubServiceError) return { error: error.message }
    return { error: 'Could not save this club change. Please try again.' }
  }
}

export async function createClubJobAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubJobCreateSchema.safeParse({
      title: text(form, 'title'), type: text(form, 'type'), requester: text(form, 'requester'),
      venue: text(form, 'venue'), startsAt: text(form, 'startsAt'), deadline: text(form, 'deadline'),
      budget: Number(text(form, 'budget')), isClientRequest: form.get('isClientRequest') === 'on',
    }))
    await createClubJob(input)
  }, 'Job created.')
}

export async function createClubCreatorAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubCreatorCreateSchema.safeParse({
      userId: text(form, 'userId'), phone: text(form, 'phone'), equipmentOwned: text(form, 'equipmentOwned'),
      roleIds: form.getAll('roleIds').filter((value): value is string => typeof value === 'string'),
    }))
    await createClubCreator(input)
  }, 'Creator profile created.')
}

export async function submitClubClientRequestAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubJobCreateSchema.safeParse({
      title: text(form, 'title'), type: text(form, 'type'), requester: text(form, 'requester'),
      venue: text(form, 'venue'), startsAt: text(form, 'startsAt'), deadline: text(form, 'deadline'),
      budget: Number(text(form, 'budget')), isClientRequest: true,
    }))
    await submitClubClientRequest(input)
  }, 'Request submitted for Club approval.')
}

export async function approveClubClientRequestAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubRequestApprovalSchema.safeParse({ jobId: text(form, 'jobId') }))
    await approveClubClientRequest(input.jobId)
  }, 'Request approved and added to the open job board.')
}

export async function updateClubJobAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubJobUpdateSchema.safeParse({
      jobId: text(form, 'jobId'), title: text(form, 'title'), type: text(form, 'type'),
      requester: text(form, 'requester'), venue: text(form, 'venue'),
      startsAt: text(form, 'startsAt'), deadline: text(form, 'deadline'),
      budget: Number(text(form, 'budget')), isClientRequest: form.get('isClientRequest') === 'on',
    }))
    await updateClubJob(input.jobId, input)
  }, 'Job updated.')
}

export async function duplicateClubJobAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubJobDuplicateSchema.safeParse({
      jobId: text(form, 'jobId'), startsAt: text(form, 'startsAt'), deadline: text(form, 'deadline'),
    }))
    await duplicateClubJob(input.jobId, input.startsAt, input.deadline)
  }, 'Recurring job duplicated.')
}

export async function assignClubCreatorAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubAssignmentSchema.safeParse({
      jobId: text(form, 'jobId'), creatorId: text(form, 'creatorId'), roleId: text(form, 'roleId'),
      backupCreatorId: text(form, 'backupCreatorId'), agreedAmount: Number(text(form, 'agreedAmount')),
    }))
    await assignClubCreator(input)
  }, 'Creator assigned.')
}

export async function decideClubAssignmentAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubAssignmentDecisionSchema.safeParse({
      assignmentId: text(form, 'assignmentId'), decision: text(form, 'decision'),
    }))
    await decideClubAssignment(input.assignmentId, input.decision)
  }, 'Assignment updated.')
}

export async function acceptOpenClubJobAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubOpenJobAcceptSchema.safeParse({ jobId: text(form, 'jobId'), roleId: text(form, 'roleId') }))
    await acceptOpenClubJob(input.jobId, input.roleId)
  }, 'Job accepted. The role rate shown was recorded as the agreed amount.')
}

export type ClubSuggestionState = { names?: string[]; error?: string }

export async function suggestClubCreatorsAction(_state: ClubSuggestionState, form: FormData): Promise<ClubSuggestionState> {
  try {
    const input = parse(clubCreatorSuggestionSchema.safeParse({ jobId: text(form, 'jobId'), roleId: text(form, 'roleId') }))
    const suggestions = await suggestClubCreators(input.jobId, input.roleId)
    return { names: suggestions.slice(0, 5).map(({ creator, reason }) => `${creator.user.name}: ${reason}`) }
  } catch (error) {
    return { error: error instanceof ClubServiceError ? error.message : 'Could not load creator suggestions.' }
  }
}

export async function checkInClubAssignmentAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubCheckInSchema.safeParse({ assignmentId: text(form, 'assignmentId') }))
    await checkInClubAssignment(input.assignmentId)
  }, 'Checked in.')
}

export async function submitClubDeliverableAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubDeliverableSchema.safeParse({
      assignmentId: text(form, 'assignmentId'), link: text(form, 'link'), notes: text(form, 'notes'),
    }))
    await submitClubDeliverable(input)
  }, 'Deliverable submitted.')
}

export async function startClubReviewAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubReviewStartSchema.safeParse({ assignmentId: text(form, 'assignmentId') }))
    await startClubReview(input.assignmentId)
  }, 'Review started.')
}

export async function reviewClubDeliverableAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubDeliverableReviewSchema.safeParse({
      deliverableId: text(form, 'deliverableId'), decision: text(form, 'decision'),
      qualityScore: text(form, 'qualityScore') ? Number(text(form, 'qualityScore')) : undefined,
      timelinessScore: text(form, 'timelinessScore') ? Number(text(form, 'timelinessScore')) : undefined,
      professionalismScore: text(form, 'professionalismScore') ? Number(text(form, 'professionalismScore')) : undefined,
      comment: text(form, 'comment'),
    }))
    await reviewClubDeliverable(input)
  }, 'Deliverable review saved.')
}

export async function recordManualClubPaymentAction(_state: ClubActionState, form: FormData) {
  return run(async () => {
    const input = parse(clubManualPaymentSchema.safeParse({
      assignmentId: text(form, 'assignmentId'), amount: Number(text(form, 'amount')),
      method: text(form, 'method'), mpesaReceipt: text(form, 'mpesaReceipt'),
      phone: text(form, 'phone'), reference: text(form, 'reference'),
      paid: form.get('paid') === 'on',
    }))
    await recordManualClubPayment(input)
  }, 'Manual payment recorded.')
}

export async function saveClubDashboardAction(_state: DashboardConfigActionState, form: FormData): Promise<DashboardConfigActionState> {
  try {
    const serialized = text(form, 'configJson')
    if (serialized.length > 20_000) return { error: 'Dashboard configuration is too large.' }
    let value: unknown
    try { value = JSON.parse(serialized) } catch { return { error: 'Dashboard form data could not be read.' } }
    const parsed = clubDashboardConfigSchema.safeParse(value)
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Check the dashboard fields.' }
    await saveClubDashboardConfig(parsed.data)
    revalidatePath('/creators-club')
    return { success: true }
  } catch (error) {
    return { error: error instanceof ClubServiceError ? error.message : 'Could not save dashboard settings.' }
  }
}
