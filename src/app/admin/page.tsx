import Link from 'next/link'
import { z } from 'zod'
import { pageUser } from '@/lib/page-access'
import { adminReadService } from '@/modules/admin/read-service'
import { getDashboardData } from '@/modules/admin/dashboard-service'
import { getClubSettings } from '@/modules/admin/settings-service'
import { getCommitteeClubDashboardJobs } from '@/modules/creators-club/service'
import { creatorsClubRepository } from '@/modules/creators-club/repository'
import { canAccessCreatorsClub, clubRoleFromActor } from '@/modules/creators-club/rules'
import { formatNairobiDate } from '@/lib/dates'
import { formatKES } from '@/lib/money'

const pageSchema = z.coerce.number().int().min(1).max(10000).catch(1)

function MetricCard({ title, value, detail, tone = 'blue' }: {
  title: string
  value: string
  detail: string
  tone?: 'blue' | 'amber'
}) {
  return <article className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
    <p className="text-xs text-slate-500">{title}</p>
    <p className="mt-1 text-2xl font-bold text-blue-950">{value}</p>
    <p className={`mt-1 text-[11px] ${tone === 'amber' ? 'text-amber-700' : 'text-slate-500'}`}>{detail}</p>
  </article>
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ page?: string; overduePage?: string }> }) {
  const actor = await pageUser('COMMITTEE')
  const params = await searchParams
  const overduePage = pageSchema.parse(params.overduePage ?? 1)
  const [dashboard, settings, assignments] = await Promise.all([
    getDashboardData(overduePage),
    getClubSettings(),
    creatorsClubRepository.clubRoles(actor.id),
  ])
  const clubRoles = clubRoleFromActor(actor.role, assignments.map(({ role }) => role))
  const clubAccess = canAccessCreatorsClub(clubRoles)
  const clubJobs = clubAccess ? await getCommitteeClubDashboardJobs() : []
  const inviteWhere = { isActive: true, passwordHash: null, ...(actor.role === 'SUPER_ADMIN' ? {} : { role: 'MEMBER' as const }) }
  const [inviteTotal] = await adminReadService.listInvitableUsers(inviteWhere, 1, 20)
  const activeMembers = dashboard.membersByStatus.find((row) => row.status === 'ACTIVE')?._count._all ?? 0
  const monthPayments = dashboard.totals.REGISTRATION.amount + dashboard.totals.SUBSCRIPTION.amount

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-[11px] text-slate-500">Committee home / Dashboard</p>
        <h1 className="mb-0 mt-1">Studio overview</h1>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-amber-100 px-3 py-1 text-[10px] font-medium text-amber-700">Live workspace</span>
        {clubAccess && <Link className="btn-secondary min-h-10 px-4 py-2 text-xs" href="/creators-club/creators">Manage creators</Link>}
        {clubAccess && <Link className="btn-primary min-h-10 px-4 py-2 text-xs" href="/creators-club">Open Creators Club</Link>}
      </div>
    </header>

    <section className={`grid gap-3 ${clubAccess ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1'}`}>
      {clubAccess && <MetricCard title="Active jobs" value={String(dashboard.activeClubJobs)} detail={`${dashboard.paidClubPayments} paid in club`} />}
      {clubAccess && <MetricCard title="Awaiting review" value={String(dashboard.pendingDeliverables)} detail={`${dashboard.pendingAbsences} absence reviews`} tone="amber" />}
      {clubAccess && <MetricCard title="Payments due" value={formatKES(dashboard.pendingClubPayments * 0)} detail={`${dashboard.pendingClubPayments} club payments`} />}
      <MetricCard title="Active members" value={String(activeMembers)} detail={`${inviteTotal} account(s) awaiting invitation`} />
    </section>

    {clubAccess && <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="mb-0 text-sm">Recent content jobs</h2><p className="text-xs text-slate-500">Approved job budgets and committed creator fees</p></div>
        <Link className="text-xs font-semibold text-blue-700 underline" href="/creators-club">View all jobs</Link>
      </div>
      {clubJobs.length ? <ul className="divide-y divide-slate-100">
        {clubJobs.map((job) => {
          const committedFees = job.assignments.reduce((total, assignment) => total + assignment.agreedAmount, 0)
          return <li className="py-3" key={job.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><Link className="font-semibold text-blue-950 underline" href={`/creators-club/jobs/${job.id}`}>{job.title}</Link><p className="text-xs text-slate-500">{job.referenceCode} · {job.status.replaceAll('_', ' ').toLowerCase()}</p></div>
              <div className="text-left text-xs sm:text-right">
                <p>Approved budget: <strong>{formatKES(job.budget)}</strong></p>
                <p>Committed creator fees: <strong>{formatKES(committedFees)}</strong></p>
                <p className={committedFees > job.budget ? 'font-semibold text-rose-700' : 'text-slate-500'}>
                  {committedFees > job.budget ? `Over budget: ${formatKES(committedFees - job.budget)}` : `Budget uncommitted: ${formatKES(job.budget - committedFees)}`}
                </p>
              </div>
            </div>
            {job.assignments.length ? <ul className="mt-2 space-y-1 text-sm">
              {job.assignments.map((assignment) => <li key={assignment.id}>
                {assignment.creator.user.name} · {assignment.role.name} · {formatKES(assignment.agreedAmount)} agreed
              </li>)}
            </ul> : <p className="mt-2 text-sm text-amber-800">No creator assigned yet.</p>}
          </li>
        })}
      </ul> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No content jobs have been created yet.</p>}
    </section>}

    <section className="grid gap-4 xl:grid-cols-[1.45fr_0.75fr]">
      <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="mb-0 text-sm">Shoot schedule</h2>
          <Link className="text-xs font-semibold text-blue-700 underline" href="/admin/rehearsals">View schedule</Link>
        </div>
        {dashboard.nextRehearsal ? <div className="grid grid-cols-[70px_1fr] gap-3 rounded-lg bg-slate-50 p-3">
          <div className="border-r border-slate-200">
            <p className="text-[10px] font-bold text-blue-700">{formatNairobiDate(dashboard.nextRehearsal.date).split(',')[0]}</p>
            <p className="mt-1 text-lg font-bold text-blue-950">{dashboard.nextRehearsal.startTime}</p>
          </div>
          <div>
            <p className="font-semibold text-blue-950">{dashboard.nextRehearsal.title}</p>
            <p className="text-xs text-slate-500">{dashboard.nextRehearsal.venue}</p>
            <p className="mt-2 text-[10px] text-slate-500">{dashboard.nextRehearsal.status}</p>
          </div>
        </div> : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No upcoming rehearsals scheduled.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {clubAccess && <Link className="btn-secondary min-h-10 px-3 py-2 text-xs" href="/creators-club">Open job board</Link>}
          <Link className="btn-secondary min-h-10 px-3 py-2 text-xs" href="/admin/productions">Manage productions</Link>
        </div>
      </article>

      <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm">Payment pipeline</h2>
        <dl className="divide-y divide-slate-100 text-xs">
          {clubAccess && <div className="flex justify-between py-2"><dt>Club pending</dt><dd className="font-bold">{dashboard.pendingClubPayments}</dd></div>}
          <div className="flex justify-between py-2"><dt>Monthly fee income</dt><dd className="font-bold">{formatKES(monthPayments)}</dd></div>
          {clubAccess && <div className="flex justify-between py-2"><dt>Paid in club</dt><dd className="font-bold text-emerald-700">{dashboard.paidClubPayments}</dd></div>}
          <div className="flex justify-between py-2"><dt>Overdue subscriptions</dt><dd className="font-bold text-amber-700">{dashboard.overdueTotal}</dd></div>
        </dl>
        <Link className="mt-2 inline-flex text-xs font-semibold text-blue-700 underline" href="/admin/payments">Open payment ledger</Link>
      </article>
    </section>

    <section className="grid gap-4 md:grid-cols-3">
      <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm">Creator workload</h2>
        {dashboard.membersByStatus.length ? <div className="space-y-3">
          {dashboard.membersByStatus.slice(0, 4).map((row) => {
            const count = row._count._all
            return <div key={row.status}>
              <div className="mb-1 flex justify-between text-xs"><span>{row.status.replaceAll('_', ' ').toLowerCase()}</span><span>{count} members</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-700" style={{ width: `${Math.min(100, count * 8)}%` }} /></div>
            </div>
          })}
        </div> : <p className="text-sm text-slate-500">No member workload data yet.</p>}
      </article>

      <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm">Club services</h2>
        <div className="space-y-2 text-xs">
          {clubAccess && <Link className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-blue-50" href="/creators-club"><span>Content jobs</span><strong>{dashboard.activeClubJobs}</strong></Link>}
          <Link className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-blue-50" href="/admin/funds"><span>School funds</span><strong>Open</strong></Link>
          <Link className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-blue-50" href="/admin/festivals"><span>Festivals</span><strong>View</strong></Link>
          <Link className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 hover:bg-blue-50" href="/admin/meetings"><span>Meetings</span><strong>View</strong></Link>
        </div>
      </article>

      <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm">Leaderboard</h2>
        <p className="text-xs text-slate-500">Creator rankings are available in the verified follower leaderboard.</p>
        <Link className="mt-3 inline-flex text-xs font-semibold text-blue-700 underline" href="/admin/creators">Open creator rankings</Link>
      </article>
    </section>

    <p className="text-[10px] text-slate-400">Signed in as {actor.name} · {settings.clubName}</p>
  </div>
}
