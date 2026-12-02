import { pageUser } from '@/lib/page-access'
import { ReactNode } from 'react'
import { getClubSettings } from '@/modules/admin/settings-service'
import { AdminShell } from '@/components/admin/admin-shell'
import { creatorsClubRepository } from '@/modules/creators-club/repository'
import { canAccessCreatorsClub, clubRoleFromActor } from '@/modules/creators-club/rules'

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const actor = await pageUser('COMMITTEE')
  const [{ clubName }, assignments] = await Promise.all([
    getClubSettings(),
    creatorsClubRepository.clubRoles(actor.id),
  ])
  const roles = clubRoleFromActor(actor.role, assignments.map(({ role }) => role))
  return <AdminShell clubName={clubName} isSuperAdmin={actor.role === 'SUPER_ADMIN'} hasCreatorsClubAccess={canAccessCreatorsClub(roles)}>{children}</AdminShell>
}
