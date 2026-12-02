import { redirect } from 'next/navigation'
import { prisma } from '@/lib/db'
import { requireClubActor } from '@/modules/creators-club/service'
import { disputeClubPaymentAction } from '@/modules/creators-club/actions'

export const dynamic = 'force-dynamic'

export default async function CreatorStatementPage() {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) redirect('/creators-club/jobs')
  const creator = await prisma.clubCreator.findUnique({ where: { userId: actor.id }, select: { id: true } })
  if (!creator) redirect('/creators-club/jobs')
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
  const [payments, totals, thisMonth] = await Promise.all([
    prisma.clubPayment.findMany({ where: { creatorId: creator.id, status: { in: ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'DISPUTED'] } }, orderBy: { initiatedAt: 'desc' }, take: 100, include: { assignment: { include: { job: { select: { title: true } } } } } }),
    prisma.clubPayment.aggregate({ where: { creatorId: creator.id, status: 'PAID' }, _sum: { amount: true } }),
    prisma.clubPayment.aggregate({ where: { creatorId: creator.id, status: 'PAID', paidAt: { gte: monthStart } }, _sum: { amount: true } }),
  ])
  const total = totals._sum.amount ?? 0
  return <div className="space-y-5"><header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-slate-500">Creators Club / Creator</p><h1>Earnings statement</h1><p className="mt-2 text-slate-600">This month: KES {(thisMonth._sum.amount ?? 0).toLocaleString()} · Paid to date: KES {total.toLocaleString()}</p></div><div className="flex gap-2"><a className="rounded-lg border px-4 py-2" href="/creators-club/my-statement/export">Download CSV</a><a className="rounded-lg border px-4 py-2" href="/creators-club/my-statement/export?format=pdf">Download PDF</a></div></header><section className="overflow-x-auto rounded-2xl border bg-white p-5"><table className="w-full text-left text-sm"><thead><tr><th className="py-2">Date</th><th>Job</th><th>Receipt</th><th>Amount</th><th>Status / dispute</th></tr></thead><tbody>{payments.map((payment) => <tr className="border-t" key={payment.id}><td className="py-3">{(payment.paidAt || payment.initiatedAt).toLocaleDateString()}</td><td>{payment.assignment.job.title}</td><td>{payment.mpesaReceipt || payment.reference || '—'}</td><td>KES {payment.amount.toLocaleString()}</td><td>{payment.status}{payment.disputeNote && <p className="text-xs text-rose-700">{payment.disputeNote}</p>}{['PAID', 'PROCESSING', 'FAILED'].includes(payment.status) && <form action={disputeClubPaymentAction} className="mt-1 flex gap-1"><input type="hidden" name="paymentId" value={payment.id}/><input className="w-48 rounded border p-1" name="note" minLength={5} maxLength={500} required placeholder="Explain the problem"/><button className="text-xs underline">Report issue</button></form>}</td></tr>)}</tbody></table>{!payments.length && <p className="py-4 text-slate-600">No payments yet.</p>}</section></div>
}
