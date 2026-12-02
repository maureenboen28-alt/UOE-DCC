export type RankedMember = {
  id: string
  fullName: string
  socialAccounts: Array<{
    platform: string
    verificationStatus: 'UNVERIFIED' | 'VERIFIED' | 'REJECTED'
    verifiedFollowerCount: number | null
    submittedFollowerCount: number
    verifiedAt: Date | null
  }>
}

export function calculateFollowerLeaderboards(members: readonly RankedMember[]) {
  const platforms = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'X', 'LINKEDIN', 'OTHER'] as const
  const orderedMembers = [...members].map((member) => {
    const verifiedAccounts = member.socialAccounts.filter(
      (account) => account.verificationStatus === 'VERIFIED' && account.verifiedFollowerCount !== null,
    )
    return {
      ...member,
      combinedVerifiedFollowers: verifiedAccounts.reduce((sum, account) => sum + (account.verifiedFollowerCount ?? 0), 0),
      verifiedAccountCount: verifiedAccounts.length,
      latestVerifiedAt: verifiedAccounts.reduce<Date | null>((latest, account) =>
        account.verifiedAt && (!latest || account.verifiedAt > latest) ? account.verifiedAt : latest, null),
    }
  }).sort((a, b) => b.combinedVerifiedFollowers - a.combinedVerifiedFollowers
    || a.fullName.localeCompare(b.fullName)
    || a.id.localeCompare(b.id))

  let combinedRank = 0
  let previousCombinedCount: number | null = null
  const combined = orderedMembers.map((member, index) => {
    if (previousCombinedCount !== member.combinedVerifiedFollowers) combinedRank = index + 1
    previousCombinedCount = member.combinedVerifiedFollowers
    return { ...member, rank: combinedRank }
  })

  const byPlatform = Object.fromEntries(platforms.map((platform) => {
    const sorted = [...members].map((member) => {
      const account = member.socialAccounts.find((item) => item.platform === platform)
      const verified = account?.verificationStatus === 'VERIFIED' && account.verifiedFollowerCount !== null
      return {
        id: member.id,
        fullName: member.fullName,
        platform,
        followerCount: verified ? account.verifiedFollowerCount! : 0,
        verificationStatus: account?.verificationStatus ?? 'UNVERIFIED',
        submittedFollowerCount: account?.submittedFollowerCount ?? null,
        verifiedAt: account?.verifiedAt ?? null,
      }
    }).sort((a, b) => b.followerCount - a.followerCount
      || a.fullName.localeCompare(b.fullName)
      || a.id.localeCompare(b.id))
    let rank = 0
    let previousCount: number | null = null
    return [platform, sorted.map((member, index) => {
      if (previousCount !== member.followerCount) rank = index + 1
      previousCount = member.followerCount
      return { ...member, rank }
    })]
  }))

  return { combined, byPlatform }
}

export function calculateAllocationAvailability(input: {
  awardAmount: number
  received: number
  spent: number
  committed: number
}) {
  const available = input.received - input.spent - input.committed
  return {
    awarded: input.awardAmount,
    received: input.received,
    spent: input.spent,
    committed: input.committed,
    available: Math.max(0, available),
    overCommitted: available < 0,
  }
}
