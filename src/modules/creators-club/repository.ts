import { prisma } from '@/lib/db'
import { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'

export const creatorsClubRepository = {
  transaction: <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) => prisma.$transaction(work),
  clubRoles: (userId: string) => prisma.clubRoleAssignment.findMany({ where: { userId }, select: { role: true } }),
  roles: () => prisma.clubJobRole.findMany({ orderBy: { name: 'asc' } }),
  role: (id: string) => prisma.clubJobRole.findUnique({ where: { id } }),
  creators: () => prisma.clubCreator.findMany({
    where: { status: 'ACTIVE' },
    include: { user: { select: { id: true, name: true, email: true } }, roleLinks: { include: { role: true } } },
    orderBy: [{ ratingAvg: 'desc' }, { user: { name: 'asc' } }],
  }),
  creatorCandidates: () => prisma.user.findMany({
    where: {
      isActive: true,
      clubCreator: null,
      member: { status: 'ACTIVE', seasonMemberships: { some: { status: 'ACTIVE', season: { isCurrent: true } } } },
    },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
    take: 200,
  }),
  creatorCandidateForProfile: (tx: Prisma.TransactionClient, userId: string) => tx.user.findFirst({
    where: { id: userId, isActive: true, clubCreator: null },
    select: {
      id: true,
      member: { select: {
        status: true,
        seasonMemberships: { select: { status: true, season: { select: { isCurrent: true } } } },
      } },
    },
  }),
  committeeDashboardJobs: () => prisma.clubJob.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 8,
    select: {
      id: true, title: true, referenceCode: true, budget: true, status: true,
      assignments: {
        where: { status: { notIn: ['DECLINED', 'CANCELLED'] } },
        select: {
          id: true, agreedAmount: true, status: true,
          creator: { select: { user: { select: { name: true } } } },
          role: { select: { name: true } },
        },
      },
    },
  }),
  allCreators: () => prisma.clubCreator.findMany({
    include: { user: { select: { id: true, name: true, email: true } }, roleLinks: { include: { role: true } } },
    orderBy: [{ status: 'asc' }, { user: { name: 'asc' } }],
  }),
  creatorByUser: (userId: string) => prisma.clubCreator.findUnique({ where: { userId } }),
  creatorWithRolesByUser: (userId: string) => prisma.clubCreator.findUnique({ where: { userId }, include: { roleLinks: { include: { role: true } } } }),
  creatorById: (id: string) => prisma.clubCreator.findUnique({ where: { id }, select: { id: true, status: true, userId: true, phone: true, smsOptIn: true } }),
  creatorHasRole: async (creatorId: string, roleId: string) => Boolean(await prisma.clubCreatorRole.findUnique({ where: { creatorId_roleId: { creatorId, roleId } }, select: { id: true } })),
  jobs: (status?: 'PENDING_APPROVAL' | 'OPEN' | 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'PAID' | 'CANCELLED', creatorId?: string, page = 1) => prisma.clubJob.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(creatorId ? { OR: [{ status: 'OPEN' }, { assignments: { some: { creatorId } } }] } : {}),
    },
    include: { assignments: {
      where: creatorId ? { creatorId } : undefined,
      include: { creator: { include: { user: true } }, role: true, deliverables: true, payments: true },
    } },
    orderBy: [{ startsAt: 'asc' }],
    skip: (page - 1) * 20,
    take: 20,
  }),
  job: (id: string, creatorId?: string) => prisma.clubJob.findFirst({
    where: { id, ...(creatorId ? { OR: [{ status: 'OPEN' }, { assignments: { some: { creatorId } } }] } : {}) },
    include: { assignments: {
      where: creatorId ? { creatorId } : undefined,
      include: { creator: { include: { user: true } }, role: true, deliverables: true, payments: true },
    } },
  }),
  assignment: (id: string) => prisma.clubJobAssignment.findUnique({
    where: { id },
    include: { job: true, creator: true, deliverables: true },
  }),
  assignmentForCreator: (id: string, creatorId: string) => prisma.clubJobAssignment.findFirst({
    where: { id, creatorId },
    include: { job: true, creator: true, deliverables: true },
  }),
  createJob: (tx: Prisma.TransactionClient, data: Omit<Prisma.ClubJobUncheckedCreateInput, 'id' | 'referenceCode'>) => {
    const id = randomUUID()
    return tx.clubJob.create({ data: { ...data, id, referenceCode: `CC-${id.slice(-8).toUpperCase()}` } })
  },
  updateJob: (tx: Prisma.TransactionClient, id: string, data: Prisma.ClubJobUncheckedUpdateInput) => tx.clubJob.update({ where: { id }, data }),
  createAssignment: (tx: Prisma.TransactionClient, data: Prisma.ClubJobAssignmentUncheckedCreateInput) => tx.clubJobAssignment.create({ data }),
  updateAssignment: (tx: Prisma.TransactionClient, id: string, data: Prisma.ClubJobAssignmentUncheckedUpdateInput) => tx.clubJobAssignment.update({ where: { id }, data }),
  createDeliverable: (tx: Prisma.TransactionClient, data: Prisma.ClubDeliverableUncheckedCreateInput) => tx.clubDeliverable.create({ data }),
  updateDeliverable: (tx: Prisma.TransactionClient, id: string, data: Prisma.ClubDeliverableUncheckedUpdateInput) => tx.clubDeliverable.update({ where: { id }, data }),
  createPayment: (tx: Prisma.TransactionClient, data: Prisma.ClubPaymentUncheckedCreateInput) => tx.clubPayment.create({ data }),
  audit: (tx: Prisma.TransactionClient, data: Prisma.ClubAuditLogUncheckedCreateInput) => tx.clubAuditLog.create({ data }),
  notifyUser: (tx: Prisma.TransactionClient, data: { userId: string; title: string; message: string }) => tx.$executeRaw(Prisma.sql`
    INSERT INTO "ClubNotification" ("id", "userId", "title", "message")
    VALUES (${randomUUID()}, ${data.userId}, ${data.title}, ${data.message})
  `),
  notifications: (userId: string) => prisma.$queryRaw<Array<{ id: string; title: string; message: string; status: string; createdAt: Date }>>(Prisma.sql`
    SELECT "id", "title", "message", "status", "createdAt"
    FROM "ClubNotification" WHERE "userId" = ${userId}
    ORDER BY "createdAt" DESC LIMIT 10
  `),
  conflict: (creatorId: string, startsAt: Date, deadline: Date) => prisma.clubJobAssignment.findMany({
    where: {
      creatorId,
      status: { notIn: ['DECLINED', 'CANCELLED'] },
      job: { startsAt: { lte: deadline }, deadline: { gte: startsAt }, status: { not: 'CANCELLED' } },
    },
    include: { job: { select: { id: true, title: true, startsAt: true, deadline: true } } },
  }),
  recentJobCount: (creatorId: string, since: Date) => prisma.clubJobAssignment.count({
    where: { creatorId, createdAt: { gte: since } },
  }),
}
