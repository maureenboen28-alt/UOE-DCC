import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireClubActor } from '@/modules/creators-club/service'
import { canManageClubJobs, canViewAllClubJobs } from '@/modules/creators-club/rules'
import { canEditClubDashboard } from '@/modules/creators-club/rules'
import { getClubDashboardConfig, getClubDashboardAnalytics } from '@/modules/creators-club/dashboard-service'
import { DashboardEditor } from '@/components/creators-club/dashboard-editor'
import type { ReactNode } from 'react'

function Panel({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-[#e5e9f3] bg-white p-4 sm:p-[18px] ${className}`}>
    <h2 className="mb-3 text-[15px] font-bold leading-5 text-[#19266b]">{title}</h2>
    {children}
  </section>
}

export default async function CreatorsClubPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { roles } = await requireClubActor()
  if (!canViewAllClubJobs(roles)) redirect('/creators-club/jobs')
  const params = await searchParams
  const period = params.period === 'month' || params.period === 'year' ? params.period : 'week'
  const canCreateJob = canManageClubJobs(roles)
  const [{ config, isSample }, stats] = await Promise.all([getClubDashboardConfig(), getClubDashboardAnalytics(period)])
  const metricValues = [String(stats.activeJobs), String(stats.reviews), `KES ${stats.dueAmount.toLocaleString()}`, `KES ${Math.max(0, stats.budgetAllocated - stats.budgetReserved).toLocaleString()}`]
  const metricNotes = [`${period} view`, `${stats.reviews} creator delivery${stats.reviews === 1 ? '' : 'ies'}`, `${stats.dueCreators} creators`, `KES ${stats.budgetReserved.toLocaleString()} committed`]
  const weekDays = ['MON', 'TUE', 'WED', 'THU', 'FRI']

  return <div className="space-y-5 text-[#182347] sm:space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="mb-1 text-[13px] text-slate-500">{config.labels.breadcrumb}</p>
        <h1 className="mb-0">{config.labels.title}</h1>
      </div>
      <div className="flex items-center gap-3 pb-0.5">
        <span className="rounded-full bg-[#fff1b8] px-3 py-1 text-[11px] font-semibold text-[#785a00]">{isSample ? config.labels.sampleBadge : config.labels.customBadge}</span>
        <form className="flex items-center gap-1"><label className="sr-only" htmlFor="dashboard-period">Dashboard period</label><select id="dashboard-period" name="period" defaultValue={period} className="rounded-lg border bg-white px-2 py-2 text-xs"><option value="week">This week</option><option value="month">This month</option><option value="year">This year</option></select><button className="rounded-lg border px-2 py-2 text-xs">Apply</button></form>
        {canEditClubDashboard(roles) && <DashboardEditor initialConfig={config} />}
        {canCreateJob && <Link href="/creators-club/jobs" className="inline-flex min-h-11 items-center rounded-xl bg-[#19266b] px-4 text-sm font-semibold text-white no-underline hover:bg-[#111c56]">{config.labels.newJobButton}</Link>}
      </div>
    </header>

    <section aria-label="Weekly key metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {config.metrics.map((metric, index) => <article key={metric.label} className="min-h-[101px] rounded-2xl border border-[#e5e9f3] bg-white px-[18px] py-4">
        <p className="text-xs text-slate-500">{metric.label}</p>
        <p className="mt-0.5 text-[28px] font-bold leading-8 tracking-[-0.03em] text-[#19266b]">{metricValues[index] ?? metric.value}</p>
        <p className="mt-0.5 text-xs text-slate-500">{metricNotes[index] ?? metric.note}</p>
      </article>)}
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
      <Panel title={config.labels.scheduleTitle} className="min-h-[228px]">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {weekDays.map((day, dayIndex) => {
            const events = stats.schedule.filter((job) => {
              const weekday = (job.startsAt.getUTCDay() + 6) % 7
              return weekday === dayIndex
            })
            return <div key={day} className="min-w-0">
            <p className="mb-1.5 text-xs font-semibold text-slate-500">{day}</p>
            <div className="space-y-1.5">
              {events.map((item) => <article key={item.title} className="min-h-[68px] rounded-xl bg-[#f2f4fa] px-2.5 py-2 text-[12px] leading-[1.25]">
                <p className="font-bold text-[#19266b]">{item.title}</p><p className="mt-0.5 text-slate-500">{item.type} · {item.venue}</p>
              </article>)}
              {!events.length && <p className="rounded-xl bg-[#f2f4fa] px-2.5 py-3 text-xs text-slate-400">No jobs</p>}
            </div>
          </div>})}
        </div>
      </Panel>

      <Panel title={config.labels.paymentsTitle} className="min-h-[228px]">
        <dl className="divide-y divide-[#edf0f6] text-[13px]">
          {config.payments.map(({ label }, index) => {
            const live = [stats.pipeline.PENDING ?? 0, stats.pipeline.PROCESSING ?? 0, stats.pipeline.PAID ?? 0, (stats.pipeline.FAILED ?? 0) + (stats.pipeline.DISPUTED ?? 0)]
            return <div key={label} className="flex min-h-[39px] items-center justify-between gap-3">
            <dt>{label}</dt><dd className="font-bold tabular-nums">{live[index] ?? 0}</dd>
          </div>})}
        </dl>
      </Panel>
    </section>

    {stats.atRisk.length > 0 && <section><Panel title="Jobs at risk · deadline within 48 hours"><ul className="divide-y">{stats.atRisk.map((job) => <li className="flex flex-wrap justify-between gap-3 py-2 text-sm" key={job.id}><Link className="font-semibold text-[#19266b] underline" href={`/creators-club/jobs/${job.id}`}>{job.referenceCode} · {job.title}</Link><span className="text-rose-700">Due {job.deadline.toLocaleString()}</span></li>)}</ul></Panel></section>}

    <section className="grid gap-4 lg:grid-cols-3">
      <Panel title={config.labels.workloadTitle} className="min-h-[219px]">
        <div className="space-y-2">
          {(stats.workload.length ? stats.workload : config.workload.map((item) => ({ name: item.name, jobs: 0 }))).map((creator) => <div key={creator.name}>
            <div className="mb-1 flex items-center justify-between text-[12px]"><span>{creator.name}</span><span className="text-slate-500">{creator.jobs} {creator.jobs === 1 ? 'job' : 'jobs'}</span></div>
            <div className="h-[7px] overflow-hidden rounded-full bg-[#e8ecf5]"><div className="h-full rounded-full bg-[#19266b]" style={{ width: `${Math.min(100, creator.jobs * 20)}%` }} /></div>
          </div>)}
        </div>
      </Panel>

      <Panel title={config.labels.budgetsTitle} className="min-h-[219px]">
        <div className="space-y-2">
          {config.budgets.map((budget) => <div key={budget.name}>
            <div className="mb-1 flex items-center justify-between text-[12px]"><span>{budget.name}</span><span className="text-slate-500">{budget.remaining} left</span></div>
            <div className="h-[7px] overflow-hidden rounded-full bg-[#e8ecf5]"><div className="h-full rounded-full bg-[#ffc400]" style={{ width: `${budget.progress}%` }} /></div>
          </div>)}
        </div>
      </Panel>

      <Panel title={config.labels.leaderboardTitle} className="min-h-[219px]">
        <ol className="divide-y divide-[#edf0f6] text-[13px]">
          {(stats.leaders.length ? stats.leaders : config.leaderboard.map((item) => ({ name: item.name, rating: 0 }))).map((creator, index) => <li key={creator.name} className="flex min-h-[39px] items-center justify-between gap-3">
            <span>{index + 1}. {creator.name}</span><span className="font-bold tabular-nums">{creator.rating.toFixed(1)} &#9733;</span>
          </li>)}
        </ol>
        <p className="mt-2 border-t border-[#edf0f6] pt-2 text-xs text-slate-500">Creator of the Month: {config.creatorOfMonth}</p>
      </Panel>
    </section>
  </div>
}
