import { pageMember } from '@/lib/page-access'
import { formatKES } from '@/lib/money'
import { formatNairobiDate } from '@/lib/dates'
import {
  ApplicationEditForm, ApplyForm, AssignmentResponseForm, CreatorProfileForm,
  DeliverableForm, FollowerAccountForm, WithdrawApplicationForm,
} from '@/components/creators/creator-forms'
import { getCreatorDirectory, listMemberCreatorWork } from '@/modules/creators/service'

const platforms = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'X', 'LINKEDIN', 'OTHER'] as const

export default async function MemberCreatorsPage({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string }>
}) {
  const user = await pageMember()
  const memberId = user.member!.id
  const [{ members, leaderboards }, work, params] = await Promise.all([
    getCreatorDirectory(),
    listMemberCreatorWork(memberId),
    searchParams,
  ])
  const profile = members.find((member) => member.id === memberId)?.creatorProfile ?? null
  const selectedPlatform = platforms.includes(params.platform as typeof platforms[number]) ? params.platform as typeof platforms[number] : null
  const platformRows = selectedPlatform ? leaderboards.byPlatform[selectedPlatform] : null

  return <div className="space-y-6">
    <header className="space-y-2">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Creator community</p>
      <h1>Creators, opportunities, and follower rankings</h1>
      <p className="text-slate-600">Club members can share their work, apply for opportunities, and see verified follower rankings.</p>
    </header>

    <div className="grid gap-4 lg:grid-cols-2">
      <CreatorProfileForm profile={profile} />
      <FollowerAccountForm />
    </div>

    <section className="card space-y-3">
      <div>
        <h2>Current-season creator directory</h2>
        <p className="text-sm text-slate-600">Active club members can share their skills and public portfolios here.</p>
      </div>
      {members.length ? <ul className="divide-y divide-slate-100">
        {members.map((entry) => <li className="py-3" key={entry.id}>
          <p className="font-semibold">{entry.fullName}</p>
          <p className="text-sm text-slate-600">{entry.creatorProfile?.skills.join(', ') || 'Skills not added'} · {entry.creatorProfile?.availability ?? 'Availability not added'}</p>
          {entry.creatorProfile?.bio && <p className="mt-1 whitespace-pre-wrap text-sm">{entry.creatorProfile.bio}</p>}
          {entry.creatorProfile?.portfolioUrl && <a className="text-sm underline" href={entry.creatorProfile.portfolioUrl} target="_blank" rel="noreferrer">Open portfolio</a>}
          <p className="mt-1 text-sm text-slate-600">
            {entry.creatorProfile?.socialAccounts.length
              ? entry.creatorProfile.socialAccounts.map((account) =>
                `${account.platform} @${account.handle} · ${account.verificationStatus === 'VERIFIED'
                  ? `${account.verifiedFollowerCount?.toLocaleString('en-KE')} verified`
                  : account.verificationStatus === 'REJECTED' ? 'not verified' : 'awaiting verification'}`,
              ).join(' · ')
              : 'No social accounts submitted'}
          </p>
        </li>)}
      </ul> : <p className="text-sm text-slate-600">No active current-season members to list.</p>}
    </section>

    <section className="card space-y-3">
      <h2>Social accounts</h2>
      {profile?.socialAccounts.length ? <ul className="divide-y divide-slate-100">
        {profile.socialAccounts.map((account) => <li className="py-3" key={account.platform}>
          <p className="font-semibold">{account.platform} · @{account.handle}</p>
          <p className="text-sm text-slate-600">
            {account.verificationStatus === 'VERIFIED'
              ? `${account.verifiedFollowerCount?.toLocaleString('en-KE')} followers · verified ${account.verifiedAt ? formatNairobiDate(account.verifiedAt) : ''}`
              : account.verificationStatus === 'REJECTED'
                ? `${account.submittedFollowerCount.toLocaleString('en-KE')} submitted · rejected${account.verificationNote ? `: ${account.verificationNote}` : ''}`
                : `${account.submittedFollowerCount.toLocaleString('en-KE')} submitted · awaiting verification`}
          </p>
        </li>)}
      </ul> : <p className="text-sm text-slate-600">No social accounts submitted yet.</p>}
      <p className="text-xs text-slate-500">The leaderboard is visible only to signed-in club members. Verified follower totals are not unique audience reach.</p>
    </section>

    <section className="card space-y-4">
      <div>
        <h2>Club creator leaderboard</h2>
        <p className="text-sm text-slate-600">Combined totals add verified followers across platforms and may count the same person more than once. Equal counts share a rank.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[42rem] text-left text-sm">
          <thead><tr><th className="py-2">Rank</th><th>Member</th><th>Verified followers across platforms</th><th>Verification</th><th>Last verified</th></tr></thead>
          <tbody>{leaderboards.combined.map((entry) => <tr key={entry.id} className="border-t border-slate-100">
            <td className="py-2">{entry.rank}</td><td>{entry.fullName}</td>
            <td>{entry.verifiedAccountCount ? entry.combinedVerifiedFollowers.toLocaleString('en-KE') : '—'}</td>
            <td>{entry.verifiedAccountCount ? `${entry.verifiedAccountCount} verified account(s)` : 'No verified counts'}</td>
            <td>{entry.latestVerifiedAt ? formatNairobiDate(entry.latestVerifiedAt) : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <div><label className="label" htmlFor="leaderboard-platform">Rank by platform</label>
          <select className="input" id="leaderboard-platform" name="platform" defaultValue={selectedPlatform ?? ''}>
            <option value="">Choose a platform</option>{platforms.map((platform) => <option key={platform} value={platform}>{platform}</option>)}
          </select></div>
        <button className="btn-secondary" type="submit">Show ranking</button>
      </form>
      {platformRows && <div className="overflow-x-auto">
        <h3>{selectedPlatform} leaderboard</h3>
        <table className="w-full min-w-[42rem] text-left text-sm">
          <thead><tr><th className="py-2">Rank</th><th>Member</th><th>Follower count</th><th>Status</th><th>Last verified</th></tr></thead>
          <tbody>{platformRows.map((entry) => <tr key={entry.id} className="border-t border-slate-100">
            <td className="py-2">{entry.rank}</td><td>{entry.fullName}</td>
            <td>{entry.verificationStatus === 'VERIFIED'
              ? entry.followerCount.toLocaleString('en-KE')
              : entry.submittedFollowerCount === null ? 'No count submitted' : `${entry.submittedFollowerCount.toLocaleString('en-KE')} submitted`}</td>
            <td>{entry.verificationStatus.toLowerCase()}</td>
            <td>{entry.verifiedAt ? formatNairobiDate(entry.verifiedAt) : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>

    <section className="space-y-3">
      <div><h2>Open creator opportunities</h2><p className="text-sm text-slate-600">Applications are open to active current-season members. Follower count is not an automatic selection rule.</p></div>
      {work.opportunities.length ? <div className="grid gap-4 lg:grid-cols-2">
        {work.opportunities.map((opportunity) => {
          const application = opportunity.applications[0]
          return <article className="card space-y-3" key={opportunity.id}>
            <div><h3>{opportunity.title}</h3><p className="text-sm text-slate-600">{opportunity.projectName}{opportunity.production ? ` · ${opportunity.production.title}` : ''}{opportunity.festival ? ` · ${opportunity.festival.name}` : ''}</p></div>
            <p className="whitespace-pre-wrap">{opportunity.brief}</p>
            <p className="text-sm">Skills: {opportunity.requiredSkills.length ? opportunity.requiredSkills.join(', ') : 'Open to all skill sets'}</p>
            <p className="text-sm">Deliverables: {opportunity.deliverables}</p>
            <p className="text-sm">Deadline: {formatNairobiDate(opportunity.deadline)} · Fee range: {opportunity.feeMin === null && opportunity.feeMax === null
              ? 'To be agreed' : `${formatKES(opportunity.feeMin ?? 0)}–${formatKES(opportunity.feeMax ?? opportunity.feeMin ?? 0)}`}</p>
            {application
              ? <p className="rounded bg-slate-50 p-3 text-sm">Your application: <strong>{application.status.toLowerCase()}</strong></p>
              : <ApplyForm opportunityId={opportunity.id} />}
          </article>
        })}
      </div> : <p className="card text-slate-600">There are no open opportunities right now.</p>}
    </section>

    <section className="card space-y-3">
      <h2>My applications</h2>
      {work.applications.length ? <ul className="space-y-4">
        {work.applications.map((application) => <li className="rounded-lg border border-slate-100 p-4" key={application.id}>
          <h3>{application.opportunity.title} · {application.opportunity.projectName}</h3>
          <p className="my-2 text-sm">Status: <strong>{application.status.toLowerCase()}</strong></p>
          {application.decisionNote && <p className="text-sm text-slate-600">{application.decisionNote}</p>}
          {application.status === 'SUBMITTED' && application.opportunity.deadline > new Date() && <>
            <ApplicationEditForm applicationId={application.id} proposal={application.proposal} />
            <WithdrawApplicationForm applicationId={application.id} />
          </>}
        </li>)}
      </ul> : <p className="text-sm text-slate-600">You have not applied to an opportunity yet.</p>}
    </section>

    <section className="card space-y-3">
      <h2>My assignments</h2>
      {work.assignments.length ? work.assignments.map((assignment) => <article className="rounded-lg border border-slate-100 p-4" key={assignment.id}>
        <h3>{assignment.opportunity.title}</h3>
        <p className="text-sm text-slate-600">{assignment.opportunity.projectName}{assignment.opportunity.festival ? ` · ${assignment.opportunity.festival.name}` : ''}</p>
        <p className="text-sm">Status: <strong>{assignment.status.replaceAll('_', ' ').toLowerCase()}</strong> · Due {formatNairobiDate(assignment.dueAt)}</p>
        <p className="mt-2 text-sm">Agreed compensation: {formatKES(assignment.agreedFee)} · {assignment.compensationStatus.replaceAll('_', ' ').toLowerCase()}</p>
        <p className="mt-2 whitespace-pre-wrap text-sm">{assignment.scope}</p>
        <p className="text-sm">Deliverables: {assignment.deliverables}</p>
        {assignment.reviewNote && <p className="mt-2 rounded bg-amber-50 p-3 text-sm">{assignment.reviewNote}</p>}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {assignment.status === 'OFFERED' && <>
            <AssignmentResponseForm assignmentId={assignment.id} decision="ACCEPTED" label="Accept assignment" />
            <AssignmentResponseForm assignmentId={assignment.id} decision="DECLINED" label="Decline assignment" />
          </>}
          {assignment.status === 'ACCEPTED' && <AssignmentResponseForm assignmentId={assignment.id} decision="IN_PROGRESS" label="Start work" />}
          {['ACCEPTED', 'IN_PROGRESS', 'REVISION_REQUESTED'].includes(assignment.status) && <DeliverableForm assignmentId={assignment.id} />}
          {assignment.deliverableUrl && <a className="text-sm underline" href={assignment.deliverableUrl} target="_blank" rel="noreferrer">Open submitted deliverable</a>}
        </div>
      </article>) : <p className="text-sm text-slate-600">You do not have an assignment yet.</p>}
    </section>
  </div>
}
