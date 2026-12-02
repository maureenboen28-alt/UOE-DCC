'use client'

import { useActionState } from 'react'
import { SubmitButton } from '@/components/submit-button'
import { resolvePendingRegistrationPaymentAction } from '@/app/admin/payments/actions'

export function PendingPaymentReconciliationForm({ paymentId }: { paymentId: string }) {
  const [state, action] = useActionState(resolvePendingRegistrationPaymentAction, {})
  return <form action={action} className="mt-3 space-y-3 rounded-lg bg-amber-50 p-3">
    <input type="hidden" name="paymentId" value={paymentId} />
    <p className="text-sm text-amber-950">Only resolve this request after checking Safaricom’s transaction status. This form cannot mark a payment successful.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor={`payment-resolution-${paymentId}`}>Verified outcome</label>
        <select className="input" id={`payment-resolution-${paymentId}`} name="status" defaultValue="FAILED">
          <option value="FAILED">No successful charge / failed</option>
          <option value="CANCELLED">Cancelled</option>
        </select></div>
      <div><label className="label" htmlFor={`payment-review-${paymentId}`}>Provider review reference or notes</label>
        <input className="input" id={`payment-review-${paymentId}`} name="providerReview" minLength={5} maxLength={200} required /></div>
    </div>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.success && <p className="text-sm text-emerald-800" role="status">{state.message}</p>}
    <SubmitButton>Record verified outcome</SubmitButton>
  </form>
}
