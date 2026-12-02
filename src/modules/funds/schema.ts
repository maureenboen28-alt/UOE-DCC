import { z } from 'zod'

const optionalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal(''))
const positiveKes = z.number().int().min(1).max(2_000_000_000)

export const allocationSchema = z.object({
  projectName: z.string().trim().min(2).max(120),
  purpose: z.string().trim().min(5).max(1000),
  restrictions: z.string().trim().max(1000).optional().or(z.literal('')),
  awardAmount: positiveKes,
  awardReference: z.string().trim().max(120).optional().or(z.literal('')),
  awardedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedReceivedAt: optionalDate,
  productionId: z.string().optional().or(z.literal('')),
  festivalId: z.string().optional().or(z.literal('')),
}).strict()

export const allocationReceiptSchema = z.object({
  allocationId: z.string().min(1),
  amount: positiveKes,
  receivedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reference: z.string().trim().min(2).max(120),
}).strict()

export const allocationCommitmentSchema = z.object({
  allocationId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  amount: positiveKes,
}).strict()

export const allocationExpenseSchema = z.object({
  allocationId: z.string().min(1),
  commitmentId: z.string().optional().or(z.literal('')),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(3).max(500),
  amount: positiveKes,
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  receiptReference: z.string().trim().max(120).optional().or(z.literal('')),
}).strict()

export const allocationStatusSchema = z.object({
  allocationId: z.string().min(1),
  status: z.enum(['OPEN', 'CLOSED']),
}).strict()

export const allocationCommitmentReleaseSchema = z.object({
  allocationId: z.string().min(1),
  commitmentId: z.string().min(1),
}).strict()
