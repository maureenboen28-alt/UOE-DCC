import { pagePermission } from '@/lib/page-access'
import { formatKES } from '@/lib/money'
import { formatNairobiDate, nairobiDateKey } from '@/lib/dates'
import {
  AllocationCommitmentForm, AllocationCommitmentReleaseForm, AllocationExpenseForm, AllocationStatusForm,
  CreateAllocationForm, RecordAllocationReceiptForm,
} from '@/components/funds/fund-forms'
import { getUniversityFundDashboard } from '@/modules/funds/service'

export default async function UniversityFundsPage() {
  await pagePermission('funds:manage')
  const data = await getUniversityFundDashboard()
  const today = nairobiDateKey()
  return <div className="space-y-6">
    <header>
      <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-emerald-700">University project funds</p>
      <h1>School-allocated project funds</h1>
      <p className="text-slate-600">Keep awards, receipts, commitments, and actual expenses separate. Only confirmed receipts count as available cash.</p>
    </header>

    <CreateAllocationForm productions={data.productions} festivals={data.festivals} today={today} />

    <section className="space-y-4">
      <h2>Allocation register</h2>
      {data.allocations.length ? data.allocations.map((allocation) => <article className="card space-y-4" key={allocation.id}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3>{allocation.projectName}</h3>
            <p className="text-sm text-slate-600">{allocation.source}{allocation.production ? ` · ${allocation.production.title}` : ''}{allocation.festival ? ` · ${allocation.festival.name} (${allocation.festival.year})` : ''} · Awarded {formatNairobiDate(allocation.awardedAt)}</p>
            {allocation.expectedReceivedAt && <p className="text-sm text-slate-600">Expected receipt: {formatNairobiDate(allocation.expectedReceivedAt)}</p>}
            {allocation.awardReference && <p className="text-sm text-slate-600">Award reference: {allocation.awardReference}</p>}
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm">{allocation.status.toLowerCase()}</span>
        </div>
        <p className="whitespace-pre-wrap">{allocation.purpose}</p>
        {allocation.restrictions && <p className="rounded-lg bg-amber-50 p-3 text-sm">Restrictions: {allocation.restrictions}</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">Awarded</p><p className="font-semibold">{formatKES(allocation.balance.awarded)}</p></div>
          <div className="rounded-lg bg-emerald-50 p-3"><p className="text-xs text-slate-600">Actually received</p><p className="font-semibold">{formatKES(allocation.balance.received)}</p></div>
          <div className="rounded-lg bg-amber-50 p-3"><p className="text-xs text-slate-600">Committed</p><p className="font-semibold">{formatKES(allocation.balance.committed)}</p></div>
          <div className="rounded-lg bg-rose-50 p-3"><p className="text-xs text-slate-600">Actual expenses</p><p className="font-semibold">{formatKES(allocation.balance.spent)}</p></div>
          <div className="rounded-lg bg-blue-50 p-3"><p className="text-xs text-slate-600">Available balance</p><p className="font-semibold">{formatKES(allocation.balance.available)}</p></div>
        </div>
        {allocation.balance.overCommitted && <p className="error">This allocation is over-committed. Resolve the discrepancy before making further commitments or expenses.</p>}

        {allocation.status === 'OPEN' && <>
          <div className="grid gap-3 xl:grid-cols-2">
            <RecordAllocationReceiptForm allocationId={allocation.id} today={today} />
            <AllocationCommitmentForm allocationId={allocation.id} />
          </div>
          <AllocationExpenseForm
            allocationId={allocation.id}
            today={today}
            commitments={allocation.commitments.filter((commitment) => commitment.status === 'COMMITTED' && !commitment.assignment)}
          />
        </>}

        <section>
          <h4>Commitments</h4>
          {allocation.commitments.length ? <ul className="divide-y divide-slate-100">
            {allocation.commitments.map((commitment) => <li className="py-2 text-sm" key={commitment.id}>
              {commitment.title} · {formatKES(commitment.amount)} · {commitment.status.toLowerCase().replaceAll('_', ' ')}
              {commitment.assignment && ' · creator assignment'}
              {commitment.status === 'COMMITTED' && !commitment.assignment && <AllocationCommitmentReleaseForm allocationId={allocation.id} commitmentId={commitment.id} />}
            </li>)}
          </ul> : <p className="text-sm text-slate-600">No spending commitments recorded.</p>}
        </section>
        <section>
          <h4>Ledger entries</h4>
          {allocation.financeEntries.length ? <ul className="divide-y divide-slate-100">
            {allocation.financeEntries.map((entry) => <li className="py-2 text-sm" key={entry.id}>
              {formatNairobiDate(entry.occurredAt)} · {entry.type.toLowerCase()} · {entry.category} · {formatKES(entry.amount)}
              {entry.receiptReference ? ` · Ref ${entry.receiptReference}` : ''}
            </li>)}
          </ul> : <p className="text-sm text-slate-600">No funds received or expenses recorded yet.</p>}
        </section>
        <AllocationStatusForm allocationId={allocation.id} status={allocation.status} />
      </article>) : <p className="card text-slate-600">No University allocations have been recorded.</p>}
    </section>
  </div>
}
