import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { requireUser } from '@/lib/permissions'
import { getClubSettings } from '@/modules/admin/settings-service'
import { creatorsClubRepository } from '@/modules/creators-club/repository'
import { canAccessCreatorsClub, canManageClubJobs, canManageClubPayments, canViewAllClubJobs, clubRoleFromActor } from '@/modules/creators-club/rules'
import { WorkspaceSidebar } from '@/components/workspace/workspace-sidebar'
import type { WorkspaceNavigationSection } from '@/components/workspace/workspace-sidebar'

export default async function CreatorsClubLayout({ children }: { children: ReactNode }) {
  const user = await requireUser().catch(() => null)
  if (!user) redirect('/login')

  const [settings, assignments] = await Promise.all([
    getClubSettings(),
    creatorsClubRepository.clubRoles(user.id),
  ])
  const roles = clubRoleFromActor(user.role, assignments.map(({ role }) => role))
  const creator = roles.includes('CREATOR')
  const manager = canManageClubJobs(roles)
  const finance = canManageClubPayments(roles)
  const viewAll = canViewAllClubJobs(roles)
  if (!canAccessCreatorsClub(roles)) redirect('/forbidden')

  const sections: WorkspaceNavigationSection[] = [
    { title: 'STUDIO', links: [
      ...(viewAll ? [{ label: 'Dashboard', href: '/creators-club' }, { label: 'Analytics', href: '/creators-club/analytics' }] : []),
      ...(manager ? [{ label: 'Creators', href: '/creators-club/creators' }] : []),
      { label: 'Content jobs', href: '/creators-club/jobs' },
      ...(['COMMITTEE', 'SUPER_ADMIN'].includes(user.role) ? [{ label: 'Productions', href: '/admin/productions' }] : []),
    ] },
    { title: 'MONEY', links: [
      ...(finance ? [{ label: 'Payments', href: '/creators-club/payments' }, { label: 'Finance', href: '/creators-club/finance' }] : []),
      ...(manager ? [{ label: 'Equipment', href: '/creators-club/equipment' }] : []),
      ...(creator ? [{ label: 'Earnings statement', href: '/creators-club/my-statement' }, { label: 'Portfolio', href: '/creators-club/portfolio' }] : []),
      { label: 'Exports', href: '/creators-club/export' },
      ...(['COMMITTEE', 'SUPER_ADMIN'].includes(user.role) ? [
        { label: 'School funds', href: '/admin/funds' }, { label: 'Fees', href: '/admin/fees' },
      ] : []),
    ] },
    ...(['COMMITTEE', 'SUPER_ADMIN'].includes(user.role) ? [{ title: 'CLUB LIFE', links: [
      { label: 'Members', href: '/admin/members' }, { label: 'Rehearsals', href: '/admin/rehearsals' },
      { label: 'Meetings', href: '/admin/meetings' }, { label: 'Elections', href: '/admin/elections' },
      { label: 'Festivals', href: '/admin/festivals' }, { label: 'Attendance', href: '/admin/analytics' },
      { label: 'Absences', href: '/admin/absences' },
    ] }] : []),
    ...(['COMMITTEE', 'SUPER_ADMIN'].includes(user.role) ? [{ title: 'ADMIN', links: [
      { label: 'Audit log', href: '/admin/audit' },
      ... (user.role === 'SUPER_ADMIN' ? [
        { label: 'Team', href: '/admin/team' }, { label: 'Settings', href: '/admin/settings' },
        { label: 'Season rollover', href: '/admin/rollover' }, { label: 'Export all data', href: '/admin/export' },
      ] : []),
    ] }] : []),
  ]

  return <div className="fixed inset-0 z-40 flex flex-col bg-[#f4f6fc] md:flex-row">
    <WorkspaceSidebar clubName={settings.clubName} subtitle="Creators Club workspace" homeHref="/creators-club" sections={sections} />
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] px-4 py-5 sm:px-6 md:px-8 md:py-7">{children}</div>
    </div>
  </div>
}
