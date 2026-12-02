import { CreatorOnboardingForm } from '@/components/creators-club/job-forms'
import { getClubCreatorManagementData } from '@/modules/creators-club/service'
import Link from 'next/link'

export default async function ClubCreatorsPage() {
  const { creators, candidates, roles } = await getClubCreatorManagementData()
  return <div className="space-y-6">
    <header><p className="text-sm font-semibold uppercase tracking-widest text-amber-700">Studio</p><h1>Creators</h1><p className="text-slate-600">Manage creator profiles, M-Pesa contacts, equipment and production skills.</p></header>
    <section className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-950">
      <p>To add a creator, first add or invite them under <Link className="font-semibold underline" href="/admin/members">Members</Link> and ensure their membership is active in the current season. Eligible members with an active account will appear in the form below.</p>
    </section>
    {candidates.length > 0 ? <CreatorOnboardingForm candidates={candidates} roles={roles} /> : <section className="card"><p>No eligible members need creator profiles. Add or activate a current-season member first, or check that existing members have an active user account.</p></section>}
    <section className="card space-y-4"><div><h2>Creator profiles</h2><p className="text-sm text-slate-600">{creators.length} profile(s)</p></div>
      {creators.length ? <div className="space-y-3">{creators.map((creator) => <article key={creator.id} className="rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{creator.user.name}</h3><p className="text-sm text-slate-600">{creator.user.email} · M-Pesa {creator.phone}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{creator.status}</span></div>
        <p className="mt-2 text-sm">Roles: {creator.roleLinks.map(({ role }) => role.name).join(', ') || 'None'}</p>
        <p className="text-sm text-slate-600">Equipment: {creator.equipmentOwned.join(', ') || 'Not listed'} · Rating {creator.ratingAvg.toFixed(1)}</p>
      </article>)}</div> : <p className="text-slate-600">No creators have been added yet.</p>}
    </section>
  </div>
}