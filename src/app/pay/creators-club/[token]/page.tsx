import { notFound } from 'next/navigation'
import { formatKES } from '@/lib/money'
import { getPublicClubJobInvoice } from '@/modules/creators-club/job-invoice-service'
import { ClientInvoicePayment } from '@/components/creators-club/client-invoice-payment'

export const dynamic = 'force-dynamic'

export default async function PublicClubJobPaymentPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const invoice = await getPublicClubJobInvoice(token)
  if (!invoice || invoice.job.status === 'CANCELLED') notFound()
  return <div className="min-h-screen bg-slate-50 px-4 py-10 sm:py-16">
    <div className="mx-auto max-w-xl space-y-5">
      <header className="rounded-2xl bg-[#18236d] p-6 text-white sm:p-8">
        <p className="text-sm font-medium text-blue-100">Eagles Creators Club · Secure job invoice</p>
        <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{invoice.job.title}</h1>
        <p className="mt-2 text-sm text-blue-100">Job reference {invoice.job.referenceCode}{invoice.job.requester ? ` · Requested by ${invoice.job.requester}` : ''}</p>
        <p className="mt-5 text-sm text-blue-100">Amount due</p>
        <p className="text-3xl font-bold">{formatKES(invoice.amount)}</p>
      </header>
      <ClientInvoicePayment token={token} initial={{ status: invoice.status, amount: invoice.amount, receipt: invoice.mpesaReceipt, paidAt: invoice.paidAt?.toISOString() ?? null, message: invoice.resultDescription }}/>
      <p className="text-center text-xs text-slate-500">Your payment status is confirmed by Safaricom M-Pesa and linked to this job reference.</p>
    </div>
  </div>
}
