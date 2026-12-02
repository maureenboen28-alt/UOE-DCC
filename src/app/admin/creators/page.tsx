import { pagePermission } from '@/lib/page-access'
import { formatKES } from '@/lib/money'
import { formatNairobiDate, nairobiDateKey } from '@/lib/dates'
import {
  ApplicationDecisionForm, CreateOpportunityForm, DeliverableReviewForm,
  FollowerReviewForm, PayCreatorAssignmentForm,
} from '@/components/creators/creator-forms'
import { getCreatorAdminData } from '@/modules/creators/service'

export default async function AdminCreatorsPage() {
  await pagePermission('creators:manage')
  const data = await getCreatorAdminData()
  return <div className="space-y-6">
    <header>
      <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-emerald-700">Creator management</p>
      <h1>Creators and opportunities</h1>
      <p className="text-slate-600">Publish member-only work, verify follower submissions, review applications and deliverables, and record approved creator compensation.</p>
    </header>

    <CreateOpportunityForm productions={data.productions} festivals={data.festivals} allocations={data.allocations} today={nairobiDateKey()} />

    <section className="card space-y-3">
      <h2>Follower counts awaiting verification</h2>
      {data.followerReviews.length ? <ul className="divide-y divide-slate-100">
        {data.followerReviews.map((account) => <li className="py-3" key={account.id}>
          <p className="font-semibold">{account.profile.member.fullName} · {account.platform} · @{account.handle}</p>
          <p className="text-sm">{account.submittedFollowerCount.toLocaleString('en-KE')} followers submitted</p>
          {account.evidenceUrl && <a className="text-sm underline" href={account.evidenceUrl} target="_blank" rel="noreferrer">Review public evidence</a>}
          <FollowerReviewForm accountId={account.id} />
        </li>)}
      </ul> : <p className="text-sm text-slate-600">No follower submissions need review.</p>}
    </section>

    <section className="space-y-3">
      <h2>Applications by opportunity</h2>
      {data.opportunities.length ? data.opportunities.map((opportunity) => <article className="card space-y-3" key={opportunity.id}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div><h3>{opportunity.title}</h3><p className="text-sm text-slate-600">{opportunity.projectName}{opportunity.production ? ` · ${opportunity.production.title}` : ''}{opportunity.festival ? ` · ${opportunity.festival.name}` : ''}</p></div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm">{opportunity.status.toLowerCase()}</span>
        </div>
        <p className="text-sm">Deadline {formatNairobiDate(opportunity.deadline)} · {opportunity.applications.length} application(s)</p>
        {opportunity.applications.length ? opportunity.applications.map((application) => <div className="rounded-lg border border-slate-100 p-3" key={application.id}>
          <p className="font-semibold">{application.member.fullName} · {application.status.toLowerCase()}</p>
          <p className="my-2 whitespace-pre-wrap text-sm">{application.proposal}</p>
          {application.decisionNote && <p className="text-sm text-slate-600">{application.decisionNote}</p>}
          {['SUBMITTED', 'SHORTLISTED'].includes(application.status) && opportunity.status === 'OPEN'
            && <ApplicationDecisionForm applicationId={application.id} feeMin={opportunity.feeMin} feeMax={opportunity.feeMax} />}
          {application.assignment && <p className="mt-2 text-sm">Assignment · {application.assignment.status.replaceAll('_', ' ').toLowerCase()} · {formatKES(application.assignment.agreedFee)} · compensation {application.assignment.compensationStatus.toLowerCase()}</p>}
        </div>) : <p className="text-sm text-slate-600">No applications received.</p>}
      </article>) : <p className="card text-slate-600">No creator opportunities have been published.</p>}
    </section>

    <section className="card space-y-3">
      <h2>Deliverables awaiting review and compensation</h2>
      {data.assignments.length ? data.assignments.map((assignment) => <article className="rounded-lg border border-slate-100 p-3" key={assignment.id}>
        <p className="font-semibold">{assignment.member.fullName} · {assignment.opportunity.title}</p>
        <p className="text-sm">Due {formatNairobiDate(assignment.dueAt)} · {assignment.status.toLowerCase()} · {formatKES(assignment.agreedFee)}</p>
        {assignment.deliverableUrl && <a className="text-sm underline" href={assignment.deliverableUrl} target="_blank" rel="noreferrer">Open deliverable</a>}
        {assignment.status === 'SUBMITTED' && <DeliverableReviewForm assignmentId={assignment.id} />}
        {assignment.status === 'APPROVED' && assignment.compensationStatus === 'DUE' && <PayCreatorAssignmentForm assignmentId={assignment.id} />}
        {assignment.paymentEntry && <p className="text-sm text-emerald-800">Payment recorded.</p>}
      </article>) : <p className="text-sm text-slate-600">No submissions or unpaid approved assignments need action.</p>}
    </section>

    <section className="card space-y-3">
      <h2>Current-season creator directory</h2>
      {data.members.length ? <ul className="divide-y divide-slate-100">
        {data.members.map((member) => <li className="py-3" key={member.id}>
          <p className="font-semibold">{member.fullName}</p>
          <p className="text-sm text-slate-600">{member.creatorProfile?.skills.join(', ') || 'Skills not added'} · {member.creatorProfile?.availability ?? 'Availability not added'}</p>
          {(() => {
            const ranking = data.leaderboards.combined.find((entry) => entry.id === member.id)
            return <p className="text-sm text-slate-600">
              Verified followers across platforms: {ranking?.verifiedAccountCount
                ? `${ranking.combinedVerifiedFollowers.toLocaleString('en-KE')} · ${ranking.verifiedAccountCount} verified account(s), last verified ${ranking.latestVerifiedAt ? formatNairobiDate(ranking.latestVerifiedAt) : 'date unavailable'}`
                : 'No verified follower counts'}
            </p>
          })()}
        </li>)}
      </ul> : <p className="text-sm text-slate-600">No active current-season members to list.</p>}
    </section>
  </div>
}
