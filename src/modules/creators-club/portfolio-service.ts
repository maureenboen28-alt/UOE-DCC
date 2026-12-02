import 'server-only'
import { prisma } from '@/lib/db'
import { ClubServiceError, requireClubActor } from './service'

export async function getClubPortfolioWorkspace() {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) throw new ClubServiceError('Creator access is required.')
  const [profile, publicCreators] = await Promise.all([
    prisma.clubCreator.findUnique({ where: { userId: actor.id }, select: { id: true, bio: true, portfolioUrl: true, publicProfile: true, smsOptIn: true } }),
    prisma.clubCreator.findMany({ where: { publicProfile: true, status: 'ACTIVE' }, take: 50, orderBy: { ratingAvg: 'desc' }, select: { bio: true, portfolioUrl: true, user: { select: { name: true } } } }),
  ])
  return { profile, publicCreators }
}

export async function updateClubPortfolio(input: { bio: string; portfolioUrl: string; publicProfile: boolean; smsOptIn: boolean }) {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) throw new ClubServiceError('Creator access is required.')
  if (input.bio.length > 500 || (input.portfolioUrl && !/^https:\/\//i.test(input.portfolioUrl))) throw new ClubServiceError('Bio must be under 500 characters and portfolio link must use HTTPS.')
  const profile = await prisma.clubCreator.findUnique({ where: { userId: actor.id }, select: { id: true, publicProfile: true, smsOptIn: true } })
  if (!profile) throw new ClubServiceError('Creator profile not found.')
  return prisma.$transaction(async (tx) => {
    const updated = await tx.clubCreator.update({ where: { id: profile.id }, data: { bio: input.bio.trim() || null, portfolioUrl: input.portfolioUrl || null, publicProfile: input.publicProfile, smsOptIn: input.smsOptIn } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: 'club_portfolio_updated', entity: 'ClubCreator', entityId: profile.id, before: { publicProfile: profile.publicProfile, smsOptIn: profile.smsOptIn }, after: { publicProfile: updated.publicProfile, smsOptIn: updated.smsOptIn, hasPortfolio: Boolean(updated.portfolioUrl), hasBio: Boolean(updated.bio) } } })
    return updated
  })
}
