import { z } from 'zod'

const optionalUrl = z.union([
  z.literal(''),
  z.string().trim().url().max(500).refine((value) => value.startsWith('https://'), 'Use a secure HTTPS link.'),
]).optional().transform((value) => value || undefined)
const skills = z.string().trim().max(800).transform((value) =>
  [...new Set(value.split(',').map((skill) => skill.trim()).filter(Boolean))].slice(0, 20),
)

export const creatorProfileSchema = z.object({
  bio: z.string().trim().max(600).optional().or(z.literal('')),
  skills,
  availability: z.string().trim().max(300).optional().or(z.literal('')),
  portfolioUrl: optionalUrl,
}).strict()

export const followerAccountSchema = z.object({
  platform: z.enum(['INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'X', 'LINKEDIN', 'OTHER']),
  handle: z.string().trim().min(1).max(100),
  followerCount: z.number().int().min(0).max(2_000_000_000),
  evidenceUrl: optionalUrl,
}).strict()

export const followerReviewSchema = z.object({
  accountId: z.string().min(1),
  decision: z.enum(['VERIFIED', 'REJECTED']),
  note: z.string().trim().max(300).optional().or(z.literal('')),
}).strict()

export const opportunitySchema = z.object({
  title: z.string().trim().min(3).max(120),
  projectName: z.string().trim().min(2).max(120),
  brief: z.string().trim().min(10).max(3000),
  requiredSkills: skills,
  deliverables: z.string().trim().min(2).max(1500),
  selectionCriteria: z.string().trim().max(1500).optional().or(z.literal('')),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  feeMin: z.number().int().min(0).max(2_000_000_000).nullable(),
  feeMax: z.number().int().min(0).max(2_000_000_000).nullable(),
  productionId: z.string().optional().or(z.literal('')),
  festivalId: z.string().optional().or(z.literal('')),
  fundAllocationId: z.string().optional().or(z.literal('')),
}).strict().refine((value) => value.feeMin === null || value.feeMax === null || value.feeMin <= value.feeMax, {
  path: ['feeMax'],
  message: 'Maximum fee must be at least the minimum fee.',
})

export const applicationSchema = z.object({
  opportunityId: z.string().min(1),
  proposal: z.string().trim().min(10).max(2000),
}).strict()

export const applicationUpdateSchema = z.object({
  applicationId: z.string().min(1),
  proposal: z.string().trim().min(10).max(2000),
}).strict()

export const applicationWithdrawalSchema = z.object({
  applicationId: z.string().min(1),
}).strict()

export const applicationDecisionSchema = z.object({
  applicationId: z.string().min(1),
  decision: z.enum(['SHORTLISTED', 'SELECTED', 'DECLINED']),
  note: z.string().trim().max(500).optional().or(z.literal('')),
  agreedFee: z.number().int().min(0).max(2_000_000_000).optional(),
}).strict().refine((value) => value.decision !== 'SELECTED' || value.agreedFee !== undefined, {
  path: ['agreedFee'],
  message: 'Enter the agreed fee for a selected creator.',
})

export const assignmentResponseSchema = z.object({
  assignmentId: z.string().min(1),
  decision: z.enum(['ACCEPTED', 'DECLINED', 'IN_PROGRESS']),
}).strict()

export const deliverableSchema = z.object({
  assignmentId: z.string().min(1),
  deliverableUrl: z.string().trim().url().max(500).refine((value) => value.startsWith('https://'), 'Use a secure HTTPS link.'),
}).strict()

export const assignmentReviewSchema = z.object({
  assignmentId: z.string().min(1),
  decision: z.enum(['REVISION_REQUESTED', 'APPROVED']),
  note: z.string().trim().min(2).max(500),
}).strict()

export const assignmentPaymentSchema = z.object({
  assignmentId: z.string().min(1),
  paymentReference: z.string().trim().min(2).max(120),
}).strict()
