import Link from 'next/link'
import { redirect } from 'next/navigation'
import { pageUser } from '@/lib/page-access'
import { getCurrentFee, getMemberSubscriptionStatus, resolveMemberFeeType } from '@/lib/fees'
import { formatKES } from '@/lib/money'
import { formatNairobiDate } from '@/lib/dates'
import { adminReadService } from '@/modules/admin/read-service'
import { getMemberOnlinePaymentStatus, getRegistrationPaymentAvailability } from '@/modules/finance/online-payment-service'
import { RegistrationPaymentForm } from '@/components/finance/registration-payment-form'

const statusStyle = {
  PAID: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  DUE: 'border-amber-200 bg-amber-50 text-amber-900',
  OVERDUE: 'border-rose-200 bg-rose-50 text-rose-900',
}

export default async function MemberFeesPage() {
  const user = await pageUser('MEMBER')
  if (!user.member) redirect(user.role === 'MEMBER' ? '/forbidden' : '/admin')

  const type = resolveMemberFeeType(user.member.status)
  if (!type) {
    return <section className="card space-y-4"><h1>Contact the committee</h1><p>Your membership status does not currently have a fee due. Please contact the committee if you need help.</p><Link className="btn-secondary" href="/member">Member home</Link></section>
  }

  const fee = await getCurrentFee(type)
  if (type === 'REGISTRATION') {
    const [payment, availability] = await Promise.all([
      getMemberOnlinePaymentStatus(user.member.id),
      Promise.resolve(getRegistrationPaymentAvailability()),
    ])
    return <section className="card space-y-5 border-l-4 border-rose-500">
      <div><p className="mb-2 text-sm font-semibold uppercase tracking-widest text-rose-700">Registration fee</p><h1>Complete your registration</h1></div>
      <p>This is a one-time fee for new members. Your member pages will be available once the payment provider confirms your payment.</p>
      {fee ? <p className="rounded-lg bg-rose-50 p-4 text-xl font-semibold text-rose-900">Amount due: {formatKES(fee.amount)}</p> : <p className="error">The registration fee has not been set yet. Please contact the committee.</p>}
      {payment.pending
        ? <p className="rounded-lg bg-amber-50 p-4 text-amber-950" role="status">An M-Pesa payment request is awaiting confirmation. Do not start another payment. If you completed the prompt and this status does not update, contact the committee with your M-Pesa receipt.</p>
        : availability.enabled && fee
          ? <RegistrationPaymentForm />
          : <p className="rounded-lg bg-amber-50 p-4 text-amber-950">Online M-Pesa payments are not configured yet. Contact the committee; no payment can be made from this page right now.</p>}
      {payment.history.length > 0 && <div><h2>Recent payment attempts</h2><ul className="space-y-2">
        {payment.history.filter((item) => item.type === 'REGISTRATION').map((item) => <li className="text-sm" key={item.id}>
          {formatNairobiDate(item.createdAt)} · {formatKES(item.amount)} · {item.status.toLowerCase()}
        </li>)}
      </ul></div>}
      <Link className="btn-secondary" href="/member">Member home</Link>
    </section>
  }

  const [status, latest] = await Promise.all([
    getMemberSubscriptionStatus(user.member.id),
    adminReadService.memberSubscriptionPayment(user.member.id),
  ])

  return <section className="card space-y-5 border-l-4 border-amber-500">
    <div><p className="mb-2 text-sm font-semibold uppercase tracking-widest text-amber-700">Subscription fee</p><h1>Your subscription</h1></div>
    <p>Billing period: <strong>{fee?.billingPeriod?.toLowerCase() ?? 'monthly'}</strong></p>
    {fee ? <p className="rounded-lg bg-amber-50 p-4 text-xl font-semibold text-amber-950">Current fee: {formatKES(fee.amount)}</p> : <p className="error">The subscription fee has not been set yet. Please contact the committee.</p>}
    <div className={`rounded-lg border p-4 ${statusStyle[status]}`}><p className="text-sm font-medium">Payment status</p><p className="text-xl font-bold">{status}</p></div>
    {latest?.periodStart && latest.periodEnd && <p className="text-sm text-slate-600">Latest paid period: {formatNairobiDate(latest.periodStart)} – {formatNairobiDate(latest.periodEnd)}</p>}
    <p className="text-sm text-slate-600">To pay or ask about your subscription, contact the committee. Online M-Pesa payments are not available yet.</p>
    <p className="text-sm text-slate-600">Online M-Pesa payments are currently available only for registration fees when configured.</p>
    <Link className="btn-secondary" href="/member">Member home</Link>
  </section>
}
