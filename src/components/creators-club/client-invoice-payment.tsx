'use client'

import { useEffect, useState } from 'react'

type InvoiceState = { status: 'OPEN' | 'PROCESSING' | 'PAID' | 'FAILED' | 'DISPUTED'; amount: number; receipt: string | null; paidAt: string | null; message: string | null }

export function ClientInvoicePayment({ token, initial }: { token: string; initial: InvoiceState }) {
  const [invoice, setInvoice] = useState(initial)
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (invoice.status !== 'PROCESSING') return
    let cancelled = false
    const poll = async () => {
      try {
        const response = await fetch(`/api/pay/creators-club/${token}`, { cache: 'no-store' })
        if (!response.ok) return
        const data = await response.json() as InvoiceState
        if (!cancelled) setInvoice(data)
      } catch { /* Keep showing the last known status while the network recovers. */ }
    }
    const timer = window.setInterval(poll, 5000)
    void poll()
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [invoice.status, token])

  async function pay(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/pay/creators-club/${token}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }),
      })
      const data = await response.json() as { status?: InvoiceState['status']; message?: string; error?: string }
      if (!response.ok) throw new Error(data.error || 'Could not start M-Pesa payment.')
      setInvoice((current) => ({ ...current, status: data.status ?? 'PROCESSING', message: data.message ?? 'Waiting for M-Pesa confirmation.' }))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not start M-Pesa payment.') }
    finally { setBusy(false) }
  }

  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
    {invoice.status === 'PAID' ? <div role="status"><p className="text-lg font-bold text-emerald-800">Payment confirmed</p><p className="mt-2 text-slate-700">This invoice has been paid{invoice.receipt ? ` · M-Pesa receipt ${invoice.receipt}` : ''}.</p>{invoice.paidAt && <p className="mt-1 text-sm text-slate-500">{new Date(invoice.paidAt).toLocaleString()}</p>}</div>
      : invoice.status === 'DISPUTED' ? <div role="alert"><p className="font-semibold text-amber-800">Payment needs review</p><p className="mt-1 text-sm text-slate-700">Please contact the club and do not send another payment.</p></div>
      : invoice.status === 'PROCESSING' ? <div role="status"><p className="font-semibold text-indigo-900">Waiting for M-Pesa confirmation</p><p className="mt-1 text-sm text-slate-600">{invoice.message || 'Check your phone and complete the M-Pesa prompt. This page will update when payment is confirmed.'}</p></div>
      : <form onSubmit={pay} className="space-y-4">
        <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">M-Pesa phone number</span><input className="min-h-11 w-full rounded-lg border border-slate-300 px-3" inputMode="tel" autoComplete="tel" placeholder="0712345678" value={phone} onChange={(event) => setPhone(event.target.value)} required maxLength={16}/></label>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        {invoice.status === 'FAILED' && <p className="text-sm text-amber-800">{invoice.message || 'The previous payment did not complete. You can try again.'}</p>}
        <button className="min-h-11 rounded-lg bg-[#18236d] px-5 font-semibold text-white disabled:cursor-wait disabled:opacity-60" disabled={busy}>{busy ? 'Contacting M-Pesa…' : 'Pay with M-Pesa'}</button>
        <p className="text-xs text-slate-500">The invoice is marked paid only after Safaricom confirms the amount and transaction.</p>
      </form>}
  </section>
}
