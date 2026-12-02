import { describe, expect, it } from 'vitest'
import { canManageClubJobs, canManageClubPayments, canReviewClubDeliverables, hasActiveCurrentSeasonMembership } from '../src/modules/creators-club/rules'
import { clubJobCreateSchema, clubDeliverableReviewSchema, clubManualPaymentSchema } from '../src/modules/creators-club/schema'

describe('Creators Club Phase 1 permissions', () => {
  it('allows chairperson and team lead to manage jobs', () => {
    expect(canManageClubJobs(['CHAIRPERSON'])).toBe(true)
    expect(canManageClubJobs(['TEAM_LEAD'])).toBe(true)
    expect(canManageClubJobs(['CREATOR', 'VIEWER_AUDITOR'])).toBe(false)
  })

  it('restricts payment actions to chairperson and treasurer', () => {
    expect(canManageClubPayments(['TREASURER'])).toBe(true)
    expect(canManageClubPayments(['CHAIRPERSON'])).toBe(true)
    expect(canManageClubPayments(['TEAM_LEAD', 'CREATOR'])).toBe(false)
  })

  it('restricts delivery review to chairperson and team lead', () => {
    expect(canReviewClubDeliverables(['TEAM_LEAD'])).toBe(true)
    expect(canReviewClubDeliverables(['TREASURER', 'VIEWER_AUDITOR'])).toBe(false)
  })

  it('only considers members active in the current season eligible for creator profiles', () => {
    expect(hasActiveCurrentSeasonMembership({
      status: 'ACTIVE',
      seasonMemberships: [{ status: 'ACTIVE', season: { isCurrent: true } }],
    })).toBe(true)
    expect(hasActiveCurrentSeasonMembership({
      status: 'ALUMNI',
      seasonMemberships: [{ status: 'ACTIVE', season: { isCurrent: true } }],
    })).toBe(false)
    expect(hasActiveCurrentSeasonMembership({
      status: 'ACTIVE',
      seasonMemberships: [{ status: 'ACTIVE', season: { isCurrent: false } }],
    })).toBe(false)
    expect(hasActiveCurrentSeasonMembership(null)).toBe(false)
  })
})

describe('Creators Club Phase 1 validation', () => {
  it('rejects a deadline before the start time', () => {
    const result = clubJobCreateSchema.safeParse({
      title: 'University event coverage',
      type: 'Filming',
      requester: 'Student Affairs',
      venue: 'Main Hall',
      startsAt: '2026-12-10T10:00',
      deadline: '2026-12-09T10:00',
      budget: 5000,
      isClientRequest: false,
    })
    expect(result.success).toBe(false)
  })

  it('requires all three scores when approving a deliverable', () => {
    expect(clubDeliverableReviewSchema.safeParse({
      deliverableId: 'job-1',
      decision: 'APPROVED',
      comment: 'Good delivery.',
    }).success).toBe(false)
  })

  it('accepts a validated manual payment', () => {
    expect(clubManualPaymentSchema.safeParse({
      assignmentId: 'assignment-1',
      amount: 3000,
      method: 'CASH',
      mpesaReceipt: '',
      phone: '',
      reference: '',
      paid: true,
    }).success).toBe(true)
  })
})
