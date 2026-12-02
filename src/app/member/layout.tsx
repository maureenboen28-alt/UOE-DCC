import type { ReactNode } from 'react'
import { pageUser } from '@/lib/page-access'
import { getClubSettings } from '@/modules/admin/settings-service'
import { creatorsClubRepository } from '@/modules/creators-club/repository'
import { canAccessCreatorsClub, clubRoleFromActor } from '@/modules/creators-club/rules'
import { WorkspaceSidebar } from '@/components/workspace/workspace-sidebar'
import type { WorkspaceNavigationSection } from '@/components/workspace/workspace-sidebar'

export default async function MemberLayout({ children }: { children: ReactNode }) {
  const user = await pageUser()
  const [settings, assignments] = await Promise.all([
    getClubSettings(),
    creatorsClubRepository.clubRoles(user.id),
  ])
  const clubRoles = clubRoleFromActor(user.role, assignments.map(({ role }) => role))
  const activeMember = user.member?.status === 'ACTIVE'
  const pendingMember = user.member?.status === 'PENDING_REGISTRATION'
  const sections: WorkspaceNavigationSection[] = [
    { title: 'MEMBER', links: [
      { label: 'Home', href: '/member' },
      ...(activeMember ? [
        { label: 'Attendance', href: '/member/attendance' }, { label: 'Attendance history', href: '/member/history' },
        { label: 'My statistics', href: '/member/stats' }, { label: 'Creator profile', href: '/member/creators' },
        { label: 'Productions', href: '/member/productions' }, { label: 'Meetings', href: '/member/meetings' },
        { label: 'Elections', href: '/member/elections' }, { label: 'Subscription fees', href: '/member/fees' },
        { label: 'Reimbursements', href: '/member/reimbursements' },
      ] : pendingMember ? [{ label: 'Subscription fees', href: '/member/fees' }] : []),
      ...(canAccessCreatorsClub(clubRoles) ? [{ label: 'Content Creators Club', href: '/creators-club' }] : []),
      ...(['COMMITTEE', 'SUPER_ADMIN'].includes(user.role) ? [{ label: 'Committee workspace', href: '/admin' }] : []),
    ] },
  ]

  return <div className="fixed inset-0 z-40 flex flex-col bg-[#f4f6fc] md:flex-row">
    <WorkspaceSidebar clubName={settings.clubName} subtitle="Member workspace" homeHref="/member" sections={sections} />
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-[1280px] px-4 py-5 sm:px-6 md:px-8 md:py-7">{children}</div>
    </div>
  </div>
}
