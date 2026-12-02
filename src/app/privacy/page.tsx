export const metadata = { title: 'Privacy' }

import { getClubSettings } from '@/modules/admin/settings-service'

export default async function PrivacyPage() {
  const { clubName } = await getClubSettings()
  return <article className="mx-auto max-w-3xl space-y-6 px-5 py-10 sm:px-8 sm:py-16">
    <h1>Privacy</h1>
    <p className="text-slate-700">{clubName} keeps a members-only system to run club activities, develop creators, manage events, and account for club funds.</p>
    <section className="space-y-2"><h2 className="text-xl font-semibold">What we collect and why</h2><p className="text-slate-700">We keep your name, phone number, email and student registration number, plus any emergency contact details or notes you give us. We use these to maintain the membership register and contact members about club activities.</p><p className="text-slate-700">We also keep login and access records, rehearsal attendance and absence reasons, and fee records such as amount, payment type, date, status and receipt reference. These records help us secure accounts, review attendance and manage club finances.</p></section>
    <p className="text-slate-700">Creator profiles may include skills, availability, portfolio links, public social-account handles and member-submitted follower counts. Committee verifiers can record verification status and date. The in-app leaderboard is visible only to signed-in club members and authorized staff; a combined follower count is not unique audience reach.</p>
    <p className="text-slate-700">Applications, assignment scopes, deliverables, decisions, compensation, and project-fund records are used to administer club opportunities and finances. Member application and compensation details are restricted to the member concerned and authorized staff.</p>
    <section className="space-y-2"><h2 className="text-xl font-semibold">Who can see it and payments</h2><p className="text-slate-700">Committee members can see records needed to run the club; finance and account permissions are restricted by role. Members can see their own account, applications, assignments, payments, and attendance, plus the member-only creator leaderboard. Super Admins can manage accounts and settings.</p><p className="text-slate-700">When online M-Pesa registration payments are enabled, the member’s phone number, amount, and transaction details are sent to Safaricom to request payment. Credentials are kept server-side. The app records a payment as successful only after validating provider confirmation. If the integration is not configured, online payment is unavailable. The app does not use this registration flow to pay creators or reimburse members.</p></section>
    <section className="space-y-2"><h2 className="text-xl font-semibold">Corrections or deletion</h2><p className="text-slate-700">Ask a club committee member to correct your details or discuss deleting your account. Some payment and audit records may need to remain in the club register for accurate financial and security records.</p></section>
  </article>
}
