import Link from 'next/link'
import { ClubClientRequestForm } from '@/components/creators-club/job-forms'

export default function ClubJobRequestPage() {
  return <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
    <Link className="text-sm underline" href="/">Back to home</Link>
    <header className="space-y-2">
      <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">University of Eldoret Digital Content Creators Club</p>
      <h1>Request event coverage</h1>
      <p className="text-slate-600">Submit an event or content request for Club review. You need an active, consented account to submit.</p>
    </header>
    <ClubClientRequestForm />
  </div>
}
