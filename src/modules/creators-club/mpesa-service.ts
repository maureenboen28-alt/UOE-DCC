import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { requireClubActor, ClubServiceError } from './service'
import { canManageClubPayments } from './rules'
import { registerClubC2BUrls } from './mpesa-provider'
import { parseClubC2BCallback, parseClubPayoutSms } from './mpesa-rules'
import { initiateClubB2CPayout, ClubDarajaError } from './mpesa-provider'
import { normalizeKenyanPhone } from '@/lib/validation/phone'
import { sendClubPaymentReceipt } from './sms-service'

const TWO_PERSON_APPROVAL_KES = Number(process.env.CLUB_PAYOUT_DUAL_APPROVAL_KES || 20_000)

async function refreshClubPayoutBatch(tx: Prisma.TransactionClient, batchId: string) {
  const [pending, completed, failed] = await Promise.all([
    tx.clubPayoutTask.count({ where: { batchId, status: { in: ['QUEUED', 'PROCESSING'] } } }),
    tx.clubPayoutTask.count({ where: { batchId, status: 'COMPLETED' } }),
    tx.clubPayoutTask.count({ where: { batchId, status: 'FAILED' } }),
  ])
  const status = pending ? 'PROCESSING' : failed ? (completed ? 'PARTIAL_FAILED' : 'PARTIAL_FAILED') : 'COMPLETED'
  await tx.clubPayoutBatch.update({ where: { id: batchId }, data: { status } })
}

export async function createClubPayoutBatch(paymentIds: string[]) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  const ids = [...new Set(paymentIds)].slice(0, 100)
  if (!ids.length) throw new ClubServiceError('Select at least one approved payment.')
  return prisma.$transaction(async (tx) => {
    const payments = await tx.clubPayment.findMany({ where: { id: { in: ids }, status: 'PENDING', approvedById: { not: null }, method: 'MPESA' }, include: { creator: true } })
    if (payments.length !== ids.length) throw new ClubServiceError('Every selected payment must be approved and set to M-Pesa.')
    const total = payments.reduce((sum, payment) => sum + payment.amount, 0)
    if (!Number.isSafeInteger(total) || total > 2_147_483_647) throw new ClubServiceError('Payout batch total exceeds the supported KES limit.')
    const batch = await tx.clubPayoutBatch.create({ data: {
      totalAmount: total, initiatedById: actor.id,
      status: total >= TWO_PERSON_APPROVAL_KES ? 'PENDING_APPROVAL' : 'QUEUED',
      payments: { connect: ids.map((id) => ({ id })) },
      tasks: { create: ids.map((paymentId) => ({ paymentId })) },
    } })
    for (const payment of payments) await tx.clubPayment.update({ where: { id: payment.id }, data: { payoutBatchId: batch.id } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_payout_batch_created', entity: 'ClubPayoutBatch', entityId: batch.id, after: { totalAmount: total, count: ids.length, status: batch.status } } })
    return batch
  })
}

export async function approveClubPayoutBatch(batchId: string) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  return prisma.$transaction(async (tx) => {
    const batch = await tx.clubPayoutBatch.findUnique({ where: { id: batchId }, include: { tasks: true } })
    if (!batch || batch.status !== 'PENDING_APPROVAL') throw new ClubServiceError('Batch is not awaiting approval.')
    if (batch.initiatedById === actor.id) throw new ClubServiceError('A different finance officer must approve this batch.')
    const updated = await tx.clubPayoutBatch.update({ where: { id: batchId }, data: { status: 'QUEUED', approvedById: actor.id, approvedAt: new Date() } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_payout_batch_approved', entity: 'ClubPayoutBatch', entityId: batchId, before: { status: batch.status }, after: { status: updated.status } } })
    return updated
  })
}

export async function processClubPayoutQueue(limit = 10) {
  const tasks = await prisma.clubPayoutTask.findMany({ where: { status: 'QUEUED', nextAttemptAt: { lte: new Date() }, batch: { status: { in: ['QUEUED', 'PROCESSING'] } } }, orderBy: { createdAt: 'asc' }, take: Math.min(limit, 20), include: { payment: { include: { creator: true } }, batch: true } })
  let processed = 0
  for (const task of tasks) {
    const claimed = await prisma.clubPayoutTask.updateMany({ where: { id: task.id, status: 'QUEUED' }, data: { status: 'PROCESSING', lockedAt: new Date(), attempts: { increment: 1 } } })
    if (!claimed.count) continue
    await prisma.clubPayoutBatch.update({ where: { id: task.batchId }, data: { status: 'PROCESSING' } })
    const number = task.attempts + 1
    const attempt = await prisma.clubPayoutAttempt.create({ data: { taskId: task.id, attemptNumber: number } })
    try {
      const phone = normalizeKenyanPhone(task.payment.phone || task.payment.creator.phone)
      if (!phone) throw new ClubDarajaError('Creator has no valid M-Pesa phone number.')
      const result = await initiateClubB2CPayout({ amount: task.payment.amount, phone, reference: task.payment.reference || task.payment.id })
      await prisma.$transaction([
        prisma.clubPayoutAttempt.update({ where: { id: attempt.id }, data: { conversationId: result.conversationId, originatorConversationId: result.originatorConversationId } }),
        prisma.clubPayment.update({ where: { id: task.paymentId }, data: { conversationId: result.conversationId, originatorConversationId: result.originatorConversationId, attemptCount: number, status: 'PROCESSING' } }),
      ])
      processed++
    } catch (error) {
      const uncertain = error instanceof ClubDarajaError && error.outcomeUncertain
      const status = uncertain ? 'DISPUTED' : 'FAILED'
      await prisma.$transaction([
        prisma.clubPayoutAttempt.update({ where: { id: attempt.id }, data: { status, resultDescription: error instanceof Error ? error.message : 'Payout request failed.' } }),
        prisma.clubPayoutTask.update({ where: { id: task.id }, data: { status: uncertain || number >= task.maxAttempts ? 'FAILED' : 'QUEUED', nextAttemptAt: new Date(Date.now() + number * 60_000), lastError: error instanceof Error ? error.message : 'Payout request failed.' } }),
        prisma.clubPayment.update({ where: { id: task.paymentId }, data: { status, failedAt: new Date(), attemptCount: number } }),
      ])
      await prisma.$transaction((tx) => refreshClubPayoutBatch(tx, task.batchId))
    }
  }
  return { processed }
}

export async function recordClubB2CResult(token: string, payload: unknown) {
  const { isClubDarajaCallbackTokenValid } = await import('./mpesa-provider')
  if (!isClubDarajaCallbackTokenValid(token)) throw new ClubServiceError('Invalid callback token.')
  const root = payload as { Result?: Record<string, unknown> }
  const result = root?.Result
  if (!result || typeof result.ConversationID !== 'string' || !Number.isInteger(Number(result.ResultCode))) throw new ClubServiceError('Invalid B2C result callback.')
  const payment = await prisma.clubPayment.findFirst({ where: { OR: [{ conversationId: result.ConversationID }, ...(typeof result.OriginatorConversationID === 'string' ? [{ originatorConversationId: result.OriginatorConversationID }] : [])] }, include: { payoutTask: true } })
  if (!payment || !payment.payoutTask) return { ignored: true }
  if (payment.status === 'PAID') return { ignored: false, successful: true, duplicate: true }
  const creator = await prisma.clubCreator.findUnique({ where: { id: payment.creatorId }, select: { userId: true, phone: true, smsOptIn: true } })
  if (!creator) return { ignored: true }
  const code = Number(result.ResultCode)
  const params = Array.isArray((result.ResultParameters as { ResultParameter?: unknown[] })?.ResultParameter) ? (result.ResultParameters as { ResultParameter: { Key?: string; Value?: unknown }[] }).ResultParameter : []
  const item = (key: string) => params.find((entry) => entry.Key === key)?.Value
  const amount = Number(item('TransactionAmount'))
  const receipt = item('TransactionReceipt')
  const successful = code === 0 && amount === payment.amount && typeof receipt === 'string'
  const raw = payload as Prisma.InputJsonValue
  await prisma.$transaction(async (tx) => {
    await tx.clubPayoutAttempt.updateMany({ where: { taskId: payment.payoutTask!.id, conversationId: payment.conversationId }, data: { status: successful ? 'COMPLETED' : code === 0 ? 'DISPUTED' : 'FAILED', amount: Number.isSafeInteger(amount) ? amount : null, mpesaReceipt: typeof receipt === 'string' ? receipt : null, resultCode: code, resultDescription: String(result.ResultDesc || ''), rawCallback: raw } })
    await tx.clubPayment.update({ where: { id: payment.id }, data: { status: successful ? 'PAID' : code === 0 ? 'DISPUTED' : 'FAILED', mpesaReceipt: successful ? String(receipt) : null, paidAt: successful ? new Date() : null, failedAt: successful ? null : new Date(), resultCode: code, resultDescription: String(result.ResultDesc || ''), rawCallback: raw } })
    await tx.clubPayoutTask.update({ where: { id: payment.payoutTask!.id }, data: { status: successful ? 'COMPLETED' : 'FAILED', lockedAt: null } })
    await refreshClubPayoutBatch(tx, payment.payoutTask!.batchId)
    if (successful) {
      const assignment = await tx.clubJobAssignment.update({ where: { id: payment.assignmentId }, data: { status: 'PAID' }, select: { jobId: true } })
      const remaining = await tx.clubJobAssignment.count({ where: { jobId: assignment.jobId, status: { not: 'PAID' } } })
      if (remaining === 0) await tx.clubJob.update({ where: { id: assignment.jobId }, data: { status: 'PAID' } })
    }
    await tx.clubNotification.create({ data: { userId: creator.userId, title: successful ? 'M-Pesa payment received' : 'M-Pesa payment needs review', message: successful ? `KES ${payment.amount} was sent. Receipt: ${receipt}.` : `Your KES ${payment.amount} payout needs finance review.` } })
    await tx.clubAuditLog.create({ data: { actorId: payment.initiatedById, action: successful ? 'club_payout_completed' : 'club_payout_callback_failed', entity: 'ClubPayment', entityId: payment.id, after: { resultCode: code, amount: Number.isSafeInteger(amount) ? amount : null, receipt: typeof receipt === 'string' ? receipt : null } } })
  })
  if (successful && typeof receipt === 'string' && creator.smsOptIn) await sendClubPaymentReceipt({ phone: creator.phone, amount: payment.amount, receipt })
  return { ignored: false, successful }
}

export async function recordClubB2CTimeout(token: string, payload: unknown) {
  const { isClubDarajaCallbackTokenValid } = await import('./mpesa-provider')
  if (!isClubDarajaCallbackTokenValid(token)) throw new ClubServiceError('Invalid callback token.')
  const root = payload as { Result?: Record<string, unknown> }
  const result = root?.Result
  if (!result || (typeof result.ConversationID !== 'string' && typeof result.OriginatorConversationID !== 'string')) throw new ClubServiceError('Invalid B2C timeout callback.')
  const payment = await prisma.clubPayment.findFirst({ where: { OR: [
    ...(typeof result.ConversationID === 'string' ? [{ conversationId: result.ConversationID }] : []),
    ...(typeof result.OriginatorConversationID === 'string' ? [{ originatorConversationId: result.OriginatorConversationID }] : []),
  ] }, include: { payoutTask: true } })
  if (!payment || !payment.payoutTask) return { ignored: true }
  if (payment.status === 'DISPUTED' || payment.status === 'PAID') return { ignored: false, duplicate: true }
  const description = String(result.ResultDesc || 'Daraja payout timed out; reconcile before retrying.').slice(0, 500)
  const creator = await prisma.clubCreator.findUnique({ where: { id: payment.creatorId }, select: { userId: true } })
  if (!creator) return { ignored: true }
  await prisma.$transaction(async (tx) => {
    await tx.clubPayment.update({ where: { id: payment.id }, data: { status: 'DISPUTED', resultDescription: description, failedAt: new Date() } })
    await tx.clubPayoutTask.update({ where: { id: payment.payoutTask!.id }, data: { status: 'FAILED', lastError: description, lockedAt: null } })
    await refreshClubPayoutBatch(tx, payment.payoutTask!.batchId)
    await tx.clubPayoutAttempt.updateMany({ where: { taskId: payment.payoutTask!.id, status: 'PROCESSING' }, data: { status: 'DISPUTED', resultDescription: description, rawCallback: payload as Prisma.InputJsonValue } })
    await tx.clubNotification.create({ data: { userId: creator.userId, title: 'Payout needs reconciliation', message: `Your KES ${payment.amount} payout timed out. Finance is checking the provider result before retrying.` } })
    await tx.clubAuditLog.create({ data: { actorId: payment.initiatedById, action: 'club_payout_timed_out', entity: 'ClubPayment', entityId: payment.id, before: { status: payment.status }, after: { status: 'DISPUTED', resultDescription: description } } })
  })
  return { ignored: false, duplicate: false }
}

export async function registerClubC2BCallbackUrls() {
  const { roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  return registerClubC2BUrls()
}

export async function getClubPaymentsWorkspace(page = 1) {
  const { roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  const [payments, batches, unmatched, jobs, clientInvoices] = await Promise.all([
    prisma.clubPayment.findMany({ where: { status: { in: ['PENDING', 'PROCESSING', 'FAILED', 'DISPUTED'] } }, orderBy: { initiatedAt: 'desc' }, skip: (page - 1) * 50, take: 50, include: { creator: { include: { user: { select: { name: true } } } }, assignment: { include: { job: { select: { title: true } } } }, payoutTask: true } }),
    prisma.clubPayoutBatch.findMany({ orderBy: { createdAt: 'desc' }, take: 25, include: { payments: true, tasks: true } }),
    prisma.clubIncomingPayment.findMany({ where: { status: 'UNMATCHED' }, orderBy: { receivedAt: 'desc' }, take: 50 }),
    prisma.clubJob.findMany({ where: { status: { not: 'CANCELLED' } }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, referenceCode: true, title: true, budget: true } }),
    prisma.clubJobInvoice.findMany({ orderBy: { updatedAt: 'desc' }, take: 100, select: { id: true, amount: true, status: true, mpesaReceipt: true, job: { select: { title: true, referenceCode: true } } } }),
  ])
  return { payments, batches, unmatched, jobs, clientInvoices, page, hasNextPaymentsPage: payments.length === 50 }
}

export async function reconcileClubIncomingPayment(incomingId: string, jobId: string) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  return prisma.$transaction(async (tx) => {
    const payment = await tx.clubIncomingPayment.findUnique({ where: { id: incomingId } })
    const job = await tx.clubJob.findUnique({ where: { id: jobId } })
    if (!payment || payment.status !== 'UNMATCHED' || !job) throw new ClubServiceError('Select an unmatched receipt and valid job.')
    if (payment.accountReference !== job.referenceCode && payment.accountReference !== job.id.toUpperCase()) throw new ClubServiceError('Receipt reference does not match the selected job.')
    if (payment.amount !== job.budget) throw new ClubServiceError('Receipt amount does not match the job budget.')
    const updated = await tx.clubIncomingPayment.update({ where: { id: payment.id }, data: { status: 'MATCHED', matchedJobId: job.id } })
    await tx.clubNotification.create({ data: { userId: job.createdById, title: 'Incoming payment reconciled', message: `KES ${payment.amount} (${payment.mpesaReceipt}) was matched to ${job.referenceCode}.` } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_c2b_payment_reconciled', entity: 'ClubIncomingPayment', entityId: payment.id, before: { status: payment.status }, after: { status: updated.status, matchedJobId: job.id } } })
    return updated
  })
}

export async function retryConfirmedClubPayout(paymentId: string) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  return prisma.$transaction(async (tx) => {
    const payment = await tx.clubPayment.findUnique({ where: { id: paymentId }, include: { payoutTask: true } })
    if (!payment || payment.status !== 'FAILED' || !payment.payoutTask || payment.payoutTask.status !== 'FAILED') throw new ClubServiceError('Only a confirmed failed payout can be retried. Disputed payouts require reconciliation.')
    const updated = await tx.clubPayoutTask.update({ where: { id: payment.payoutTask.id }, data: { status: 'QUEUED', nextAttemptAt: new Date(), maxAttempts: { increment: 1 }, lastError: null } })
    await tx.clubPayment.update({ where: { id: payment.id }, data: { status: 'PENDING', failedAt: null, resultCode: null, resultDescription: null } })
    await tx.clubPayoutBatch.update({ where: { id: payment.payoutTask.batchId }, data: { status: 'QUEUED' } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_payout_manual_retry', entity: 'ClubPayment', entityId: payment.id, before: { taskStatus: payment.payoutTask.status, attempts: payment.payoutTask.attempts }, after: { taskStatus: updated.status, maxAttempts: updated.maxAttempts } } })
    return updated
  })
}

export async function recordClubPayoutSms(message: string) {
  const { actor, roles } = await requireClubActor()
  if (!canManageClubPayments(roles)) throw new ClubServiceError('Treasurer or Chairperson access is required.')
  if (message.length > 2_000) throw new ClubServiceError('SMS message is too long.')
  const parsed = parseClubPayoutSms(message)
  const phone = parsed && normalizeKenyanPhone(parsed.phone)
  if (!parsed || !phone) throw new ClubServiceError('Could not read receipt, amount, creator phone and date from this M-Pesa SMS.')
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.clubPayment.findUnique({ where: { mpesaReceipt: parsed.receipt }, select: { id: true } })
    if (duplicate) throw new ClubServiceError('This M-Pesa receipt has already been recorded.')
    const matches = await tx.clubPayment.findMany({ where: { amount: parsed.amount, status: { in: ['PENDING', 'FAILED'] }, OR: [{ phone }, { creator: { phone } }] }, take: 2, include: { assignment: { select: { jobId: true } }, payoutTask: true } })
    if (matches.length !== 1) throw new ClubServiceError(matches.length ? 'More than one payment matches this SMS. Reconcile it manually.' : 'No unpaid creator payment matches this amount and phone number.')
    const payment = matches[0]
    const updated = await tx.clubPayment.update({ where: { id: payment.id }, data: { status: 'PAID', method: 'MPESA', mpesaReceipt: parsed.receipt, phone, paidAt: parsed.date, failedAt: null, resultDescription: 'Confirmed from finance-entered M-Pesa SMS.', rawCallback: { source: 'sms-paste', parsedAt: new Date().toISOString(), text: message } } })
    if (payment.payoutTask) { await tx.clubPayoutTask.update({ where: { id: payment.payoutTask.id }, data: { status: 'COMPLETED', lockedAt: null, lastError: null } }); await refreshClubPayoutBatch(tx, payment.payoutTask.batchId) }
    await tx.clubJobAssignment.update({ where: { id: payment.assignmentId }, data: { status: 'PAID' } })
    const otherAssignments = await tx.clubJobAssignment.count({ where: { jobId: payment.assignment.jobId, status: { not: 'PAID' } } })
    if (!otherAssignments) await tx.clubJob.update({ where: { id: payment.assignment.jobId }, data: { status: 'PAID' } })
    await tx.clubNotification.create({ data: { userId: payment.creatorId ? (await tx.clubCreator.findUniqueOrThrow({ where: { id: payment.creatorId }, select: { userId: true } })).userId : actor.id, title: 'Payment verified', message: `Finance recorded KES ${parsed.amount} with M-Pesa receipt ${parsed.receipt}.` } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_payout_sms_recorded', entity: 'ClubPayment', entityId: payment.id, before: { status: payment.status }, after: { status: updated.status, receipt: parsed.receipt, amount: parsed.amount, phone } } })
    return updated
  })
}

export async function disputeCreatorPayment(paymentId: string, note: string) {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) throw new ClubServiceError('Creator access is required.')
  const creator = await prisma.clubCreator.findUnique({ where: { userId: actor.id }, select: { id: true } })
  if (!creator) throw new ClubServiceError('Creator profile not found.')
  const cleanNote = note.trim().slice(0, 500)
  if (cleanNote.length < 5) throw new ClubServiceError('Describe the payment problem in at least five characters.')
  return prisma.$transaction(async (tx) => {
    const payment = await tx.clubPayment.findFirst({ where: { id: paymentId, creatorId: creator.id, status: { in: ['PAID', 'PROCESSING', 'FAILED'] } } })
    if (!payment) throw new ClubServiceError('This payment cannot be disputed.')
    const updated = await tx.clubPayment.update({ where: { id: payment.id }, data: { status: 'DISPUTED', disputeNote: cleanNote } })
    const reviewers = await tx.user.findMany({ where: { isActive: true, clubRoleAssignments: { some: { role: { in: ['CHAIRPERSON', 'TREASURER'] } } } }, select: { id: true } })
    if (reviewers.length) await tx.clubNotification.createMany({ data: reviewers.map(({ id }) => ({ userId: id, title: 'Creator payment disputed', message: `A creator disputed payment ${payment.mpesaReceipt || payment.id}: ${cleanNote}` })) })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_creator_payment_disputed', entity: 'ClubPayment', entityId: payment.id, before: { status: payment.status }, after: { status: updated.status, note: cleanNote } } })
    return updated
  })
}

export async function recordClubC2BPayment(payload: unknown) {
  const input = parseClubC2BCallback(payload)
  if (!input) throw new ClubServiceError('Invalid C2B confirmation payload.')
  const reference = input.accountReference.toUpperCase()
  return prisma.$transaction(async (tx) => {
    const previous = await tx.clubIncomingPayment.findUnique({ where: { mpesaReceipt: input.receipt }, select: { id: true } })
    if (previous) return { duplicate: true as const, matched: false }
    const job = await tx.clubJob.findFirst({
      where: { OR: [{ referenceCode: reference }, { id: reference }] },
      select: { id: true, budget: true, title: true, referenceCode: true, createdById: true },
    })
    const matched = job !== null && job.budget === input.amount
    const incoming = await tx.clubIncomingPayment.create({ data: {
      mpesaReceipt: input.receipt,
      payer: input.payer ?? input.phone,
      amount: input.amount,
      accountReference: input.accountReference,
      matchedJobId: matched ? job.id : null,
      status: matched ? 'MATCHED' : 'UNMATCHED',
      rawCallback: payload as Prisma.InputJsonValue,
    } })
    if (matched && job) {
      await tx.clubNotification.create({ data: {
        userId: job.createdById,
        title: 'Client payment matched',
        message: `Payment KES ${input.amount} (${incoming.mpesaReceipt}) was matched to ${job.referenceCode}.`,
      } })
    }
    const auditActor = matched && job ? job.createdById : await findAuditActor(tx)
    if (auditActor) await tx.clubAuditLog.create({
      data: {
        actorId: auditActor,
        action: matched ? 'club_c2b_payment_matched' : 'club_c2b_payment_unmatched',
        entity: 'ClubIncomingPayment', entityId: incoming.id,
        after: { receipt: input.receipt, amount: input.amount, accountReference: input.accountReference, matchedJobId: incoming.matchedJobId },
      },
    })
    return { duplicate: false as const, matched, id: incoming.id }
  }).catch((error) => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return { duplicate: true as const, matched: false }
    throw error
  })
}

async function findAuditActor(tx: Prisma.TransactionClient) {
  const user = await tx.user.findFirst({
    where: { OR: [{ role: 'SUPER_ADMIN' }, { clubRoleAssignments: { some: { role: { in: ['CHAIRPERSON', 'TREASURER'] } } } }], isActive: true },
    select: { id: true }, orderBy: { createdAt: 'asc' },
  })
  return user?.id
}

