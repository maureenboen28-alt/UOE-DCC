'use server'

import { revalidatePath } from 'next/cache'
import { AccessError, requireRole } from '@/lib/permissions'
import { OnlinePaymentError, startRegistrationPayment } from '@/modules/finance/online-payment-service'

export type RegistrationPaymentActionState = { error?: string; success?: boolean; message?: string }

export async function startRegistrationPaymentAction(
  _state: RegistrationPaymentActionState,
): Promise<RegistrationPaymentActionState> {
  try {
    const user = await requireRole('MEMBER')
    if (!user.member) return { error: 'A linked club member account is required.' }
    const result = await startRegistrationPayment(user.member.id, user.id)
    revalidatePath('/member/fees')
    return { success: true, message: result.message }
  } catch (error) {
    if (error instanceof AccessError || error instanceof OnlinePaymentError) return { error: error.message }
    return { error: 'Could not start the registration payment. Check the payment status before trying again.' }
  }
}
