import 'server-only'
import { parseNairobiDate } from '@/lib/dates'
import { writeAuditLog } from '@/lib/audit'
import { lockRow } from '@/lib/row-lock'
import { calculateAllocationAvailability, calculateFollowerLeaderboards } from './rules'
import { creatorsRepository } from './repository'
import type {
  applicationDecisionSchema, applicationSchema, applicationUpdateSchema, applicationWithdrawalSchema,
  assignmentPaymentSchema, assignmentResponseSchema,
  assignmentReviewSchema, creatorProfileSchema, deliverableSchema, followerAccountSchema,
  followerReviewSchema, opportunitySchema,
} from './schema'
import type { z } from 'zod'

export class CreatorServiceError extends Error {}

type CreatorProfileInput = z.infer<typeof creatorProfileSchema>
type FollowerAccountInput = z.infer<typeof followerAccountSchema>
type FollowerReviewInput = z.infer<typeof followerReviewSchema>
type OpportunityInput = z.infer<typeof opportunitySchema>
type ApplicationInput = z.infer<typeof applicationSchema>
type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>
type ApplicationWithdrawalInput = z.infer<typeof applicationWithdrawalSchema>
type ApplicationDecisionInput = z.infer<typeof applicationDecisionSchema>
type AssignmentResponseInput = z.infer<typeof assignmentResponseSchema>
type DeliverableInput = z.infer<typeof deliverableSchema>
type AssignmentReviewInput = z.infer<typeof assignmentReviewSchema>
type AssignmentPaymentInput = z.infer<typeof assignmentPaymentSchema>

function assertAllocationHasRoom(balance: Awaited<ReturnType<typeof creatorsRepository.allocationBalanceInputs>>, amount: number) {
  if (!balance.allocation || balance.allocation.status !== 'OPEN') {
    throw new CreatorServiceError('The selected project allocation is unavailable.')
  }
  const funds = calculateAllocationAvailability({
    awardAmount: balance.allocation.awardAmount,
    received: balance.received,
    spent: balance.spent,
    committed: balance.committed,
  })
  if (funds.overCommitted || amount > funds.available) {
    throw new CreatorServiceError('The allocation does not have enough received funds available for this commitment.')
  }
}

export async function getCreatorDirectory() {
  const members = await creatorsRepository.listCurrentMembers()
  return {
    members,
    leaderboards: calculateFollowerLeaderboards(members.map((member) => ({
      id: member.id,
      fullName: member.fullName,
      socialAccounts: member.creatorProfile?.socialAccounts ?? [],
    }))),
  }
}

export async function saveCreatorProfile(memberId: string, input: CreatorProfileInput) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can manage creator profiles.')
    }
    return creatorsRepository.upsertProfile(tx, memberId, {
      bio: input.bio || null,
      skills: input.skills,
      availability: input.availability || null,
      portfolioUrl: input.portfolioUrl || null,
    })
  })
}

export async function submitFollowerAccount(memberId: string, input: FollowerAccountInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can submit social account details.')
    }
    const profile = await creatorsRepository.ensureProfile(tx, memberId)
    const account = await creatorsRepository.upsertFollowerAccount(tx, profile.id, {
      platform: input.platform,
      handle: input.handle,
      submittedFollowerCount: input.followerCount,
      evidenceUrl: input.evidenceUrl || null,
    })
    await writeAuditLog(tx, {
      actorId,
      action: 'CREATOR_FOLLOWER_SUBMITTED',
      entity: 'CreatorFollowerAccount',
      entityId: account.id,
      details: { platform: input.platform, status: 'UNVERIFIED' },
    })
    return account
  })
}

export async function reviewFollowerAccount(input: FollowerReviewInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    const account = await creatorsRepository.followerAccount(tx, input.accountId)
    if (!account) throw new CreatorServiceError('Social account not found.')
    const verifiedAt = new Date()
    const updated = await creatorsRepository.updateFollowerVerification(tx, account.id, {
      status: input.decision,
      verifiedById: actorId,
      verifiedAt,
      verifiedFollowerCount: input.decision === 'VERIFIED' ? account.submittedFollowerCount : null,
      note: input.note || null,
    })
    await writeAuditLog(tx, {
      actorId,
      action: 'CREATOR_FOLLOWER_REVIEWED',
      entity: 'CreatorFollowerAccount',
      entityId: account.id,
      details: { status: input.decision, verifiedAt: verifiedAt.toISOString() },
    })
    return updated
  })
}

export async function listMemberCreatorWork(memberId: string) {
  const eligible = await creatorsRepository.transaction((tx) => creatorsRepository.activeCurrentMember(tx, memberId))
  if (!eligible) throw new CreatorServiceError('Only active current-season members can view creator opportunities.')
  const [opportunities, applications, assignments] = await Promise.all([
    creatorsRepository.listOpenOpportunities(memberId),
    creatorsRepository.listMyApplications(memberId),
    creatorsRepository.listMemberAssignments(memberId),
  ])
  return { opportunities, applications, assignments }
}

export async function createCreatorOpportunity(input: OpportunityInput, actorId: string) {
  const deadline = parseNairobiDate(input.deadline)
  if (deadline.getTime() <= Date.now()) throw new CreatorServiceError('Opportunity deadline must be in the future.')
  return creatorsRepository.transaction(async (tx) => {
    const [production, festival, allocation] = await creatorsRepository.opportunityScope(
      tx, input.productionId || '', input.festivalId || '', input.fundAllocationId || '',
    )
    if (input.productionId && !production) throw new CreatorServiceError('Choose a valid production.')
    if (input.festivalId && !festival) throw new CreatorServiceError('Choose a valid festival or event.')
    if (input.fundAllocationId && (!allocation || allocation.status !== 'OPEN')) {
      throw new CreatorServiceError('Choose an open project allocation.')
    }
    if (allocation?.productionId && input.productionId && allocation.productionId !== input.productionId) {
      throw new CreatorServiceError('The allocation and production must belong to the same project.')
    }
    if (allocation?.festivalId && input.festivalId && allocation.festivalId !== input.festivalId) {
      throw new CreatorServiceError('The allocation and event must belong to the same project.')
    }
    const productionId = input.productionId || allocation?.productionId || null
    const festivalId = input.festivalId || allocation?.festivalId || null
    const opportunity = await creatorsRepository.createOpportunity(tx, {
      title: input.title,
      projectName: input.projectName,
      brief: input.brief,
      requiredSkills: input.requiredSkills,
      deliverables: input.deliverables,
      selectionCriteria: input.selectionCriteria || null,
      deadline,
      feeMin: input.feeMin,
      feeMax: input.feeMax,
      status: 'OPEN',
      publishedAt: new Date(),
      productionId,
      festivalId,
      fundAllocationId: input.fundAllocationId || null,
      createdById: actorId,
    })
    await writeAuditLog(tx, {
      actorId, action: 'CREATOR_OPPORTUNITY_PUBLISHED', entity: 'CreatorOpportunity', entityId: opportunity.id,
      details: { projectName: opportunity.projectName, productionId: opportunity.productionId, fundAllocationId: opportunity.fundAllocationId },
    })
    return opportunity
  })
}

export async function publishCreatorOpportunity(id: string, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    const now = new Date()
    const updated = await creatorsRepository.markOpportunityPublished(tx, id, now)
    if (!updated.count) throw new CreatorServiceError('Only a draft opportunity can be published.')
    await writeAuditLog(tx, {
      actorId, action: 'CREATOR_OPPORTUNITY_PUBLISHED', entity: 'CreatorOpportunity', entityId: id,
      details: { publishedAt: now.toISOString() },
    })
  })
}

export async function applyForCreatorOpportunity(memberId: string, input: ApplicationInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can apply.')
    }
    await lockRow(tx, 'CreatorOpportunity', input.opportunityId)
    const opportunity = await creatorsRepository.opportunityForApply(tx, input.opportunityId)
    if (!opportunity || opportunity.status !== 'OPEN' || opportunity.deadline < new Date()) {
      throw new CreatorServiceError('This opportunity is closed or past its deadline.')
    }
    const application = await creatorsRepository.createApplication(tx, {
      opportunityId: opportunity.id, memberId, proposal: input.proposal,
    })
    await writeAuditLog(tx, {
      actorId,
      action: 'CREATOR_APPLICATION_SUBMITTED', entity: 'CreatorApplication', entityId: application.id,
      details: { opportunityId: opportunity.id },
    })
    return application
  })
}

export async function updateCreatorApplication(memberId: string, input: ApplicationUpdateInput) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can update applications.')
    }
    const application = await creatorsRepository.applicationForMember(tx, input.applicationId, memberId)
    if (!application || application.status !== 'SUBMITTED' || application.opportunity.status !== 'OPEN'
      || application.opportunity.deadline < new Date()) {
      throw new CreatorServiceError('This application can no longer be changed.')
    }
    return creatorsRepository.updateApplicationProposal(tx, application.id, input.proposal)
  })
}

export async function withdrawCreatorApplication(memberId: string, input: ApplicationWithdrawalInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can withdraw applications.')
    }
    const application = await creatorsRepository.applicationForMember(tx, input.applicationId, memberId)
    if (!application || application.status !== 'SUBMITTED' || application.opportunity.status !== 'OPEN'
      || application.opportunity.deadline < new Date()) {
      throw new CreatorServiceError('This application can no longer be withdrawn.')
    }
    const changed = await creatorsRepository.transitionApplication(tx, application.id, ['SUBMITTED'], { status: 'WITHDRAWN' })
    if (!changed.count) throw new CreatorServiceError('This application can no longer be withdrawn.')
    await writeAuditLog(tx, {
      actorId, action: 'CREATOR_APPLICATION_WITHDRAWN', entity: 'CreatorApplication', entityId: application.id,
      details: { opportunityId: application.opportunityId },
    })
  })
}

export async function reviewCreatorApplication(input: ApplicationDecisionInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    const application = await creatorsRepository.applicationForDecision(tx, input.applicationId)
    if (!application) throw new CreatorServiceError('Application not found.')
    await lockRow(tx, 'CreatorOpportunity', application.opportunityId)
    const current = await creatorsRepository.applicationForDecision(tx, input.applicationId)
    if (!current || !['SUBMITTED', 'SHORTLISTED'].includes(current.status)) {
      throw new CreatorServiceError('This application has already been decided.')
    }
    const decidedAt = new Date()
    if (input.decision === 'SELECTED') {
      if (!await creatorsRepository.activeCurrentMember(tx, current.memberId)) {
        throw new CreatorServiceError('Only an active current-season member can be selected.')
      }
      if (current.opportunity.status !== 'OPEN' || current.opportunity.deadline < decidedAt) {
        throw new CreatorServiceError('This opportunity is no longer open.')
      }
      const selected = await creatorsRepository.selectedApplication(tx, current.opportunityId)
      if (selected) throw new CreatorServiceError('A creator has already been selected for this opportunity.')
      const agreedFee = input.agreedFee!
      if (current.opportunity.feeMin !== null && agreedFee < current.opportunity.feeMin) {
        throw new CreatorServiceError('The agreed fee is below the published fee range.')
      }
      if (current.opportunity.feeMax !== null && agreedFee > current.opportunity.feeMax) {
        throw new CreatorServiceError('The agreed fee exceeds the published fee range.')
      }
      if (current.opportunity.fundAllocationId) {
        await lockRow(tx, 'UniversityFundAllocation', current.opportunity.fundAllocationId)
        const balance = await creatorsRepository.allocationBalanceInputs(tx, current.opportunity.fundAllocationId)
        assertAllocationHasRoom(balance, agreedFee)
      }
      const changed = await creatorsRepository.transitionApplication(tx, current.id, ['SUBMITTED', 'SHORTLISTED'], {
        status: 'SELECTED', decisionNote: input.note || null, decidedById: actorId, decidedAt,
      })
      if (!changed.count) throw new CreatorServiceError('This application has already been decided.')
      const commitment = current.opportunity.fundAllocationId && agreedFee > 0
        ? await creatorsRepository.createCommitment(tx, {
          allocationId: current.opportunity.fundAllocationId,
          title: `Creator assignment: ${current.opportunity.title}`,
          amount: agreedFee,
          status: 'COMMITTED',
          createdById: actorId,
        })
        : null
      const assignment = await creatorsRepository.createAssignment(tx, {
        opportunityId: current.opportunityId,
        applicationId: current.id,
        memberId: current.memberId,
        productionId: current.opportunity.productionId,
        festivalId: current.opportunity.festivalId,
        fundAllocationId: current.opportunity.fundAllocationId,
        commitmentId: commitment?.id ?? null,
        scope: current.opportunity.brief,
        deliverables: current.opportunity.deliverables,
        dueAt: current.opportunity.deadline,
        agreedFee,
        status: 'OFFERED',
        compensationStatus: agreedFee > 0 ? 'DUE' : 'NOT_APPLICABLE',
      })
      await creatorsRepository.declineOtherApplications(tx, current.opportunityId, current.id, actorId, decidedAt)
      await creatorsRepository.closeOpportunity(tx, current.opportunityId)
      await writeAuditLog(tx, {
        actorId, action: 'CREATOR_APPLICATION_SELECTED', entity: 'CreatorApplication', entityId: current.id,
        details: { opportunityId: current.opportunityId, agreedFee, assignmentId: assignment.id },
      })
      return assignment
    }
    const changed = await creatorsRepository.transitionApplication(tx, current.id, ['SUBMITTED', 'SHORTLISTED'], {
      status: input.decision, decisionNote: input.note || null, decidedById: actorId, decidedAt,
    })
    if (!changed.count) throw new CreatorServiceError('This application has already been decided.')
    await writeAuditLog(tx, {
      actorId, action: 'CREATOR_APPLICATION_REVIEWED', entity: 'CreatorApplication', entityId: current.id,
      details: { opportunityId: current.opportunityId, status: input.decision },
    })
    return { status: input.decision }
  })
}

export async function respondToCreatorAssignment(memberId: string, input: AssignmentResponseInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can respond to assignments.')
    }
    await lockRow(tx, 'CreatorAssignment', input.assignmentId)
    const assignment = await creatorsRepository.assignmentForMember(tx, input.assignmentId, memberId)
    const validStatus = input.decision === 'IN_PROGRESS'
      ? assignment?.status === 'ACCEPTED'
      : assignment?.status === 'OFFERED'
    if (!assignment || !validStatus) throw new CreatorServiceError('This assignment offer is no longer available.')
    const status = input.decision
    const validFrom: ('ACCEPTED' | 'OFFERED')[] = input.decision === 'IN_PROGRESS' ? ['ACCEPTED'] : ['OFFERED']
    const updated = await creatorsRepository.transitionAssignment(tx, assignment.id, validFrom, {
      status,
      ...(input.decision === 'DECLINED' ? { compensationStatus: 'NOT_APPLICABLE' } : {}),
    })
    if (!updated.count) throw new CreatorServiceError('This assignment offer is no longer available.')
    if (input.decision === 'DECLINED' && assignment.commitmentId) {
      if (assignment.fundAllocationId) await lockRow(tx, 'UniversityFundAllocation', assignment.fundAllocationId)
      await creatorsRepository.releaseCommitment(tx, assignment.commitmentId)
    }
    await writeAuditLog(tx, {
      actorId,
      action: 'CREATOR_ASSIGNMENT_RESPONDED', entity: 'CreatorAssignment', entityId: assignment.id,
      details: { status },
    })
  })
}

export async function submitCreatorDeliverable(memberId: string, input: DeliverableInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    if (!await creatorsRepository.activeCurrentMember(tx, memberId)) {
      throw new CreatorServiceError('Only active current-season members can submit deliverables.')
    }
    await lockRow(tx, 'CreatorAssignment', input.assignmentId)
    const assignment = await creatorsRepository.assignmentForMember(tx, input.assignmentId, memberId)
    if (!assignment || !['ACCEPTED', 'IN_PROGRESS', 'REVISION_REQUESTED'].includes(assignment.status)) {
      throw new CreatorServiceError('This assignment is not accepting a deliverable.')
    }
    const updated = await creatorsRepository.transitionAssignment(tx, assignment.id, ['ACCEPTED', 'IN_PROGRESS', 'REVISION_REQUESTED'], {
      status: 'SUBMITTED', deliverableUrl: input.deliverableUrl, reviewNote: null,
    })
    if (!updated.count) throw new CreatorServiceError('This assignment changed. Refresh and try again.')
    await writeAuditLog(tx, {
      actorId,
      action: 'CREATOR_DELIVERABLE_SUBMITTED', entity: 'CreatorAssignment', entityId: assignment.id,
      details: { status: 'SUBMITTED' },
    })
  })
}

export async function reviewCreatorDeliverable(input: AssignmentReviewInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    await lockRow(tx, 'CreatorAssignment', input.assignmentId)
    const assignment = await creatorsRepository.assignmentForReview(tx, input.assignmentId)
    if (!assignment || assignment.status !== 'SUBMITTED') throw new CreatorServiceError('This assignment has no deliverable awaiting review.')
    const status = input.decision === 'APPROVED' && assignment.agreedFee === 0 ? 'COMPLETED' : input.decision
    const updated = await creatorsRepository.transitionAssignment(tx, assignment.id, ['SUBMITTED'], {
      status, reviewNote: input.note,
    })
    if (!updated.count) throw new CreatorServiceError('This assignment changed. Refresh and try again.')
    await writeAuditLog(tx, {
      actorId, action: 'CREATOR_DELIVERABLE_REVIEWED', entity: 'CreatorAssignment', entityId: assignment.id,
      details: { status },
    })
  })
}

export async function payCreatorAssignment(input: AssignmentPaymentInput, actorId: string) {
  return creatorsRepository.transaction(async (tx) => {
    await lockRow(tx, 'CreatorAssignment', input.assignmentId)
    const assignment = await creatorsRepository.assignmentForPayment(tx, input.assignmentId)
    if (!assignment || assignment.status !== 'APPROVED' || assignment.compensationStatus !== 'DUE' || assignment.agreedFee <= 0) {
      throw new CreatorServiceError('Only an approved, unpaid creator assignment can be paid.')
    }
    if (assignment.fundAllocationId) {
      await lockRow(tx, 'UniversityFundAllocation', assignment.fundAllocationId)
      const balance = await creatorsRepository.allocationBalanceInputs(tx, assignment.fundAllocationId)
      assertAllocationHasRoom(balance, 0)
    }
    const paidAt = new Date()
    const entry = await creatorsRepository.createPaymentEntry(tx, {
      type: 'EXPENSE',
      category: 'Creator compensation',
      amount: assignment.agreedFee,
      description: `Creator compensation for ${assignment.opportunity.title}`,
      receiptReference: input.paymentReference,
      occurredAt: paidAt,
      seasonId: assignment.production?.seasonId ?? null,
      productionId: assignment.productionId,
      fundAllocationId: assignment.fundAllocationId,
      allocationCommitmentId: assignment.commitmentId,
      creatorAssignmentId: assignment.id,
      recordedById: actorId,
    })
    const updated = await creatorsRepository.updateAssignmentPaid(tx, assignment.id, actorId, paidAt, input.paymentReference)
    if (!updated.count) throw new CreatorServiceError('This assignment has already been paid.')
    if (assignment.commitmentId) {
      const commitment = await creatorsRepository.markCommitmentSpent(tx, assignment.commitmentId)
      if (!commitment.count) throw new CreatorServiceError('The project commitment is no longer active.')
    }
    await creatorsRepository.transitionAssignment(tx, assignment.id, ['APPROVED'], { status: 'COMPLETED' })
    await writeAuditLog(tx, {
      actorId, action: 'CREATOR_COMPENSATION_PAID', entity: 'CreatorAssignment', entityId: assignment.id,
      details: { amount: assignment.agreedFee, financeEntryId: entry.id, fundAllocationId: assignment.fundAllocationId },
    })
    return entry
  })
}

export async function getCreatorAdminData() {
  const [directory, opportunities, productions, festivals, allocations, followerReviews, assignments] = await Promise.all([
    getCreatorDirectory(),
    creatorsRepository.listAdminOpportunities(),
    creatorsRepository.listOpportunityOptions(),
    creatorsRepository.listFestivalOptions(),
    creatorsRepository.listAllocationOptions(),
    creatorsRepository.listFollowerReviews(),
    creatorsRepository.listAssignmentsForAdmin(),
  ])
  return { ...directory, opportunities, productions, festivals, allocations, followerReviews, assignments }
}
