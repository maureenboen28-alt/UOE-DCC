import { z } from 'zod'

const dateTime = z.string().trim().min(10).max(32)
const wholeAmount = z.number().int().min(0).max(2_000_000_000)

export const clubJobCreateSchema = z.object({
  title: z.string().trim().min(3).max(120),
  type: z.string().trim().min(2).max(80),
  requester: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(180),
  startsAt: dateTime,
  deadline: dateTime,
  budget: wholeAmount,
  isClientRequest: z.boolean().default(false),
}).strict().refine((value) => new Date(value.deadline) >= new Date(value.startsAt), {
  path: ['deadline'],
  message: 'Deadline must not be before the job start time.',
})

export const clubJobUpdateSchema = z.object({
  jobId: z.string().min(1),
  title: z.string().trim().min(3).max(120),
  type: z.string().trim().min(2).max(80),
  requester: z.string().trim().min(2).max(120),
  venue: z.string().trim().min(2).max(180),
  startsAt: dateTime,
  deadline: dateTime,
  budget: wholeAmount,
  isClientRequest: z.boolean().default(false),
}).strict().refine((value) => new Date(value.deadline) >= new Date(value.startsAt), {
  path: ['deadline'],
  message: 'Deadline must not be before the job start time.',
})
export const clubJobDuplicateSchema = z.object({
  jobId: z.string().min(1),
  startsAt: dateTime,
  deadline: dateTime,
}).strict()

export const clubRequestApprovalSchema = z.object({ jobId: z.string().min(1) }).strict()

export const clubAssignmentSchema = z.object({
  jobId: z.string().min(1),
  creatorId: z.string().min(1),
  roleId: z.string().min(1),
  backupCreatorId: z.string().optional().or(z.literal('')),
  agreedAmount: wholeAmount,
}).strict()

export const clubAssignmentDecisionSchema = z.object({
  assignmentId: z.string().min(1),
  decision: z.enum(['ACCEPTED', 'DECLINED']),
}).strict()

export const clubOpenJobAcceptSchema = z.object({ jobId: z.string().min(1), roleId: z.string().min(1) }).strict()
export const clubCreatorSuggestionSchema = z.object({ jobId: z.string().min(1), roleId: z.string().min(1) }).strict()
export const clubCreatorCreateSchema = z.object({
  userId: z.string().min(1),
  phone: z.string().trim().min(9).max(16),
  equipmentOwned: z.string().trim().max(500).optional().or(z.literal('')),
  roleIds: z.array(z.string().min(1)).min(1).max(7),
}).strict()
export const clubPayoutBatchSchema = z.object({ assignmentIds: z.array(z.string().min(1)).min(1).max(100) }).strict()
export const clubPayoutBatchApprovalSchema = z.object({ batchId: z.string().min(1) }).strict()
export const clubPaymentDisputeSchema = z.object({ paymentId: z.string().min(1), note: z.string().trim().min(3).max(500) }).strict()
export const clubMpesaSmsSchema = z.object({ message: z.string().trim().min(10).max(2000) }).strict()

export const clubCheckInSchema = z.object({ assignmentId: z.string().min(1) }).strict()
export const clubReviewStartSchema = z.object({ assignmentId: z.string().min(1) }).strict()

export const clubDeliverableSchema = z.object({
  assignmentId: z.string().min(1),
  link: z.string().trim().url().max(500).refine((value) => value.startsWith('https://'), 'Use a secure HTTPS link.'),
  notes: z.string().trim().max(1500).optional().or(z.literal('')),
}).strict()

export const clubDeliverableReviewSchema = z.object({
  deliverableId: z.string().min(1),
  decision: z.enum(['APPROVED', 'REVISION_REQUESTED']),
  qualityScore: z.number().int().min(1).max(5).optional(),
  timelinessScore: z.number().int().min(1).max(5).optional(),
  professionalismScore: z.number().int().min(1).max(5).optional(),
  comment: z.string().trim().min(2).max(1000),
}).strict().refine((value) => value.decision !== 'APPROVED' || (
  value.qualityScore !== undefined && value.timelinessScore !== undefined && value.professionalismScore !== undefined
), { message: 'Approval requires all three delivery scores.' })

export const clubManualPaymentSchema = z.object({
  assignmentId: z.string().min(1),
  amount: wholeAmount,
  method: z.enum(['CASH', 'MPESA', 'BANK', 'OTHER']),
  mpesaReceipt: z.string().trim().max(80).optional().or(z.literal('')),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  reference: z.string().trim().max(120).optional().or(z.literal('')),
  paid: z.boolean().default(false),
}).strict()
