'use client'

import { useActionState } from 'react'
import { SubmitButton } from '@/components/submit-button'
import { startRegistrationPaymentAction } from '@/app/member/fees/actions'

export function RegistrationPaymentForm() {
  const [state, action] = useActionState(startRegistrationPaymentAction, {})
  return <form action={action} className="space-y-3">
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.success && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{state.message}</p>}
    <p className="text-sm text-slate-600">We will send an M-Pesa prompt to the phone number registered with the club. The fee is not marked paid until M-Pesa confirms it.</p>
    <SubmitButton>Pay registration fee with M-Pesa</SubmitButton>
  </form>
}
