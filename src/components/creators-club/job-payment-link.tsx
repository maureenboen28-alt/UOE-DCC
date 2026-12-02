'use client'

import { useActionState, useState } from 'react'
import { SubmitButton } from '@/components/submit-button'
import { createClubJobInvoiceLinkAction } from '@/modules/creators-club/actions'
import type { ClubInvoiceLinkActionState } from '@/modules/creators-club/actions'

export function JobPaymentLink({ jobId, invoice }: {
  jobId: string
  invoice: { status: string; amount: number } | null
}) {
  const [state, action] = useActionState<ClubInvoiceLinkActionState, FormData>(createClubJobInvoiceLinkAction, {})
  const [copied, setCopied] = useState(false)
  const locked = invoice && ['PAID', 'PROCESSING', 'DISPUTED'].includes(invoice.status)

  async function copyLink() {
    if (!state.paymentUrl) return
    try {
      await navigator.clipboard.writeText(state.paymentUrl)
      setCopied(true)
    } catch { setCopied(false) }
  }

  return <section className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
    <h3 className="font-semibold text-indigo-950">Client payment link</h3>
    <p className="mt-1 text-sm text-slate-700">Invoice amount follows the job budget. The client can open the link and request an M-Pesa prompt.</p>
    {invoice && <p className="mt-2 text-sm">Current invoice: <strong>{invoice.status.replaceAll('_', ' ')}</strong> · KES {invoice.amount.toLocaleString()}</p>}
    {!locked && !state.paymentUrl && <form action={action} className="mt-3"><input type="hidden" name="jobId" value={jobId}/><SubmitButton>{invoice ? 'Create replacement link' : 'Create payment link'}</SubmitButton></form>}
    {state.paymentUrl && <div className="mt-3 space-y-2" role="status">
      <p className="text-sm font-medium text-emerald-800">Link created for KES {state.amount?.toLocaleString()}.</p>
      <div className="flex flex-wrap gap-2"><input className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm" aria-label="Payment link" readOnly value={state.paymentUrl}/><button className="btn-secondary" type="button" onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button></div>
      <a className="text-sm font-medium text-indigo-800 underline" href={state.paymentUrl} target="_blank" rel="noreferrer">Open payment page</a>
    </div>}
    {state.error && <p className="mt-2 text-sm text-red-700" role="alert">{state.error}</p>}
  </section>
}
