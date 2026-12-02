import 'server-only'
import { prisma } from '@/lib/db'
import { ClubServiceError, requireClubManageJobs } from './service'

export async function getClubEquipment() {
  await requireClubManageJobs()
  const [equipment, creators] = await Promise.all([
    prisma.clubEquipment.findMany({ orderBy: [{ status: 'asc' }, { name: 'asc' }], include: { logs: { orderBy: { occurredAt: 'desc' }, take: 5, include: { creator: { include: { user: { select: { name: true } } } } } } } }),
    prisma.clubCreator.findMany({ where: { status: 'ACTIVE' }, select: { id: true, user: { select: { name: true } } }, orderBy: { createdAt: 'asc' } }),
  ])
  return { equipment, creators }
}

export async function recordClubEquipment(input: { equipmentId?: string; name?: string; serial?: string; action: 'ADD' | 'CHECKOUT' | 'RETURN' | 'DAMAGE' | 'REPAIR' | 'RETIRE'; creatorId?: string; notes?: string }) {
  const { actor } = await requireClubManageJobs()
  return prisma.$transaction(async (tx) => {
    let equipment
    if (input.action === 'ADD') {
      if (!input.name?.trim()) throw new ClubServiceError('Equipment name is required.')
      equipment = await tx.clubEquipment.create({ data: { name: input.name.trim(), serial: input.serial?.trim() || null } })
    } else {
      if (!input.equipmentId) throw new ClubServiceError('Select equipment.')
      const before = await tx.clubEquipment.findUnique({ where: { id: input.equipmentId } })
      if (!before) throw new ClubServiceError('Equipment not found.')
      const transitions = { CHECKOUT: ['AVAILABLE', 'CHECKED_OUT'], RETURN: ['CHECKED_OUT', 'AVAILABLE'], DAMAGE: ['AVAILABLE', 'DAMAGED'], REPAIR: ['DAMAGED', 'AVAILABLE'], RETIRE: ['AVAILABLE', 'RETIRED'] } as const
      const transition = transitions[input.action as keyof typeof transitions]
      if (!transition || before.status !== transition[0]) throw new ClubServiceError('This equipment cannot make that status change.')
      equipment = await tx.clubEquipment.update({ where: { id: before.id }, data: { status: transition[1] } })
    }
    await tx.clubEquipmentLog.create({ data: { equipmentId: equipment.id, creatorId: input.action === 'CHECKOUT' ? input.creatorId || null : null, action: input.action, notes: input.notes?.trim() || null } })
    await tx.clubAuditLog.create({ data: { actorId: actor.id, action: `club_equipment_${input.action.toLowerCase()}`, entity: 'ClubEquipment', entityId: equipment.id, after: { status: equipment.status, creatorId: input.creatorId || null } } })
    return equipment
  })
}
