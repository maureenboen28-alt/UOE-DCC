'use client'

import { useActionState, type ReactNode } from 'react'
import { SubmitButton } from '@/components/submit-button'
import {
  createAllocationCommitmentAction, createUniversityAllocationAction, recordAllocationExpenseAction,
  recordUniversityAllocationReceiptAction, releaseAllocationCommitmentAction, updateUniversityAllocationStatusAction,
} from '@/modules/funds/actions'
import type { FundsActionState } from '@/modules/funds/actions'

type Action = (state: FundsActionState, form: FormData) => Promise<FundsActionState>

function Form({ action: serverAction, children, submit, className = 'card space-y-3' }: {
  action: Action; children: ReactNode; submit: string; className?: string
}) {
  const [state, action] = useActionState(serverAction, {})
  return <form action={action} className={className}>
    {children}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.success && <p className="text-sm text-emerald-800" role="status">{state.message}</p>}
    <SubmitButton>{submit}</SubmitButton>
  </form>
}

export function CreateAllocationForm({ productions, festivals, today }: {
  productions: Array<{ id: string; title: string }>; festivals: Array<{ id: string; name: string; year: number }>; today: string
}) {
  return <Form action={createUniversityAllocationAction} submit="Record university award">
    <h2>Record a University of Eldoret project award</h2>
    <p className="text-sm text-slate-600">An award is not treated as cash received. Record receipts separately against a confirmed reference.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor="allocation-project">Project name</label>
        <input className="input" id="allocation-project" name="projectName" maxLength={120} required /></div>
      <div><label className="label" htmlFor="allocation-production">Related production (optional)</label>
        <select className="input" id="allocation-production" name="productionId" defaultValue=""><option value="">No linked production</option>
          {productions.map((production) => <option key={production.id} value={production.id}>{production.title}</option>)}</select></div>
      <div><label className="label" htmlFor="allocation-festival">Related festival/event (optional)</label>
        <select className="input" id="allocation-festival" name="festivalId" defaultValue=""><option value="">No linked event</option>
          {festivals.map((festival) => <option key={festival.id} value={festival.id}>{festival.name} · {festival.year}</option>)}</select></div>
      <div><label className="label" htmlFor="allocation-amount">Awarded (KES)</label>
        <input className="input" id="allocation-amount" name="awardAmount" type="number" min="1" step="1" required /></div>
      <div><label className="label" htmlFor="allocation-awarded">Award date</label>
        <input className="input" id="allocation-awarded" name="awardedAt" type="date" max={today} defaultValue={today} required /></div>
      <div><label className="label" htmlFor="allocation-expected">Expected receipt date</label>
        <input className="input" id="allocation-expected" name="expectedReceivedAt" type="date" /></div>
      <div><label className="label" htmlFor="allocation-reference">Award letter/reference</label>
        <input className="input" id="allocation-reference" name="awardReference" maxLength={120} /></div>
    </div>
    <div><label className="label" htmlFor="allocation-purpose">Purpose</label>
      <textarea className="input" id="allocation-purpose" name="purpose" rows={3} maxLength={1000} required /></div>
    <div><label className="label" htmlFor="allocation-restrictions">Restrictions or spending conditions</label>
      <textarea className="input" id="allocation-restrictions" name="restrictions" rows={2} maxLength={1000} /></div>
  </Form>
}

export function RecordAllocationReceiptForm({ allocationId, today }: { allocationId: string; today: string }) {
  return <Form action={recordUniversityAllocationReceiptAction} submit="Record received funds" className="space-y-2 rounded-lg bg-emerald-50 p-3">
    <input type="hidden" name="allocationId" value={allocationId} />
    <h3>Record actual receipt</h3>
    <div className="grid gap-2 sm:grid-cols-3">
      <div><label className="label" htmlFor={`receipt-amount-${allocationId}`}>Amount (KES)</label>
        <input className="input" id={`receipt-amount-${allocationId}`} name="amount" type="number" min="1" step="1" required /></div>
      <div><label className="label" htmlFor={`receipt-date-${allocationId}`}>Received date</label>
        <input className="input" id={`receipt-date-${allocationId}`} name="receivedAt" type="date" max={today} defaultValue={today} required /></div>
      <div><label className="label" htmlFor={`receipt-reference-${allocationId}`}>Bank/M-Pesa reference</label>
        <input className="input" id={`receipt-reference-${allocationId}`} name="reference" maxLength={120} required /></div>
    </div>
  </Form>
}

export function AllocationCommitmentForm({ allocationId }: { allocationId: string }) {
  return <Form action={createAllocationCommitmentAction} submit="Commit project spend" className="space-y-2 rounded-lg bg-amber-50 p-3">
    <input type="hidden" name="allocationId" value={allocationId} />
    <h3>Commit future spending</h3>
    <div className="grid gap-2 sm:grid-cols-2">
      <div><label className="label" htmlFor={`commitment-title-${allocationId}`}>Purpose</label>
        <input className="input" id={`commitment-title-${allocationId}`} name="title" maxLength={120} required /></div>
      <div><label className="label" htmlFor={`commitment-amount-${allocationId}`}>Amount (KES)</label>
        <input className="input" id={`commitment-amount-${allocationId}`} name="amount" type="number" min="1" step="1" required /></div>
    </div>
  </Form>
}

export function AllocationCommitmentReleaseForm({ allocationId, commitmentId }: {
  allocationId: string; commitmentId: string
}) {
  return <Form action={releaseAllocationCommitmentAction} submit="Release commitment" className="mt-2">
    <input type="hidden" name="allocationId" value={allocationId} />
    <input type="hidden" name="commitmentId" value={commitmentId} />
  </Form>
}

export function AllocationExpenseForm({ allocationId, commitments, today }: {
  allocationId: string; commitments: Array<{ id: string; title: string; amount: number }>; today: string
}) {
  return <Form action={recordAllocationExpenseAction} submit="Record project expense" className="space-y-2 rounded-lg bg-slate-50 p-3">
    <input type="hidden" name="allocationId" value={allocationId} />
    <h3>Record actual expense</h3>
    <div className="grid gap-2 sm:grid-cols-2">
      <div><label className="label" htmlFor={`expense-category-${allocationId}`}>Category</label>
        <input className="input" id={`expense-category-${allocationId}`} name="category" maxLength={80} required /></div>
      <div><label className="label" htmlFor={`expense-amount-${allocationId}`}>Amount (KES)</label>
        <input className="input" id={`expense-amount-${allocationId}`} name="amount" type="number" min="1" step="1" required /></div>
      <div><label className="label" htmlFor={`expense-date-${allocationId}`}>Expense date</label>
        <input className="input" id={`expense-date-${allocationId}`} name="occurredAt" type="date" max={today} defaultValue={today} required /></div>
      <div><label className="label" htmlFor={`expense-receipt-${allocationId}`}>Receipt reference</label>
        <input className="input" id={`expense-receipt-${allocationId}`} name="receiptReference" maxLength={120} /></div>
    </div>
    <div><label className="label" htmlFor={`expense-description-${allocationId}`}>Description</label>
      <textarea className="input" id={`expense-description-${allocationId}`} name="description" rows={2} maxLength={500} required /></div>
    <div><label className="label" htmlFor={`expense-commitment-${allocationId}`}>Commitment (optional)</label>
      <select className="input" id={`expense-commitment-${allocationId}`} name="commitmentId" defaultValue="">
        <option value="">Direct expense from available funds</option>
        {commitments.map((commitment) => <option key={commitment.id} value={commitment.id}>{commitment.title} · KES {commitment.amount}</option>)}
      </select></div>
  </Form>
}

export function AllocationStatusForm({ allocationId, status }: { allocationId: string; status: 'OPEN' | 'CLOSED' }) {
  return <Form action={updateUniversityAllocationStatusAction} submit={status === 'OPEN' ? 'Close allocation' : 'Reopen allocation'} className="space-y-2">
    <input type="hidden" name="allocationId" value={allocationId} />
    <input type="hidden" name="status" value={status === 'OPEN' ? 'CLOSED' : 'OPEN'} />
  </Form>
}
