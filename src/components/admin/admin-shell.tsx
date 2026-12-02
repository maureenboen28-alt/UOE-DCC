import type { ReactNode } from 'react'
import { WorkspaceSidebar } from '@/components/workspace/workspace-sidebar'
import type { WorkspaceNavigationSection } from '@/components/workspace/workspace-sidebar'

const coreSections: WorkspaceNavigationSection[] = [
  { title: 'STUDIO', links: [
    { label: 'Dashboard', href: '/admin' },
    { label: 'Creator profiles', href: '/admin/creators' },
    { label: 'Productions', href: '/admin/productions' },
  ] },
  { title: 'MONEY', links: [
    { label: 'Payments', href: '/admin/payments' },
    { label: 'Finance', href: '/admin/finance' },
    { label: 'School funds', href: '/admin/funds' },
    { label: 'Fees', href: '/admin/fees' },
  ] },
  { title: 'CLUB LIFE', links: [
    { label: 'Members', href: '/admin/members' },
    { label: 'Rehearsals', href: '/admin/rehearsals' },
    { label: 'Meetings', href: '/admin/meetings' },
    { label: 'Elections', href: '/admin/elections' },
    { label: 'Festivals', href: '/admin/festivals' },
    { label: 'Attendance', href: '/admin/analytics' },
    { label: 'Absences', href: '/admin/absences' },
  ] },
]

export function AdminShell({ children, clubName, isSuperAdmin, hasCreatorsClubAccess }: {
  children: ReactNode
  clubName: string
  isSuperAdmin: boolean
  hasCreatorsClubAccess: boolean
}) {
  const sections: WorkspaceNavigationSection[] = coreSections.map((section) => ({ ...section, links: [...section.links] }))
  if (hasCreatorsClubAccess) sections[0].links.push({ label: 'Content jobs', href: '/creators-club' })
  sections.push(isSuperAdmin
    ? { title: 'ADMIN', links: [
      { label: 'Audit log', href: '/admin/audit' },
      { label: 'Team', href: '/admin/team' },
      { label: 'Settings', href: '/admin/settings' },
      { label: 'Season rollover', href: '/admin/rollover' },
      { label: 'Export all data', href: '/admin/export' },
    ] }
    : { links: [{ label: 'Audit log', href: '/admin/audit' }] })

  return <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#f4f6fc] md:flex-row">
    <WorkspaceSidebar clubName={clubName} subtitle="Committee workspace" homeHref="/admin" sections={sections} />
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto min-h-full w-full max-w-[1280px] px-4 py-5 sm:px-6 md:px-8 md:py-7">{children}</div>
    </div>
  </div>
}
