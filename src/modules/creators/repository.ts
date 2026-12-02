import 'server-only'
import type { CreatorApplicationStatus, CreatorAssignmentStatus, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'

type Transaction = Prisma.TransactionClient

export const creatorsRepository = {
  transaction: <T>(work: (tx: Transaction) => Promise<T>) => prisma.$transaction(work),
  activeCurrentMember: (tx: Transaction, memberId: string) => tx.member.findFirst({
    where: {
      id: memberId,
      status: 'ACTIVE',
      seasonMemberships: { some: { status: 'ACTIVE', season: { isCurrent: true } } },
    },
    select: { id: true, fullName: true },
  }),
  listCurrentMembers: () => prisma.member.findMany({
    where: {
      status: 'ACTIVE',
      seasonMemberships: { some: { status: 'ACTIVE', season: { isCurrent: true } } },
    },
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      fullName: true,
      creatorProfile: {
        select: {
          bio: true, skills: true, availability: true, portfolioUrl: true,
          socialAccounts: {
            select: {
              platform: true, handle: true, submittedFollowerCount: true,
              verifiedFollowerCount: true, verificationStatus: true, verifiedAt: true,
              verificationNote: true,
            },
          },
        },
      },
    },
  }),
  upsertProfile: (tx: Transaction, memberId: string, data: {
    bio: string | null; skills: string[]; availability: string | null; portfolioUrl: string | null
  }) => tx.creatorProfile.upsert({
    where: { memberId },
    update: data,
    create: { memberId, ...data },
  }),
  profileByMember: (tx: Transaction, memberId: string) => tx.creatorProfile.findUnique({
    where: { memberId },
    select: { id: true },
  }),
  ensureProfile: (tx: Transaction, memberId: string) => tx.creatorProfile.upsert({
    where: { memberId },
    update: {},
    create: { memberId, bio: null, skills: [], availability: null, portfolioUrl: null },
    select: { id: true },
  }),
  opportunityScope: (tx: Transaction, productionId: string, festivalId: string, fundAllocationId: string) => Promise.all([
    productionId ? tx.production.findUnique({ where: { id: productionId }, select: { id: true } }) : Promise.resolve(null),
    festivalId ? tx.festival.findUnique({ where: { id: festivalId }, select: { id: true } }) : Promise.resolve(null),
    fundAllocationId ? tx.universityFundAllocation.findUnique({
      where: { id: fundAllocationId }, select: { id: true, status: true, productionId: true, festivalId: true },
    }) : Promise.resolve(null),
  ]),
  upsertFollowerAccount: (tx: Transaction, profileId: string, data: {
    platform: 'INSTAGRAM' | 'TIKTOK' | 'YOUTUBE' | 'FACEBOOK' | 'X' | 'LINKEDIN' | 'OTHER'
    handle: string; submittedFollowerCount: number; evidenceUrl: string | null
  }) => tx.creatorFollowerAccount.upsert({
    where: { profileId_platform: { profileId, platform: data.platform } },
    update: {
      handle: data.handle, submittedFollowerCount: data.submittedFollowerCount,
      evidenceUrl: data.evidenceUrl, verificationStatus: 'UNVERIFIED',
      verifiedFollowerCount: null, verifiedById: null, verifiedAt: null, verificationNote: null,
    },
    create: { profileId, ...data },
  }),
  followerAccount: (tx: Transaction, id: string) => tx.creatorFollowerAccount.findUnique({
    where: { id },
    select: { id: true, submittedFollowerCount: true, verificationStatus: true },
  }),
  updateFollowerVerification: (tx: Transaction, id: string, input: {
    status: 'VERIFIED' | 'REJECTED'; verifiedById: string; verifiedAt: Date; verifiedFollowerCount: number | null; note: string | null
  }) => tx.creatorFollowerAccount.update({
    where: { id },
    data: {
      verificationStatus: input.status,
      verifiedFollowerCount: input.verifiedFollowerCount,
      verifiedById: input.verifiedById,
      verifiedAt: input.verifiedAt,
      verificationNote: input.note,
    },
  }),
  listOpenOpportunities: (memberId: string) => prisma.creatorOpportunity.findMany({
    where: { status: 'OPEN', deadline: { gte: new Date() } },
    orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
    take: 100,
    include: {
      production: { select: { id: true, title: true } },
      festival: { select: { id: true, name: true } },
      applications: { where: { memberId }, select: { id: true, status: true } },
    },
  }),
  listMyApplications: (memberId: string) => prisma.creatorApplication.findMany({
    where: { memberId },
    orderBy: [{ submittedAt: 'desc' }],
    take: 100,
    include: {
      opportunity: { select: { id: true, title: true, projectName: true, deadline: true } },
      assignment: {
        select: {
          id: true, scope: true, deliverables: true, agreedFee: true, dueAt: true, status: true,
          compensationStatus: true, deliverableUrl: true, reviewNote: true,
        },
      },
    },
  }),
  listAdminOpportunities: () => prisma.creatorOpportunity.findMany({
    orderBy: [{ createdAt: 'desc' }],
    take: 100,
    include: {
      production: { select: { title: true } },
      festival: { select: { name: true } },
      applications: {
        orderBy: [{ submittedAt: 'asc' }],
        include: {
          member: { select: { id: true, fullName: true } },
          assignment: { select: { id: true, agreedFee: true, status: true, compensationStatus: true } },
        },
      },
    },
  }),
  listFollowerReviews: () => prisma.creatorFollowerAccount.findMany({
    where: { verificationStatus: 'UNVERIFIED' },
    orderBy: [{ updatedAt: 'asc' }],
    take: 100,
    include: { profile: { include: { member: { select: { id: true, fullName: true } } } } },
  }),
  listAssignmentsForAdmin: () => prisma.creatorAssignment.findMany({
    where: { status: { in: ['SUBMITTED', 'APPROVED'] } },
    orderBy: [{ dueAt: 'asc' }],
    take: 100,
    include: {
      opportunity: { select: { title: true } },
      member: { select: { fullName: true } },
      paymentEntry: { select: { id: true } },
    },
  }),
  listOpportunityOptions: () => prisma.production.findMany({
    where: { status: { in: ['PLANNING', 'ACTIVE'] } },
    orderBy: [{ title: 'asc' }],
    select: { id: true, title: true },
  }),
  listFestivalOptions: () => prisma.festival.findMany({
    orderBy: [{ year: 'desc' }, { name: 'asc' }],
    take: 100,
    select: { id: true, name: true, year: true },
  }),
  listAllocationOptions: () => prisma.universityFundAllocation.findMany({
    where: { status: 'OPEN' },
    orderBy: [{ createdAt: 'desc' }],
    select: { id: true, projectName: true, awardAmount: true },
  }),
  createOpportunity: (tx: Transaction, data: Prisma.CreatorOpportunityUncheckedCreateInput) =>
    tx.creatorOpportunity.create({ data }),
  opportunityForApply: (tx: Transaction, id: string) => tx.creatorOpportunity.findUnique({
    where: { id },
    select: { id: true, status: true, deadline: true },
  }),
  createApplication: (tx: Transaction, data: Prisma.CreatorApplicationUncheckedCreateInput) =>
    tx.creatorApplication.create({ data }),
  applicationForMember: (tx: Transaction, id: string, memberId: string) => tx.creatorApplication.findFirst({
    where: { id, memberId },
    include: { opportunity: { select: { id: true, status: true, deadline: true } } },
  }),
  updateApplicationProposal: (tx: Transaction, id: string, proposal: string) =>
    tx.creatorApplication.update({ where: { id }, data: { proposal } }),
  applicationForDecision: (tx: Transaction, id: string) => tx.creatorApplication.findUnique({
    where: { id },
    include: {
      opportunity: true,
      member: { select: { id: true, fullName: true } },
    },
  }),
  selectedApplication: (tx: Transaction, opportunityId: string) => tx.creatorApplication.findFirst({
    where: { opportunityId, status: 'SELECTED' },
    select: { id: true },
  }),
  updateApplication: (tx: Transaction, id: string, data: Prisma.CreatorApplicationUncheckedUpdateInput) =>
    tx.creatorApplication.update({ where: { id }, data }),
  transitionApplication: (tx: Transaction, id: string, from: CreatorApplicationStatus[], data: Prisma.CreatorApplicationUncheckedUpdateInput) =>
    tx.creatorApplication.updateMany({ where: { id, status: { in: from } }, data }),
  declineOtherApplications: (tx: Transaction, opportunityId: string, selectedId: string, decidedById: string, decidedAt: Date) =>
    tx.creatorApplication.updateMany({
      where: { opportunityId, id: { not: selectedId }, status: { in: ['SUBMITTED', 'SHORTLISTED'] } },
      data: { status: 'DECLINED', decisionNote: 'Opportunity filled.', decidedById, decidedAt },
    }),
  closeOpportunity: (tx: Transaction, id: string) => tx.creatorOpportunity.update({
    where: { id }, data: { status: 'CLOSED' },
  }),
  createAssignment: (tx: Transaction, data: Prisma.CreatorAssignmentUncheckedCreateInput) =>
    tx.creatorAssignment.create({ data }),
  assignmentForMember: (tx: Transaction, id: string, memberId: string) => tx.creatorAssignment.findFirst({
    where: { id, memberId },
    select: { id: true, status: true, commitmentId: true, fundAllocationId: true },
  }),
  assignmentForReview: (tx: Transaction, id: string) => tx.creatorAssignment.findUnique({
    where: { id },
    select: { id: true, status: true, memberId: true, agreedFee: true, compensationStatus: true,
      productionId: true, fundAllocationId: true, opportunity: { select: { title: true } } },
  }),
  assignmentForPayment: (tx: Transaction, id: string) => tx.creatorAssignment.findUnique({
    where: { id },
    select: {
      id: true, status: true, compensationStatus: true, agreedFee: true,
      productionId: true, fundAllocationId: true, commitmentId: true,
      opportunity: { select: { title: true } },
      production: { select: { seasonId: true } },
      fundAllocation: { select: { id: true, status: true } },
    },
  }),
  transitionAssignment: (tx: Transaction, id: string, from: CreatorAssignmentStatus[], data: Prisma.CreatorAssignmentUncheckedUpdateInput) =>
    tx.creatorAssignment.updateMany({ where: { id, status: { in: from } }, data }),
  listMemberAssignments: (memberId: string) => prisma.creatorAssignment.findMany({
    where: { memberId },
    orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
    take: 100,
    select: {
      id: true, scope: true, deliverables: true, agreedFee: true, dueAt: true, status: true,
      compensationStatus: true, deliverableUrl: true, reviewNote: true,
      opportunity: { select: { title: true, projectName: true, festival: { select: { name: true } } } },
    },
  }),
  allocationBalanceInputs: async (tx: Transaction, id: string) => {
    const [allocation, incomes, expenses, commitments] = await Promise.all([
      tx.universityFundAllocation.findUnique({ where: { id }, select: { id: true, awardAmount: true, status: true, productionId: true } }),
      tx.financeEntry.aggregate({ where: { fundAllocationId: id, type: 'INCOME' }, _sum: { amount: true } }),
      tx.financeEntry.aggregate({ where: { fundAllocationId: id, type: 'EXPENSE' }, _sum: { amount: true } }),
      tx.allocationCommitment.aggregate({ where: { allocationId: id, status: 'COMMITTED' }, _sum: { amount: true } }),
    ])
    return { allocation, received: incomes._sum.amount ?? 0, spent: expenses._sum.amount ?? 0, committed: commitments._sum.amount ?? 0 }
  },
  createCommitment: (tx: Transaction, data: Prisma.AllocationCommitmentUncheckedCreateInput) =>
    tx.allocationCommitment.create({ data, select: { id: true } }),
  releaseCommitment: (tx: Transaction, id: string) => tx.allocationCommitment.updateMany({
    where: { id, status: 'COMMITTED' }, data: { status: 'RELEASED' },
  }),
  markCommitmentSpent: (tx: Transaction, id: string) => tx.allocationCommitment.updateMany({
    where: { id, status: 'COMMITTED' }, data: { status: 'SPENT' },
  }),
  createPaymentEntry: (tx: Transaction, data: Prisma.FinanceEntryUncheckedCreateInput) =>
    tx.financeEntry.create({ data }),
  updateAssignmentPaid: (tx: Transaction, id: string, actorId: string, paidAt: Date, reference: string) =>
    tx.creatorAssignment.updateMany({
      where: { id, compensationStatus: 'DUE', status: 'APPROVED' },
      data: { compensationStatus: 'PAID', paidById: actorId, paidAt, paymentReference: reference },
    }),
  markOpportunityPublished: (tx: Transaction, id: string, now: Date) => tx.creatorOpportunity.updateMany({
    where: { id, status: 'DRAFT' }, data: { status: 'OPEN', publishedAt: now },
  }),
}
