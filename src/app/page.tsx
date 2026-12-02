import Link from 'next/link'
import { getClubSettings } from '@/modules/admin/settings-service'
export default async function HomePage() {
  const { clubName } = await getClubSettings()
  return <section className="card mx-auto my-10 w-[calc(100%-2rem)] max-w-3xl space-y-6"><p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">Welcome to the club</p><h1>Creators. Events.<br />Opportunity.</h1><p className="max-w-lg text-lg text-slate-600">Your place in {clubName} starts here. Sign in to access member opportunities and club services.</p><Link className="btn-primary" href="/login">Member sign in</Link><p className="text-sm text-slate-500">Membership is by invitation. To join or get help signing in, contact the committee.</p></section>
}
