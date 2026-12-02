import 'server-only'
import { prisma } from '@/lib/db'
import { sendClubTextMessage } from './sms-service'

export async function sendClubDeadlineReminders(now = new Date()) {
  const until = new Date(now.getTime() + 24 * 60 * 60_000)
  const assignments = await prisma.clubJobAssignment.findMany({
    where: { status: { in: ['ACCEPTED', 'IN_PROGRESS'] }, job: { deadline: { gte: now, lte: until } } },
    include: { job: { select: { id: true, title: true, referenceCode: true, deadline: true } }, creator: { select: { userId: true, phone: true, smsOptIn: true } } },
    take: 500,
  })
  let inApp = 0
  let sms = 0
  const dayAgo = new Date(now.getTime() - 23 * 60 * 60_000)
  for (const assignment of assignments) {
    const title = 'Job deadline approaching'
    const message = `${assignment.job.referenceCode}: ${assignment.job.title} is due ${assignment.job.deadline.toLocaleString()}. Submit your delivery or contact the Team Lead.`
    const prior = await prisma.clubNotification.findFirst({ where: { userId: assignment.creator.userId, title, message, createdAt: { gte: dayAgo } }, select: { id: true } })
    if (prior) continue
    await prisma.clubNotification.create({ data: { userId: assignment.creator.userId, title, message } })
    inApp++
    if (assignment.creator.smsOptIn) {
      const result = await sendClubTextMessage({ phone: assignment.creator.phone, message })
      if (result.sent) sms++
    }
  }
  return { assignments: assignments.length, inApp, sms }
}

export async function sendClubNewJobSms(job: { referenceCode: string; title: string; startsAt: Date; deadline: Date }) {
  const creators = await prisma.clubCreator.findMany({ where: { status: 'ACTIVE', smsOptIn: true }, select: { phone: true }, take: 500 })
  const message = `New Creators Club job ${job.referenceCode}: ${job.title}. Shoot ${job.startsAt.toLocaleDateString()}, delivery deadline ${job.deadline.toLocaleDateString()}. Sign in to view.`
  let sent = 0
  for (const creator of creators) if ((await sendClubTextMessage({ phone: creator.phone, message })).sent) sent++
  return { attempted: creators.length, sent }
}

export async function sendClubAssignmentSms(input: { phone: string; referenceCode: string; title: string; deadline: Date }) {
  return sendClubTextMessage({ phone: input.phone, message: `You have been assigned ${input.referenceCode}: ${input.title}. Accept the terms in your Creators Club workspace. Deadline ${input.deadline.toLocaleDateString()}.` })
}
