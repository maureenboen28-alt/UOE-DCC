import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  creatorTransaction: vi.fn(),
  activeCurrentMember: vi.fn(),
  opportunityForApply: vi.fn(),
  createApplication: vi.fn(),
  applicationForMember: vi.fn(),
  updateApplicationProposal: vi.fn(),
  fundsTransaction: vi.fn(),
  allocationForUpdate: vi.fn(),
  allocationEntries: vi.fn(),
  hasAllocationReceiptReference: vi.fn(),
  openCommitments: vi.fn(),
  commitmentForRelease: vi.fn(),
  createCommitment: vi.fn(),
  releaseCommitment: vi.fn(),
  createFinanceEntry: vi.fn(),
  currentSeasonId: vi.fn(),
  lockRow: vi.fn(),
  writeAuditLog: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('../src/modules/creators/repository', () => ({
  creatorsRepository: {
    transaction: mocks.creatorTransaction,
    activeCurrentMember: mocks.activeCurrentMember,
    opportunityForApply: mocks.opportunityForApply,
    createApplication: mocks.createApplication,
    applicationForMember: mocks.applicationForMember,
    updateApplicationProposal: mocks.updateApplicationProposal,
  },
}))
vi.mock('../src/modules/funds/repository', () => ({
  fundsRepository: {
    transaction: mocks.fundsTransaction,
    allocationForUpdate: mocks.allocationForUpdate,
    allocationEntries: mocks.allocationEntries,
    hasAllocationReceiptReference: mocks.hasAllocationReceiptReference,
    openCommitments: mocks.openCommitments,
    commitmentForRelease: mocks.commitmentForRelease,
    createCommitment: mocks.createCommitment,
    releaseCommitment: mocks.releaseCommitment,
    createFinanceEntry: mocks.createFinanceEntry,
    currentSeasonId: mocks.currentSeasonId,
  },
}))
vi.mock('@/lib/row-lock', () => ({ lockRow: mocks.lockRow }))
vi.mock('@/lib/audit', () => ({ writeAuditLog: mocks.writeAuditLog }))

import { calculateAllocationAvailability, calculateFollowerLeaderboards } from '../src/modules/creators/rules'
import { applyForCreatorOpportunity, CreatorServiceError, updateCreatorApplication } from '../src/modules/creators/service'
import {
  createAllocationCommitment, FundsServiceError, recordAllocationExpense,
  recordUniversityAllocationReceipt, releaseAllocationCommitment,
} from '../src/modules/funds/service'

const memberId = 'c123456789012345678901234'
const applicationId = 'c123456789012345678901235'
const opportunityId = 'c123456789012345678901236'
const allocationId = 'c123456789012345678901237'

describe('creator eligibility and follower rankings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.creatorTransaction.mockImplementation(async (work) => work({}))
    mocks.activeCurrentMember.mockResolvedValue(null)
    mocks.opportunityForApply.mockResolvedValue({
      id: opportunityId, status: 'OPEN', deadline: new Date(Date.now() + 60_000),
    })
  })

  it.each(['inactive', 'alumni', 'not in the current season'])('%s members cannot apply', async () => {
    await expect(applyForCreatorOpportunity(memberId, {
      opportunityId, proposal: 'I can deliver the requested work on time.',
    }, 'actor')).rejects.toThrow(CreatorServiceError)
    expect(mocks.createApplication).not.toHaveBeenCalled()
  })

  it('allows an active current-season member to apply', async () => {
    mocks.activeCurrentMember.mockResolvedValue({ id: memberId })
    mocks.createApplication.mockResolvedValue({ id: applicationId })
    await expect(applyForCreatorOpportunity(memberId, {
      opportunityId, proposal: 'I can deliver the requested work on time.',
    }, 'actor')).resolves.toEqual({ id: applicationId })
    expect(mocks.createApplication).toHaveBeenCalledWith({}, {
      opportunityId, memberId, proposal: 'I can deliver the requested work on time.',
    })
  })

  it('does not allow a member to update another member’s private application', async () => {
    mocks.activeCurrentMember.mockResolvedValue({ id: memberId })
    mocks.applicationForMember.mockResolvedValue(null)
    await expect(updateCreatorApplication(memberId, {
      applicationId, proposal: 'I can deliver the requested work on time.',
    })).rejects.toThrow('This application can no longer be changed.')
    expect(mocks.applicationForMember).toHaveBeenCalledWith({}, applicationId, memberId)
    expect(mocks.updateApplicationProposal).not.toHaveBeenCalled()
  })

  it('ranks verified counts stably and distinguishes missing, unverified, and verified zero', () => {
    const date = new Date('2026-10-01T10:00:00.000Z')
    const result = calculateFollowerLeaderboards([
      { id: 'b', fullName: 'Beta', socialAccounts: [{ platform: 'TIKTOK', verificationStatus: 'VERIFIED', verifiedFollowerCount: 0, submittedFollowerCount: 0, verifiedAt: date }] },
      { id: 'a', fullName: 'Alpha', socialAccounts: [{ platform: 'TIKTOK', verificationStatus: 'UNVERIFIED', verifiedFollowerCount: null, submittedFollowerCount: 50, verifiedAt: null }] },
      { id: 'c', fullName: 'Charlie', socialAccounts: [] },
    ])
    expect(result.byPlatform.TIKTOK).toEqual([
      expect.objectContaining({ id: 'a', followerCount: 0, submittedFollowerCount: 50, verificationStatus: 'UNVERIFIED', rank: 1 }),
      expect.objectContaining({ id: 'b', followerCount: 0, verificationStatus: 'VERIFIED', verifiedAt: date, rank: 1 }),
      expect.objectContaining({ id: 'c', followerCount: 0, submittedFollowerCount: null, verificationStatus: 'UNVERIFIED', rank: 1 }),
    ])
    expect(result.combined.find((entry) => entry.id === 'b')).toMatchObject({
      combinedVerifiedFollowers: 0, verifiedAccountCount: 1, latestVerifiedAt: date,
    })
    expect(result.combined.find((entry) => entry.id === 'c')).toMatchObject({
      combinedVerifiedFollowers: 0, verifiedAccountCount: 0, latestVerifiedAt: null,
    })
  })
})

describe('University allocation balances', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.fundsTransaction.mockImplementation(async (work) => work({}))
    mocks.allocationForUpdate.mockResolvedValue({
      id: allocationId, source: 'University of Eldoret', projectName: 'Creator lab',
      awardAmount: 1000, status: 'OPEN', productionId: null,
    })
    mocks.allocationEntries.mockResolvedValue([])
    mocks.openCommitments.mockResolvedValue([])
  })

  it('keeps awarded, received, committed, spent, and available totals distinct', () => {
    expect(calculateAllocationAvailability({
      awardAmount: 1000, received: 600, committed: 150, spent: 200,
    })).toEqual({
      awarded: 1000, received: 600, committed: 150, spent: 200, available: 250, overCommitted: false,
    })
  })

  it('rejects commitments above received available funds even when the award is larger', async () => {
    mocks.allocationEntries.mockResolvedValue([])
    await expect(createAllocationCommitment({
      allocationId, title: 'Video production', amount: 1,
    }, 'actor')).rejects.toThrow(FundsServiceError)
    expect(mocks.createCommitment).not.toHaveBeenCalled()
  })

  it('rejects a direct restricted expense above the remaining received balance', async () => {
    mocks.allocationEntries.mockResolvedValue([
      { id: 'income', type: 'INCOME', amount: 100 },
      { id: 'expense', type: 'EXPENSE', amount: 70 },
    ])
    mocks.openCommitments.mockResolvedValue([{ id: 'commitment', amount: 20 }])
    await expect(recordAllocationExpense({
      allocationId, category: 'Production', description: 'Studio hire', amount: 11,
      occurredAt: '2026-01-01', receiptReference: '', commitmentId: '',
    }, 'actor')).rejects.toThrow(/not have enough received funds/)
    expect(mocks.createFinanceEntry).not.toHaveBeenCalled()
  })

  it('rejects duplicate receipt references instead of creating duplicate income entries', async () => {
    mocks.hasAllocationReceiptReference.mockResolvedValue({ id: 'existing-entry' })
    await expect(recordUniversityAllocationReceipt({
      allocationId, amount: 100, receivedAt: '2026-01-01', reference: 'BANK-REF-1',
    }, 'actor')).rejects.toThrow(/already been recorded/)
    expect(mocks.createFinanceEntry).not.toHaveBeenCalled()
  })

  it('allows generic commitments to be released but protects creator commitments', async () => {
    mocks.commitmentForRelease.mockResolvedValue({
      id: 'commitment-id', allocationId, status: 'COMMITTED', assignment: null,
    })
    mocks.releaseCommitment.mockResolvedValue({ count: 1 })
    await expect(releaseAllocationCommitment({
      allocationId, commitmentId: 'commitment-id',
    }, 'actor')).resolves.toBeUndefined()
    expect(mocks.releaseCommitment).toHaveBeenCalledWith({}, 'commitment-id')

    mocks.commitmentForRelease.mockResolvedValue({
      id: 'creator-commitment', allocationId, status: 'COMMITTED', assignment: { id: 'assignment' },
    })
    await expect(releaseAllocationCommitment({
      allocationId, commitmentId: 'creator-commitment',
    }, 'actor')).rejects.toThrow(/assignment response workflow/)
  })
})
