import type { ClubRole, UserRole } from '@prisma/client'

export type ClubActorRole = ClubRole | 'GLOBAL_COMMITTEE' | 'GLOBAL_ADMIN'

export function clubRoleFromActor(role: UserRole, assignments: ClubRole[]): ClubActorRole[] {
  const roles: ClubActorRole[] = [...assignments]
  if (role === 'COMMITTEE') roles.push('GLOBAL_COMMITTEE')
  if (role === 'SUPER_ADMIN') roles.push('GLOBAL_ADMIN')
  return roles
}

export function canManageClubJobs(actorRoles: ClubActorRole[]) {
  return actorRoles.some((role) => ['CHAIRPERSON', 'TEAM_LEAD', 'GLOBAL_ADMIN'].includes(role))
}

export function canManageClubPayments(actorRoles: ClubActorRole[]) {
  return actorRoles.some((role) => ['CHAIRPERSON', 'TREASURER', 'GLOBAL_ADMIN'].includes(role))
}

export function canReviewClubDeliverables(actorRoles: ClubActorRole[]) {
  return actorRoles.some((role) => ['CHAIRPERSON', 'TEAM_LEAD', 'GLOBAL_ADMIN'].includes(role))
}

export function canViewAllClubJobs(actorRoles: ClubActorRole[]) {
  return actorRoles.some((role) => ['CHAIRPERSON', 'TREASURER', 'TEAM_LEAD', 'VIEWER_AUDITOR', 'GLOBAL_ADMIN'].includes(role))
}

export function canAccessCreatorsClub(actorRoles: ClubActorRole[]) {
  return canViewAllClubJobs(actorRoles) || actorRoles.includes('CREATOR')
}

export function canEditClubDashboard(actorRoles: ClubActorRole[]) {
  return actorRoles.some((role) => role === 'CHAIRPERSON' || role === 'GLOBAL_ADMIN')
}

export function hasActiveCurrentSeasonMembership(member: {
  status: string
  seasonMemberships: Array<{ status: string; season: { isCurrent: boolean } }>
} | null | undefined) {
  return member?.status === 'ACTIVE' && member.seasonMemberships.some(
    ({ status, season }) => status === 'ACTIVE' && season.isCurrent,
  )
}
