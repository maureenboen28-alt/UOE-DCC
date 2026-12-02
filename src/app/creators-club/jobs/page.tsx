import { formatKES } from '@/lib/money'
import { formatNairobiDate } from '@/lib/dates'
import { ClubJobCreateForm, AssignClubCreatorForm, ApproveClubRequestForm, DuplicateClubJobForm, EditClubJobForm, OpenJobAcceptForm, SmartCreatorSuggestions } from '@/components/creators-club/job-forms'
import { getClubWorkspace } from '@/modules/creators-club/service'
import { canManageClubJobs } from '@/modules/creators-club/rules'
import Link from 'next/link'

export default async function CreatorsClubPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  const params = await searchParams
  const requestedPage = Number(params.page || 1)
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const workspace = await getClubWorkspace(params.status, page)
  const canManage = canManageClubJobs(workspace.actorRoles)

  return <div className="space-y-6">
    <header className="space-y-2">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Content Creators Club</p>
      <h1>Jobs, assignments, and delivery</h1>
      <p className="text-slate-600">Assign club creators, track production work, review deliveries, and record approved payments.</p>
    </header>

    {canManage && <ClubJobCreateForm />}

    {workspace.notifications.length > 0 && <section className="card space-y-3" aria-label="Notifications">
      <h2>Notifications</h2>
      <ul className="space-y-2">{workspace.notifications.map((notification) => <li key={notification.id} className="rounded-lg border border-slate-100 p-3">
        <p className="font-semibold">{notification.title}</p>
        <p className="text-sm text-slate-600">{notification.message}</p>
      </li>)}</ul>
    </section>}

    <section className="card space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2>Job board</h2><p className="text-sm text-slate-600">Open, active, review, and completed jobs.</p></div>
        <form method="get" className="flex gap-2">
          <select className="input" name="status" defaultValue={params.status ?? ''} aria-label="Filter jobs">
            <option value="">All statuses</option>
            {['PENDING_APPROVAL','OPEN','ASSIGNED','ACCEPTED','IN_PROGRESS','SUBMITTED','UNDER_REVIEW','APPROVED','PAID','CANCELLED'].map((status) => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}
          </select>
          <button className="btn-secondary" type="submit">Filter</button>
        </form>
      </div>
      {workspace.jobs.length ? <div className="grid gap-4 lg:grid-cols-2">
        {workspace.jobs.map((job) => <article className="rounded-xl border border-slate-200 p-4" key={job.id}>
          <div className="flex items-start justify-between gap-3">
            <div><h3>{job.title}</h3><p className="text-sm text-slate-600">{job.type} · {job.requester}</p></div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{job.status.replaceAll('_',' ')}</span>
          </div>
          <p className="mt-2 text-sm">{job.venue}</p>
          <p className="text-sm text-slate-600">{formatNairobiDate(job.startsAt)} · Deadline {formatNairobiDate(job.deadline)} · Budget {formatKES(job.budget)}</p>
          {job.assignments.length > 0 ? <ul className="mt-2 space-y-1 text-sm">
            {job.assignments.map((assignment) => <li key={assignment.id}>
              <strong>{assignment.creator.user.name}</strong> · {assignment.role.name} · {formatKES(assignment.agreedAmount)} agreed · {assignment.status.replaceAll('_', ' ').toLowerCase()}
            </li>)}
          </ul> : <p className="mt-2 text-sm text-slate-500">No creator assigned yet.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className="btn-secondary" href={`/creators-club/jobs/${job.id}`}>Open job</Link>
          </div>
          {canManage && <div className="mt-4 space-y-3">
            <EditClubJobForm job={job} />
            {String(job.status) === 'PENDING_APPROVAL' ? <ApproveClubRequestForm jobId={job.id} /> : <>
              <AssignClubCreatorForm jobId={job.id} creators={workspace.creators} roles={workspace.roles} />
              <SmartCreatorSuggestions jobId={job.id} roles={workspace.roles} />
              <DuplicateClubJobForm jobId={job.id} />
            </>}
          </div>}
          {!canManage && workspace.actorRoles.includes('CREATOR') && job.status === 'OPEN' &&
            <div className="mt-4"><OpenJobAcceptForm jobId={job.id} roles={workspace.roles} /></div>}
        </article>)}
      </div> : <p className="text-slate-600">No jobs match this view.</p>}
      <nav aria-label="Job board pages" className="flex items-center justify-between border-t pt-3 text-sm">{page > 1 ? <Link className="underline" href={`/creators-club/jobs?${params.status ? `status=${encodeURIComponent(params.status)}&` : ''}page=${page - 1}`}>Previous jobs</Link> : <span/>}<span>Page {page}</span>{workspace.hasNextJobsPage ? <Link className="underline" href={`/creators-club/jobs?${params.status ? `status=${encodeURIComponent(params.status)}&` : ''}page=${page + 1}`}>More jobs</Link> : <span/>}</nav>
    </section>

    {workspace.creator && <section className="card space-y-3">
      <h2>My assignments</h2>
      {workspace.ownJobs.length ? <ul className="space-y-3">{workspace.ownJobs.map((job) =>
        <li className="rounded-lg border border-slate-100 p-4" key={job.id}>
          <Link className="font-semibold underline" href={`/creators-club/jobs/${job.id}`}>{job.title}</Link>
          <p className="text-sm text-slate-600">{job.type} · {formatNairobiDate(job.startsAt)} · {job.status.replaceAll('_',' ')}</p>
        </li>,
      )}</ul> : <p className="text-slate-600">You have no club assignments yet.</p>}
    </section>}
  </div>
}
