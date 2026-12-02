import { formatKES } from '@/lib/money'
import { formatNairobiDate } from '@/lib/dates'
import { creatorsClubRepository } from '@/modules/creators-club/repository'
import { getClubJobForActor, requireClubActor } from '@/modules/creators-club/service'
import { canManageClubPayments, canReviewClubDeliverables } from '@/modules/creators-club/rules'
import {
  AssignmentDecisionForm, CheckInForm, DeliverableSubmitForm, ReviewDeliverableForm, ManualPaymentForm, StartClubReviewForm,
} from '@/components/creators-club/job-forms'
import { notFound } from 'next/navigation'
import { JobPaymentLink } from '@/components/creators-club/job-payment-link'
import { getClubJobInvoiceForFinance } from '@/modules/creators-club/job-invoice-service'

export default async function ClubJobDetailPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params
  const [job, context] = await Promise.all([getClubJobForActor(jobId), requireClubActor()])
  if (!job) notFound()
  const creator = await creatorsClubRepository.creatorByUser(context.actor.id)
  const canReview = canReviewClubDeliverables(context.roles)
  const canPay = canManageClubPayments(context.roles)
  const clientInvoice = canPay ? await getClubJobInvoiceForFinance(job.id) : null

  return <div className="space-y-6">
    <header>
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Club job</p>
      <h1>{job.title}</h1>
      <p className="text-slate-600">{job.type} · {job.requester} · {job.venue}</p>
      <p className="text-sm text-slate-600">{formatNairobiDate(job.startsAt)} to {formatNairobiDate(job.deadline)} · Budget {formatKES(job.budget)} · {job.status.replaceAll('_',' ')}</p>
    </header>

    {canPay && <JobPaymentLink jobId={job.id} invoice={clientInvoice} />}

    <section className="card space-y-4">
      <h2>Assignments and delivery</h2>
      {job.assignments.length ? job.assignments.map((assignment) => {
        const ownAssignment = creator?.id === assignment.creatorId
        return <article className="rounded-xl border border-slate-200 p-4" key={assignment.id}>
          <div><strong>{assignment.creator.user.name}</strong> · {assignment.role.name}</div>
          <p className="text-sm text-slate-600">Status: {assignment.status.replaceAll('_',' ')} · Agreed: {formatKES(assignment.agreedAmount)}{assignment.checkedInAt ? ` · Checked in ${formatNairobiDate(assignment.checkedInAt)}` : ''}</p>
          {ownAssignment && ['ASSIGNED','ACCEPTED'].includes(assignment.status) && <AssignmentDecisionForm assignmentId={assignment.id} />}
          {ownAssignment && assignment.status === 'ACCEPTED' && <CheckInForm assignmentId={assignment.id} />}
          {ownAssignment && ['IN_PROGRESS','SUBMITTED'].includes(assignment.status) && <DeliverableSubmitForm assignmentId={assignment.id} />}
          {assignment.deliverables.map((deliverable) => <div className="mt-3 rounded-lg bg-slate-50 p-3" key={deliverable.id}>
            <p><a className="underline" href={deliverable.link} target="_blank" rel="noreferrer">Delivery link</a></p>
            {deliverable.notes && <p className="text-sm text-slate-600">{deliverable.notes}</p>}
            <p className="text-sm">Review: {deliverable.reviewStatus.replaceAll('_',' ')}</p>
            {deliverable.reviewComment && <p className="text-sm">{deliverable.reviewComment}</p>}
            {canReview && deliverable.reviewStatus === 'PENDING' && assignment.status === 'SUBMITTED' && <StartClubReviewForm assignmentId={assignment.id} />}
            {canReview && deliverable.reviewStatus === 'PENDING' && assignment.status === 'UNDER_REVIEW' && <ReviewDeliverableForm deliverableId={deliverable.id} />}
          </div>)}
          {canPay && assignment.status === 'APPROVED' && <div className="mt-3"><ManualPaymentForm assignmentId={assignment.id} agreedAmount={assignment.agreedAmount} /></div>}
        </article>
      }) : <p className="text-slate-600">No creators assigned yet.</p>}
    </section>
  </div>
}
