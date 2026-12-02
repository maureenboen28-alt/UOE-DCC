import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { requireClubActor, ClubServiceError } from './service'
import { canViewAllClubJobs } from './rules'

export async function getClubAnalytics(period: 'month' | 'semester' | 'year' = 'month') {
  const { roles } = await requireClubActor()
  if (!canViewAllClubJobs(roles)) throw new ClubServiceError('Read-only analytics access is required.')
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const from = new Date(now)
  if (period === 'month') from.setDate(1)
  if (period === 'semester') { const month = from.getMonth(); from.setMonth(month < 6 ? 0 : 6, 1) }
  if (period === 'year') from.setMonth(0, 1)
  from.setHours(0, 0, 0, 0)
  const to = new Date(now.getTime() + 1)
  const range = { gte: from, lt: to }
  const inactivityCutoff = new Date(now.getTime() - 45 * 86400_000)
  const [jobCosts, requesterTotals, paidByCreator, incomeRows, deliveryRows, creators] = await Promise.all([
    prisma.clubJob.groupBy({ by: ['type'], where: { startsAt: range }, _sum: { budget: true }, _count: { _all: true }, orderBy: { _sum: { budget: 'desc' } } }),
    prisma.clubJob.groupBy({ by: ['requester'], where: { startsAt: range }, _sum: { budget: true }, _count: { _all: true }, orderBy: { _sum: { budget: 'desc' } }, take: 10 }),
    prisma.clubPayment.groupBy({ by: ['creatorId'], where: { status: 'PAID', paidAt: range }, _sum: { amount: true }, _count: { _all: true }, orderBy: { _sum: { amount: 'desc' } }, take: 500 }),
    prisma.$queryRaw<Array<{ month: Date; amount: bigint }>>(Prisma.sql`SELECT date_trunc('month', "receivedAt") AS month, SUM("amount")::bigint AS amount FROM "ClubIncomingPayment" WHERE "status" = 'MATCHED' AND "receivedAt" >= ${from} AND "receivedAt" < ${to} GROUP BY 1 ORDER BY 1`),
    prisma.clubJobAssignment.findMany({ where: { submittedAt: range }, orderBy: { submittedAt: 'desc' }, take: 5000, select: { creatorId: true, createdAt: true, submittedAt: true, status: true, job: { select: { type: true, deadline: true } } } }),
    prisma.clubCreator.findMany({ where: { status: 'ACTIVE' }, take: 500, orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'asc' }], select: { id: true, ratingAvg: true, user: { select: { name: true } }, assignments: { where: { submittedAt: { not: null } }, orderBy: { submittedAt: 'desc' }, take: 12, select: { createdAt: true, submittedAt: true, job: { select: { deadline: true } }, deliverables: { select: { qualityScore: true, timelinessScore: true, professionalismScore: true } } } } } }),
  ])
  const creatorIds = [...new Set(paidByCreator.map((row) => row.creatorId))]
  const creatorsById = await prisma.clubCreator.findMany({ where: { id: { in: creatorIds } }, select: { id: true, user: { select: { name: true } } } })
  const nameMap = new Map(creatorsById.map((item) => [item.id, item.user.name]))
  const payRows = paidByCreator.map((item) => ({ creator: nameMap.get(item.creatorId) || 'Creator', amount: item._sum.amount ?? 0, count: item._count._all }))
  const timeByCreator = new Map<string, number[]>()
  const onTimeByType = new Map<string, { count: number; onTime: number }>()
  for (const row of deliveryRows) {
    if (!row.submittedAt) continue
    const hours = Math.max(0, (row.submittedAt.getTime() - row.createdAt.getTime()) / 3_600_000)
    const durations = timeByCreator.get(row.creatorId) || []
    durations.push(hours); timeByCreator.set(row.creatorId, durations)
    const summary = onTimeByType.get(row.job.type) || { count: 0, onTime: 0 }
    summary.count++; if (row.submittedAt <= row.job.deadline) summary.onTime++
    onTimeByType.set(row.job.type, summary)
  }
  const creatorStats = creators.map((creator) => {
    const submitted = creator.assignments.flatMap((assignment) => assignment.submittedAt ? [{ assignment, score: assignment.deliverables.flatMap((d) => [d.qualityScore, d.timelinessScore, d.professionalismScore]).filter((score): score is number => score !== null) }] : [])
    const durations = submitted.map(({ assignment }) => Math.max(0, ((assignment.submittedAt as Date).getTime() - assignment.createdAt.getTime()) / 3_600_000))
    let streak = 0
    for (const { assignment } of submitted) { if ((assignment.submittedAt as Date) <= assignment.job.deadline) streak++; else break }
    const scores = submitted.flatMap(({ score }) => score)
    const avgScore = scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0
    const monthJobs = submitted.filter(({ assignment }) => assignment.submittedAt && assignment.submittedAt >= monthStart).length
    const badges = [durations.length >= 3 && durations.reduce((sum, value) => sum + value, 0) / durations.length <= 24 ? 'Fast Deliverer' : '', avgScore >= 4.8 && scores.length >= 3 ? '5-Star Shooter' : ''].filter(Boolean)
    return { id: creator.id, name: creator.user.name, rating: creator.ratingAvg, submitted: submitted.length, onTimeStreak: streak, avgHours: durations.length ? Math.round(durations.reduce((sum, value) => sum + value, 0) / durations.length) : null, monthJobs, badges, lastSubmittedAt: submitted[0]?.assignment.submittedAt ?? null }
  })
  const monthWinner = [...creatorStats].sort((a, b) => b.monthJobs - a.monthJobs || b.rating - a.rating)[0]
  const allActive = await prisma.clubCreator.count({ where: { status: 'ACTIVE' } })
  const inactive = creatorStats.filter((creator) => !creator.lastSubmittedAt || creator.lastSubmittedAt < inactivityCutoff)
  const utilization = creatorStats.map((creator) => ({ name: creator.name, jobs: deliveryRows.filter((row) => row.creatorId === creator.id).length }))
  const totalUtilized = utilization.reduce((sum, creator) => sum + creator.jobs, 0)
  return {
    period, jobCosts: jobCosts.map((item) => ({ type: item.type, cost: item._sum.budget ?? 0, jobs: item._count._all })),
    requesterTotals: requesterTotals.map((item) => ({ requester: item.requester, amount: item._sum.budget ?? 0, jobs: item._count._all })),
    paidByCreator: payRows, incomeTrend: incomeRows.map((item) => ({ month: item.month.toISOString().slice(0, 7), amount: Number(item.amount) })),
    avgDeliveryHours: deliveryRows.length ? Math.round(deliveryRows.reduce((sum, row) => sum + Math.max(0, ((row.submittedAt as Date).getTime() - row.createdAt.getTime()) / 3_600_000), 0) / deliveryRows.length) : null,
    onTimeByType: [...onTimeByType.entries()].map(([type, value]) => ({ type, ...value, rate: value.count ? Math.round(value.onTime / value.count * 100) : 0 })),
    leaderboard: [...creatorStats].sort((a, b) => b.rating - a.rating || b.onTimeStreak - a.onTimeStreak).slice(0, 10).map((item) => ({ ...item, creatorOfMonth: item.id === monthWinner?.id })),
    inactivity: inactive.map(({ id, name, lastSubmittedAt }) => ({ id, name, lastSubmittedAt })),
    utilization, activeCreators: allActive, deliveredJobs: totalUtilized,
  }
}
