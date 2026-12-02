import 'server-only'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { ClubServiceError, requireClubActor } from './service'
import { canEditClubDashboard } from './rules'
import { clubDashboardConfigSchema, defaultClubDashboardConfig, type ClubDashboardConfig } from './dashboard-config'

const DASHBOARD_SETTING_KEY = 'creators-club-dashboard'

export async function getClubDashboardAnalytics(period: 'week' | 'month' | 'year' = 'week') {
  const now = new Date()
  const from = new Date(now)
  if (period === 'week') { const day = (from.getDay() + 6) % 7; from.setDate(from.getDate() - day); from.setHours(0, 0, 0, 0) }
  if (period === 'month') { from.setDate(1); from.setHours(0, 0, 0, 0) }
  if (period === 'year') { from.setMonth(0, 1); from.setHours(0, 0, 0, 0) }
  const until = new Date(from)
  if (period === 'week') until.setDate(until.getDate() + 7)
  if (period === 'month') until.setMonth(until.getMonth() + 1)
  if (period === 'year') until.setFullYear(until.getFullYear() + 1)
  const periodRange = { gte: from, lt: until }
  const riskHorizon = new Date(now.getTime() + 48 * 60 * 60_000)
  const [activeJobs, reviews, due, pipeline, workload, budgets, leaders, schedule, atRisk] = await Promise.all([
    prisma.clubJob.count({ where: { startsAt: periodRange, status: { notIn: ['PAID', 'CANCELLED'] } } }),
    prisma.clubJobAssignment.count({ where: { status: 'UNDER_REVIEW', job: { startsAt: periodRange } } }),
    prisma.clubJobAssignment.aggregate({ where: { status: 'APPROVED', job: { startsAt: periodRange } }, _sum: { agreedAmount: true }, _count: true }),
    prisma.clubPayment.groupBy({ by: ['status'], _count: { _all: true }, where: { initiatedAt: periodRange } }),
    prisma.clubCreator.findMany({ where: { status: 'ACTIVE' }, take: 4, orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'asc' }], include: { user: { select: { name: true } }, _count: { select: { assignments: { where: { createdAt: periodRange } } } } } }),
    prisma.clubBudget.aggregate({ _sum: { allocated: true, reserved: true }, where: { fiscalYear: now.getFullYear() } }),
    prisma.clubCreator.findMany({ where: { status: 'ACTIVE' }, take: 3, orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'asc' }], include: { user: { select: { name: true } } } }),
    prisma.clubJob.findMany({ where: { startsAt: periodRange, status: { notIn: ['PAID', 'CANCELLED'] } }, orderBy: { startsAt: 'asc' }, take: 10, select: { title: true, type: true, startsAt: true, venue: true } }),
    prisma.clubJob.findMany({ where: { deadline: { gte: now, lte: riskHorizon }, status: { in: ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'] }, assignments: { none: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PAID'] } } } }, orderBy: { deadline: 'asc' }, take: 10, select: { id: true, title: true, referenceCode: true, deadline: true } }),
  ])
  return {
    activeJobs, reviews, dueAmount: due._sum.agreedAmount ?? 0, dueCreators: due._count,
    pipeline: Object.fromEntries(pipeline.map((item) => [item.status, item._count._all])),
    workload: workload.map((item) => ({ name: item.user.name, jobs: item._count.assignments })),
    budgetAllocated: budgets._sum.allocated ?? 0, budgetReserved: budgets._sum.reserved ?? 0,
    leaders: leaders.map((item) => ({ name: item.user.name, rating: item.ratingAvg })),
    schedule, atRisk,
  }
}

export async function getClubDashboardConfig() {
  const setting = await prisma.setting.findUnique({ where: { key: DASHBOARD_SETTING_KEY }, select: { value: true } })
  if (!setting) return { config: defaultClubDashboardConfig, isSample: true }
  const result = clubDashboardConfigSchema.safeParse(setting.value)
  return result.success ? { config: result.data, isSample: false } : { config: defaultClubDashboardConfig, isSample: true }
}

export async function saveClubDashboardConfig(config: ClubDashboardConfig) {
  const { actor, roles } = await requireClubActor()
  if (!canEditClubDashboard(roles)) throw new ClubServiceError('Only the Chairperson or Super Admin can edit this dashboard.')

  const value = config as Prisma.InputJsonValue
  await prisma.$transaction(async (tx) => {
    const before = await tx.setting.findUnique({ where: { key: DASHBOARD_SETTING_KEY }, select: { value: true } })
    await tx.setting.upsert({
      where: { key: DASHBOARD_SETTING_KEY },
      create: { key: DASHBOARD_SETTING_KEY, value },
      update: { value },
    })
    await tx.clubAuditLog.create({
      data: {
        actorId: actor.id,
        action: 'club_dashboard_updated',
        entity: 'Setting',
        entityId: DASHBOARD_SETTING_KEY,
        before: before?.value ?? Prisma.JsonNull,
        after: value,
      },
    })
  })
  return config
}
