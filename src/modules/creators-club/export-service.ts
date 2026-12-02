import 'server-only'
import { prisma } from '@/lib/db'
import { requireClubActor, ClubServiceError } from './service'
import { canManageClubJobs, canManageClubPayments, canViewAllClubJobs } from './rules'

export const clubExportTables = ['creators', 'roles', 'jobs', 'assignments', 'deliverables', 'payments', 'incoming-payments', 'budgets', 'allocations', 'expenses', 'disbursements', 'equipment', 'equipment-logs', 'audit', 'notifications'] as const
export type ClubExportTable = (typeof clubExportTables)[number]

export async function getClubExportRows(table: ClubExportTable, page: number, pageSize: number) {
  const { actor, roles } = await requireClubActor()
  const skip = (page - 1) * pageSize
  const allJobs = canViewAllClubJobs(roles)
  const finance = canManageClubPayments(roles)
  const admin = canManageClubJobs(roles)
  const creator = await prisma.clubCreator.findUnique({ where: { userId: actor.id }, select: { id: true } })
  const own = creator?.id
  let rows: unknown[]
  switch (table) {
    case 'creators':
      if (!admin && !own) throw new ClubServiceError('Creator export access is required.')
      rows = await prisma.clubCreator.findMany({ where: admin ? {} : { id: own }, orderBy: { createdAt: 'desc' }, skip, take: pageSize, include: { user: { select: { name: true, email: true } }, roleLinks: { include: { role: { select: { name: true } } } } } }); break
    case 'roles':
      rows = await prisma.clubJobRole.findMany({ orderBy: { name: 'asc' }, skip, take: pageSize }); break
    case 'jobs':
      rows = await prisma.clubJob.findMany({ where: allJobs ? {} : { OR: [{ status: 'OPEN' }, ...(own ? [{ assignments: { some: { creatorId: own } } }] : [])] }, orderBy: { createdAt: 'desc' }, skip, take: pageSize }); break
    case 'assignments':
      if (!allJobs && !own) throw new ClubServiceError('Assignment export access is required.')
      rows = await prisma.clubJobAssignment.findMany({ where: allJobs ? {} : { creatorId: own }, orderBy: { createdAt: 'desc' }, skip, take: pageSize, include: { job: { select: { referenceCode: true, title: true } }, role: { select: { name: true } }, creator: { include: { user: { select: { name: true } } } } } }); break
    case 'deliverables':
      if (!allJobs && !own) throw new ClubServiceError('Delivery export access is required.')
      rows = await prisma.clubDeliverable.findMany({ where: allJobs ? {} : { assignment: { creatorId: own } }, orderBy: { submittedAt: 'desc' }, skip, take: pageSize }); break
    case 'payments':
      if (!finance && !own) throw new ClubServiceError('Finance or creator access is required.')
      rows = await prisma.clubPayment.findMany({ where: finance ? {} : { creatorId: own }, orderBy: { initiatedAt: 'desc' }, skip, take: pageSize }); break
    case 'incoming-payments':
      if (!finance) throw new ClubServiceError('Finance export access is required.')
      rows = await prisma.clubIncomingPayment.findMany({ orderBy: { receivedAt: 'desc' }, skip, take: pageSize }); break
    case 'budgets':
      if (!finance) throw new ClubServiceError('Finance export access is required.')
      rows = await prisma.clubBudget.findMany({ orderBy: { fiscalYear: 'desc' }, skip, take: pageSize }); break
    case 'allocations':
      if (!finance) throw new ClubServiceError('Finance export access is required.')
      rows = await prisma.clubBudgetAllocation.findMany({ orderBy: { createdAt: 'desc' }, skip, take: pageSize }); break
    case 'expenses':
      if (!finance) throw new ClubServiceError('Finance export access is required.')
      rows = await prisma.clubExpense.findMany({ orderBy: { createdAt: 'desc' }, skip, take: pageSize }); break
    case 'disbursements':
      if (!finance) throw new ClubServiceError('Finance export access is required.')
      rows = await prisma.clubSchoolDisbursement.findMany({ orderBy: { receivedAt: 'desc' }, skip, take: pageSize }); break
    case 'equipment':
      if (!admin) throw new ClubServiceError('Equipment export access is required.')
      rows = await prisma.clubEquipment.findMany({ orderBy: { name: 'asc' }, skip, take: pageSize }); break
    case 'equipment-logs':
      if (!admin) throw new ClubServiceError('Equipment export access is required.')
      rows = await prisma.clubEquipmentLog.findMany({ orderBy: { occurredAt: 'desc' }, skip, take: pageSize }); break
    case 'audit':
      if (!allJobs) throw new ClubServiceError('Auditor or committee access is required.')
      rows = await prisma.clubAuditLog.findMany({ orderBy: { createdAt: 'desc' }, skip, take: pageSize }); break
    case 'notifications':
      rows = await prisma.clubNotification.findMany({ where: { userId: actor.id }, orderBy: { createdAt: 'desc' }, skip, take: pageSize }); break
  }
  return rows as Record<string, unknown>[]
}
