import { z } from 'zod'

export const pendingPaymentResolutionSchema = z.object({
  paymentId: z.string().min(1),
  status: z.enum(['FAILED', 'CANCELLED']),
  providerReview: z.string().trim().min(5).max(200),
}).strict()

export type PendingPaymentResolution = z.infer<typeof pendingPaymentResolutionSchema>
