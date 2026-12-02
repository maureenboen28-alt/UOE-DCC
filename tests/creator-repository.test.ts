import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/db', () => ({ prisma: {} }))

import { creatorsRepository } from '../src/modules/creators/repository'

describe('creator repository privacy and eligibility filters', () => {
  it('requires active member status and active membership in the current season', async () => {
    const findFirst = vi.fn().mockResolvedValue(null)
    await creatorsRepository.activeCurrentMember({ member: { findFirst } } as never, 'member-id')
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        id: 'member-id',
        status: 'ACTIVE',
        seasonMemberships: { some: { status: 'ACTIVE', season: { isCurrent: true } } },
      },
      select: { id: true, fullName: true },
    })
  })

  it('scopes application lookups to both the application and its member', async () => {
    const findFirst = vi.fn().mockResolvedValue(null)
    await creatorsRepository.applicationForMember({ creatorApplication: { findFirst } } as never, 'application-id', 'member-id')
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'application-id', memberId: 'member-id' },
      include: { opportunity: { select: { id: true, status: true, deadline: true } } },
    })
  })
})
