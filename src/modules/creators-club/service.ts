import 'server-only'
import { requireRole, requireUser } from '@/lib/permissions'
import { creatorsClubRepository } from './repository'
import { canAccessCreatorsClub, canManageClubJobs, canManageClubPayments, canReviewClubDeliverables, canViewAllClubJobs, clubRoleFromActor, hasActiveCurrentSeasonMembership } from './rules'
import type { ClubAssignmentStatus, Prisma } from '@prisma/client'
import { normalizeKenyanPhone } from '@/lib/validation/phone'
import { sendClubNewJobSms, sendClubAssignmentSms } from './notifications-service'

export class ClubServiceError extends Error {}

async function notifyActiveClubCreators(tx: Prisma.TransactionClient, job: { title: string; referenceCode: string; startsAt: Date; deadline: Date }) {
  const creators = await tx.clubCreator.findMany({ where: { status: 'ACTIVE' }, select: { userId: true } })
  if (!creators.length) return
  await tx.clubNotification.createMany({ data: creators.map(({ userId }) => ({ userId, title: 'New content job', message: `${job.referenceCode}: ${job.title} · shoot ${job.startsAt.toLocaleDateString()} · deadline ${job.deadline.toLocaleDateString()}. Open the Club job board to review.` })) })
}

async function syncClubJobStatus(tx: Prisma.TransactionClient, jobId: string) {
  const assignments = await tx.clubJobAssignment.findMany({ where: { jobId }, select: { status: true } })
  const statuses = assignments.map(({ status }) => status)
  const active = statuses.filter((item) => item !== 'CANCELLED' && item !== 'DECLINED')
  let status: 'OPEN' | 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'PAID' | 'CANCELLED'
  if (!statuses.length) status = 'OPEN'
  else if (!active.length) status = statuses.every((item) => item === 'CANCELLED') ? 'CANCELLED' : 'OPEN'
  else if (active.every((item) => item === 'PAID')) status = 'PAID'
  else if (active.every((item) => item === 'PAID' || item === 'APPROVED')) status = 'APPROVED'
  else if (active.includes('IN_PROGRESS')) status = 'IN_PROGRESS'
  else if (active.includes('UNDER_REVIEW')) status = 'UNDER_REVIEW'
  else if (active.includes('SUBMITTED')) status = 'SUBMITTED'
  else if (active.includes('ACCEPTED')) status = 'ACCEPTED'
  else if (active.includes('ASSIGNED')) status = 'ASSIGNED'
  else status = 'OPEN'
  await tx.clubJob.update({ where: { id: jobId }, data: { status } })
}

export async function requireClubActor() {
  const actor = await requireUser()
  const rows = await creatorsClubRepository.clubRoles(actor.id)
  const roles = clubRoleFromActor(actor.role, rows.map((row) => row.role))
  if (!canAccessCreatorsClub(roles)) throw new ClubServiceError('Creators Club access is required.')
  return { actor, roles }
}

export async function requireClubManageJobs() {
  const context = await requireClubActor()
  if (!canManageClubJobs(context.roles)) throw new ClubServiceError('Team Lead or Chairperson access is required.')
  return context
}

export async function requireClubReview() {
  const context = await requireClubActor()
  if (!canReviewClubDeliverables(context.roles)) throw new ClubServiceError('A Team Lead or Chairperson must review deliveries.')
  return context
}

export async function getClubWorkspace(status?: string, page = 1) {
  const { actor, roles } = await requireClubActor()
  const creator = await creatorsClubRepository.creatorWithRolesByUser(actor.id)
  const allowedStatuses = ['PENDING_APPROVAL', 'OPEN', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID', 'CANCELLED'] as const
  const selectedStatus = status && allowedStatuses.includes(status as (typeof allowedStatuses)[number])
    ? status as (typeof allowedStatuses)[number]
    : undefined
  const viewAll = canViewAllClubJobs(roles)
  const [jobs, creators, rolesList, notifications] = await Promise.all([
    creatorsClubRepository.jobs(selectedStatus, viewAll ? undefined : creator?.id, page),
    canManageClubJobs(roles) ? creatorsClubRepository.creators() : Promise.resolve([]),
    canManageClubJobs(roles) ? creatorsClubRepository.roles() : Promise.resolve(creator?.roleLinks.map((link) => link.role) ?? []),
    creatorsClubRepository.notifications(actor.id),
  ])
  const ownJobs = creator ? jobs.filter((job) =>
    job.assignments.some((assignment) => assignment.creatorId === creator.id),
  ) : []
  return { jobs, ownJobs, creators, roles: rolesList, actorRoles: roles, creator, viewAll, notifications, page, hasNextJobsPage: jobs.length === 20 }
}

export async function getCommitteeClubDashboardJobs() {
  await requireRole('COMMITTEE')
  return creatorsClubRepository.committeeDashboardJobs()
}

export async function getClubJobForActor(jobId: string) {
  const { actor, roles } = await requireClubActor()
  if (canViewAllClubJobs(roles)) return creatorsClubRepository.job(jobId)
  const creator = await creatorsClubRepository.creatorByUser(actor.id)
  if (!creator) return null
  return creatorsClubRepository.job(jobId, creator.id)
}

export async function createClubJob(input: {
  title: string; type: string; requester: string; venue: string; startsAt: string; deadline: string; budget: number; isClientRequest: boolean
}) {
  const { actor } = await requireClubManageJobs()
  const job = await creatorsClubRepository.transaction(async (tx) => {
    const job = await creatorsClubRepository.createJob(tx, {
      title: input.title, type: input.type, requester: input.requester, venue: input.venue,
      startsAt: new Date(input.startsAt), deadline: new Date(input.deadline),
      budget: input.budget, isClientRequest: input.isClientRequest,
      status: input.isClientRequest ? 'PENDING_APPROVAL' : 'OPEN', createdById: actor.id,
    })
    if (!input.isClientRequest) await notifyActiveClubCreators(tx, job)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_job_created', entity: 'ClubJob', entityId: job.id,
      after: { title: job.title, status: job.status, budget: job.budget },
    })
    return job
  })
  if (!input.isClientRequest) await sendClubNewJobSms(job).catch((error) => console.error('Club new-job SMS failed.', error))
  return job
}

export async function submitClubClientRequest(input: {
  title: string; type: string; requester: string; venue: string; startsAt: string; deadline: string; budget: number
}) {
  const actor = await requireRole('MEMBER').catch(() => null)
  if (!actor) throw new ClubServiceError('Sign in with an active, consented account to submit a request.')
  const job = await creatorsClubRepository.transaction(async (tx) => {
    const job = await creatorsClubRepository.createJob(tx, {
      ...input, startsAt: new Date(input.startsAt), deadline: new Date(input.deadline),
      isClientRequest: true, status: 'PENDING_APPROVAL', createdById: actor.id,
    })
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_client_job_requested', entity: 'ClubJob', entityId: job.id,
      after: { title: job.title, status: job.status },
    })
    return job
  })
  return job
}

export async function approveClubClientRequest(jobId: string) {
  const { actor } = await requireClubManageJobs()
  return creatorsClubRepository.transaction(async (tx) => {
    const before = await tx.clubJob.findUnique({ where: { id: jobId } })
    if (!before || before.status !== 'PENDING_APPROVAL') throw new ClubServiceError('This request is no longer awaiting approval.')
    const job = await tx.clubJob.update({ where: { id: jobId }, data: { status: 'OPEN' } })
    await notifyActiveClubCreators(tx, job)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_client_job_approved', entity: 'ClubJob', entityId: job.id,
      before: { status: before.status }, after: { status: job.status },
    })
    return job
  })
}

export async function updateClubJob(jobId: string, input: {
  title: string; type: string; requester: string; venue: string; startsAt: string; deadline: string; budget: number; isClientRequest: boolean
}) {
  const { actor } = await requireClubManageJobs()
  return creatorsClubRepository.transaction(async (tx) => {
    const before = await tx.clubJob.findUnique({ where: { id: jobId } })
    if (!before) throw new ClubServiceError('Job not found.')
    const job = await creatorsClubRepository.updateJob(tx, jobId, {
      title: input.title, type: input.type, requester: input.requester, venue: input.venue,
      startsAt: new Date(input.startsAt), deadline: new Date(input.deadline),
      budget: input.budget, isClientRequest: input.isClientRequest,
    })
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_job_updated', entity: 'ClubJob', entityId: job.id,
      before: { title: before.title, status: before.status, budget: before.budget },
      after: { title: job.title, status: job.status, budget: job.budget },
    })
    return job
  })
}

export async function duplicateClubJob(jobId: string, startsAt: string, deadline: string) {
  const { actor } = await requireClubManageJobs()
  const original = await creatorsClubRepository.job(jobId)
  if (!original) throw new ClubServiceError('Job not found.')
  return creatorsClubRepository.transaction(async (tx) => {
    const job = await creatorsClubRepository.createJob(tx, {
      title: original.title, type: original.type, requester: original.requester, venue: original.venue,
      startsAt: new Date(startsAt), deadline: new Date(deadline), budget: original.budget,
      isClientRequest: false, status: 'OPEN', createdById: actor.id, sourceJobId: original.id,
    })
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_job_duplicated', entity: 'ClubJob', entityId: job.id,
      before: { sourceJobId: original.id }, after: { title: job.title, status: job.status },
    })
    return job
  })
}

export async function assignClubCreator(input: {
  jobId: string; creatorId: string; roleId: string; backupCreatorId?: string; agreedAmount: number
}) {
  const { actor } = await requireClubManageJobs()
  const job = await creatorsClubRepository.job(input.jobId)
  if (!job) throw new ClubServiceError('Job not found.')
  const startsAt = job.startsAt
  const deadline = job.deadline
  const conflicts = await creatorsClubRepository.conflict(input.creatorId, startsAt, deadline)
  if (conflicts.length) throw new ClubServiceError('Creator is already assigned to an overlapping job.')
  if (input.backupCreatorId === input.creatorId) throw new ClubServiceError('Backup creator must be different from the primary creator.')
  const [primary, backup, roleLink] = await Promise.all([
    creatorsClubRepository.creatorById(input.creatorId),
    input.backupCreatorId ? creatorsClubRepository.creatorById(input.backupCreatorId) : Promise.resolve(null),
    creatorsClubRepository.creatorHasRole(input.creatorId, input.roleId),
  ])
  if (!primary || primary.status !== 'ACTIVE') throw new ClubServiceError('Select an active creator.')
  if (input.backupCreatorId && (!backup || backup.status !== 'ACTIVE')) throw new ClubServiceError('Select an active backup creator.')
  if (!roleLink) throw new ClubServiceError('The selected creator does not have this role.')
  const assignment = await creatorsClubRepository.transaction(async (tx) => {
    const assignment = await creatorsClubRepository.createAssignment(tx, {
      jobId: input.jobId, creatorId: input.creatorId, roleId: input.roleId,
      backupCreatorId: input.backupCreatorId || null, agreedAmount: input.agreedAmount,
      status: 'ASSIGNED',
    })
    const creatorUser = await tx.clubCreator.findUnique({ where: { id: input.creatorId }, select: { userId: true } })
    if (creatorUser) await creatorsClubRepository.notifyUser(tx, { userId: creatorUser.userId, title: 'Creator job assigned', message: `${job.referenceCode}: ${job.title} was assigned to you. Review and accept the terms in your workspace.` })
    if (input.backupCreatorId && backup) await tx.clubNotification.create({ data: { userId: backup.userId, title: 'Backup creator assigned', message: `You are backup for ${job.referenceCode}: ${job.title}.` } })
    await syncClubJobStatus(tx, input.jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_creator_assigned', entity: 'ClubJobAssignment', entityId: assignment.id,
      after: { jobId: input.jobId, creatorId: input.creatorId, agreedAmount: input.agreedAmount },
    })
    return assignment
  })
  if (primary.smsOptIn) await sendClubAssignmentSms({ phone: primary.phone, referenceCode: job.referenceCode, title: job.title, deadline: job.deadline }).catch((error) => console.error('Club assignment SMS failed.', error))
  return assignment
}

export async function decideClubAssignment(assignmentId: string, decision: 'ACCEPTED' | 'DECLINED') {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR') && !roles.some((role) => ['GLOBAL_ADMIN', 'CHAIRPERSON'].includes(role))) {
    throw new ClubServiceError('Creator access is required.')
  }
  const creator = await creatorsClubRepository.creatorByUser(actor.id)
  if (!creator) throw new ClubServiceError('Creator profile not found.')
  const assignment = await creatorsClubRepository.assignmentForCreator(assignmentId, creator.id)
  if (!assignment) throw new ClubServiceError('This assignment is not available to you.')
  if (assignment.status !== 'ASSIGNED') throw new ClubServiceError('This assignment can no longer be changed.')
  return creatorsClubRepository.transaction(async (tx) => {
    const updated = await creatorsClubRepository.updateAssignment(tx, assignmentId, {
      status: decision as ClubAssignmentStatus,
      termsAcceptedAt: decision === 'ACCEPTED' ? new Date() : null,
    })
    if (decision === 'DECLINED' && assignment.backupCreatorId) {
      const backup = await tx.clubCreator.findUnique({ where: { id: assignment.backupCreatorId }, select: { userId: true, status: true } })
      if (backup?.status === 'ACTIVE') {
        await creatorsClubRepository.notifyUser(tx, {
          userId: backup.userId,
          title: 'Backup assignment available',
          message: `The primary creator declined “${assignment.job.title}”. Review the job in your Creators Club assignments.`,
        })
      }
    }
    await syncClubJobStatus(tx, assignment.jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_assignment_decided', entity: 'ClubJobAssignment', entityId: assignmentId,
      before: { status: assignment.status }, after: { status: decision },
    })
    return updated
  })
}

export async function acceptOpenClubJob(jobId: string, roleId: string) {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) throw new ClubServiceError('Creator access is required.')
  const creator = await creatorsClubRepository.creatorWithRolesByUser(actor.id)
  if (!creator || creator.status !== 'ACTIVE') throw new ClubServiceError('An active creator profile is required.')
  if (!creator.roleLinks.some((link) => link.roleId === roleId)) throw new ClubServiceError('You are not registered for this creator role.')
  const job = await creatorsClubRepository.job(jobId)
  if (!job || job.status !== 'OPEN') throw new ClubServiceError('This job is no longer open.')
  const conflicts = await creatorsClubRepository.conflict(creator.id, job.startsAt, job.deadline)
  if (conflicts.length) throw new ClubServiceError('You already have an overlapping assignment.')
  const role = await creatorsClubRepository.role(roleId)
  if (!role) throw new ClubServiceError('Creator role not found.')
  return creatorsClubRepository.transaction(async (tx) => {
    const assignment = await tx.clubJobAssignment.create({ data: {
      jobId, creatorId: creator.id, roleId, agreedAmount: role.defaultRate,
      status: 'ACCEPTED', termsAcceptedAt: new Date(),
    } })
    await syncClubJobStatus(tx, jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_open_job_accepted', entity: 'ClubJobAssignment', entityId: assignment.id,
      after: { jobId, roleId, agreedAmount: role.defaultRate },
    })
    return assignment
  })
}

export async function checkInClubAssignment(assignmentId: string) {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) throw new ClubServiceError('Creator access is required.')
  const creator = await creatorsClubRepository.creatorByUser(actor.id)
  if (!creator) throw new ClubServiceError('Creator profile not found.')
  const assignment = await creatorsClubRepository.assignmentForCreator(assignmentId, creator.id)
  if (!assignment) throw new ClubServiceError('This assignment is not available to you.')
  if (!['ACCEPTED', 'ASSIGNED'].includes(assignment.status)) throw new ClubServiceError('Accept the assignment before check-in.')
  return creatorsClubRepository.transaction(async (tx) => {
    await creatorsClubRepository.updateAssignment(tx, assignmentId, { checkedInAt: new Date(), status: 'IN_PROGRESS' })
    await syncClubJobStatus(tx, assignment.jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_creator_checked_in', entity: 'ClubJobAssignment', entityId: assignmentId,
      after: { checkedInAt: new Date().toISOString() },
    })
  })
}

export async function submitClubDeliverable(input: { assignmentId: string; link: string; notes?: string }) {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) throw new ClubServiceError('Creator access is required.')
  const creator = await creatorsClubRepository.creatorByUser(actor.id)
  if (!creator) throw new ClubServiceError('Creator profile not found.')
  const assignment = await creatorsClubRepository.assignmentForCreator(input.assignmentId, creator.id)
  if (!assignment) throw new ClubServiceError('This assignment is not available to you.')
  if (!['IN_PROGRESS', 'SUBMITTED'].includes(assignment.status)) throw new ClubServiceError('The assignment is not ready for delivery.')
  return creatorsClubRepository.transaction(async (tx) => {
    await creatorsClubRepository.createDeliverable(tx, {
      assignmentId: input.assignmentId, link: input.link, notes: input.notes || null,
    })
    await creatorsClubRepository.updateAssignment(tx, input.assignmentId, { submittedAt: new Date(), status: 'SUBMITTED' })
    await syncClubJobStatus(tx, assignment.jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_deliverable_submitted', entity: 'ClubJobAssignment', entityId: input.assignmentId,
      after: { link: input.link },
    })
  })
}

export async function startClubReview(assignmentId: string) {
  const { actor } = await requireClubReview()
  const assignment = await creatorsClubRepository.assignment(assignmentId)
  if (!assignment || assignment.status !== 'SUBMITTED') throw new ClubServiceError('This assignment is not awaiting review.')
  return creatorsClubRepository.transaction(async (tx) => {
    await creatorsClubRepository.updateAssignment(tx, assignmentId, { status: 'UNDER_REVIEW' })
    await syncClubJobStatus(tx, assignment.jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_review_started', entity: 'ClubJobAssignment', entityId: assignmentId,
      before: { status: assignment.status }, after: { status: 'UNDER_REVIEW' },
    })
  })
}

export async function reviewClubDeliverable(input: {
  deliverableId: string; decision: 'APPROVED' | 'REVISION_REQUESTED'; qualityScore?: number; timelinessScore?: number; professionalismScore?: number; comment: string
}) {
  const { actor } = await requireClubReview()
  const deliverable = await creatorsClubRepository.transaction(async (tx) => tx.clubDeliverable.findUnique({
    where: { id: input.deliverableId }, include: { assignment: true },
  }))
  if (!deliverable) throw new ClubServiceError('Deliverable not found.')
  if (deliverable.assignment.status !== 'UNDER_REVIEW') throw new ClubServiceError('Start the review before recording its outcome.')
  return creatorsClubRepository.transaction(async (tx) => {
    await creatorsClubRepository.updateDeliverable(tx, input.deliverableId, {
      reviewStatus: input.decision === 'APPROVED' ? 'APPROVED' : 'REVISION_REQUESTED',
      reviewerId: actor.id, qualityScore: input.qualityScore ?? null,
      timelinessScore: input.timelinessScore ?? null, professionalismScore: input.professionalismScore ?? null,
      reviewComment: input.comment, reviewedAt: new Date(),
    })
    await creatorsClubRepository.updateAssignment(tx, deliverable.assignmentId, {
      status: input.decision === 'APPROVED' ? 'APPROVED' : 'IN_PROGRESS',
    })
      const creator = await tx.clubCreator.findUnique({ where: { id: deliverable.assignment.creatorId }, select: { userId: true } })
      if (creator) await tx.clubNotification.create({ data: { userId: creator.userId, title: input.decision === 'APPROVED' ? 'Delivery approved' : 'Revisions requested', message: `${deliverable.assignment.jobId}: ${input.comment || (input.decision === 'APPROVED' ? 'Your delivery was approved.' : 'Please review the requested revisions.')} ` } })
    await syncClubJobStatus(tx, deliverable.assignment.jobId)
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_deliverable_reviewed', entity: 'ClubDeliverable', entityId: input.deliverableId,
      after: { decision: input.decision, qualityScore: input.qualityScore, timelinessScore: input.timelinessScore, professionalismScore: input.professionalismScore },
    })
  })
}

export async function recordManualClubPayment(input: {
  assignmentId: string; amount: number; method: 'CASH' | 'MPESA' | 'BANK' | 'OTHER'; mpesaReceipt?: string; phone?: string; reference?: string; paid: boolean
}) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  const assignment = await creatorsClubRepository.assignment(input.assignmentId)
  if (!assignment) throw new ClubServiceError('Assignment not found.')
  if (assignment.status !== 'APPROVED') throw new ClubServiceError('Payment can only be recorded after approval.')
  if (input.amount !== assignment.agreedAmount) throw new ClubServiceError('Payment amount must match the agreed assignment amount.')
  if (input.method === 'MPESA' && input.mpesaReceipt) {
    const existing = await creatorsClubRepository.transaction(async (tx) => tx.clubPayment.findUnique({ where: { mpesaReceipt: input.mpesaReceipt } }))
    if (existing) throw new ClubServiceError('This M-Pesa receipt has already been recorded.')
  }
  return creatorsClubRepository.transaction(async (tx) => {
    const payment = await creatorsClubRepository.createPayment(tx, {
      assignmentId: input.assignmentId, creatorId: assignment.creatorId, amount: input.amount,
      method: input.method, mpesaReceipt: input.method === 'MPESA' && input.mpesaReceipt ? input.mpesaReceipt : null,
      phone: input.phone || null, status: input.paid ? 'PAID' : 'PENDING',
      reference: input.reference || null, initiatedById: actor.id, approvedById: actor.id,
      approvedAt: new Date(), paidAt: input.paid ? new Date() : null,
    })
    if (input.paid) {
      await creatorsClubRepository.updateAssignment(tx, input.assignmentId, { status: 'PAID' })
      await syncClubJobStatus(tx, assignment.jobId)
    }
      await tx.clubNotification.create({ data: { userId: (await tx.clubCreator.findUniqueOrThrow({ where: { id: assignment.creatorId }, select: { userId: true } })).userId, title: input.paid ? 'Payment recorded' : 'Payment pending', message: `KES ${input.amount} for your assignment has been ${input.paid ? 'recorded as paid' : 'approved and is awaiting payment'}.` } })
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_manual_payment_recorded', entity: 'ClubPayment', entityId: payment.id,
      after: { assignmentId: input.assignmentId, amount: input.amount, status: payment.status, method: input.method },
    })
    return payment
  })
}

export async function suggestClubCreators(jobId: string, roleId: string) {
  await requireClubManageJobs()
  const job = await creatorsClubRepository.job(jobId)
  if (!job) throw new ClubServiceError('Job not found.')
  const creators = await creatorsClubRepository.creators()
  const since = new Date()
  since.setDate(since.getDate() - 90)
  const suggestions = []
  for (const creator of creators) {
    if (!creator.roleLinks.some((link) => link.roleId === roleId)) continue
    const conflicts = await creatorsClubRepository.conflict(creator.id, job.startsAt, job.deadline)
    if (conflicts.length) continue
    const recentJobs = await creatorsClubRepository.recentJobCount(creator.id, since)
    suggestions.push({
      creator,
      score: creator.ratingAvg * 20 - recentJobs * 5,
      recentJobs,
      reason: `Skill match; ${recentJobs} recent assignments; rating ${creator.ratingAvg.toFixed(1)}`,
    })
  }
  return suggestions.sort((a, b) => b.score - a.score || a.recentJobs - b.recentJobs || a.creator.user.name.localeCompare(b.creator.user.name))
}

export async function getClubCreatorManagementData() {
  await requireClubManageJobs()
  const [creators, candidates, roles] = await Promise.all([
    creatorsClubRepository.allCreators(),
    creatorsClubRepository.creatorCandidates(),
    creatorsClubRepository.roles(),
  ])
  return { creators, candidates, roles }
}

export async function createClubCreator(input: { userId: string; phone: string; equipmentOwned?: string; roleIds: string[] }) {
  const { actor } = await requireClubManageJobs()
  const phone = normalizeKenyanPhone(input.phone)
  if (!phone) throw new ClubServiceError('Enter a valid Kenyan mobile number.')
  const equipmentOwned = [...new Set((input.equipmentOwned ?? '').split(',').map((item) => item.trim()).filter(Boolean))]
  return creatorsClubRepository.transaction(async (tx) => {
    const [candidate, roleCount] = await Promise.all([
      creatorsClubRepository.creatorCandidateForProfile(tx, input.userId),
      tx.clubJobRole.count({ where: { id: { in: input.roleIds } } }),
    ])
    if (!candidate || !hasActiveCurrentSeasonMembership(candidate.member)) {
      throw new ClubServiceError('Choose a user account linked to an active member in the current season who is not already a creator.')
    }
    if (roleCount !== new Set(input.roleIds).size) throw new ClubServiceError('Choose valid, non-duplicate creator roles.')
    const creator = await tx.clubCreator.create({ data: {
      userId: input.userId, phone, equipmentOwned,
      roleLinks: { create: [...new Set(input.roleIds)].map((roleId) => ({ roleId })) },
    }, include: { user: { select: { name: true } } } })
    await creatorsClubRepository.audit(tx, {
      actorId: actor.id, action: 'club_creator_profile_created', entity: 'ClubCreator', entityId: creator.id,
      after: { userId: creator.userId, roleIds: input.roleIds, status: creator.status },
    })
    return creator
  })
}
