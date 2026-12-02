import { z } from 'zod'

const shortText = z.string().trim().min(1).max(80)
const noteText = z.string().trim().max(120)
const percent = z.number().int().min(0).max(100)

export const clubDashboardConfigSchema = z.object({
  labels: z.object({
    breadcrumb: shortText,
    title: shortText,
    period: shortText,
    newJobButton: shortText,
    sampleBadge: shortText,
    customBadge: shortText,
    scheduleTitle: shortText,
    paymentsTitle: shortText,
    workloadTitle: shortText,
    budgetsTitle: shortText,
    leaderboardTitle: shortText,
  }).strict(),
  metrics: z.array(z.object({ label: shortText, value: shortText, note: noteText }).strict()).length(4),
  schedule: z.array(z.object({
    day: shortText,
    items: z.array(z.object({ title: z.string().trim().max(80), detail: z.string().trim().max(100), highlight: z.boolean() }).strict()).length(2),
  }).strict()).length(5),
  payments: z.array(z.object({ label: shortText, count: z.string().trim().min(1).max(12) }).strict()).length(4),
  workload: z.array(z.object({ name: shortText, jobs: z.number().int().min(0).max(999), progress: percent }).strict()).length(4),
  budgets: z.array(z.object({ name: shortText, remaining: shortText, progress: percent }).strict()).length(4),
  leaderboard: z.array(z.object({ name: shortText, rating: z.string().trim().min(1).max(8) }).strict()).length(3),
  creatorOfMonth: shortText,
}).strict()

export type ClubDashboardConfig = z.infer<typeof clubDashboardConfigSchema>

export const defaultClubDashboardConfig: ClubDashboardConfig = {
  labels: {
    breadcrumb: 'Committee home / Dashboard',
    title: 'Studio overview',
    period: 'This week',
    newJobButton: '+ New job',
    sampleBadge: 'Sample data',
    customBadge: 'Custom data',
    scheduleTitle: 'Shoot schedule',
    paymentsTitle: 'Payment pipeline',
    workloadTitle: 'Creator workload',
    budgetsTitle: 'Budget buckets',
    leaderboardTitle: 'Leaderboard',
  },
  metrics: [
    { label: 'Active jobs', value: '12', note: '3 need a creator' },
    { label: 'Awaiting review', value: '5', note: 'Oldest: 2 days' },
    { label: 'Payments due', value: 'KES 18,400', note: '7 creators' },
    { label: 'School funds left', value: 'KES 64,000', note: '68% of allocation' },
  ],
  schedule: [
    { day: 'MON', items: [{ title: 'Orientation', detail: 'Video · Creator A', highlight: false }, { title: '', detail: '', highlight: false }] },
    { day: 'TUE', items: [{ title: 'Sports day', detail: 'Photo · Creator B', highlight: false }, { title: 'Club promo', detail: 'Edit · Creator C', highlight: false }] },
    { day: 'WED', items: [{ title: 'Open mic night', detail: 'Needs videographer', highlight: true }, { title: '', detail: '', highlight: false }] },
    { day: 'THU', items: [{ title: 'Talent audition', detail: 'Drone · Creator D', highlight: false }, { title: '', detail: '', highlight: false }] },
    { day: 'FRI', items: [{ title: 'Graduation teaser', detail: 'Video · Creator A', highlight: false }, { title: '', detail: '', highlight: false }] },
  ],
  payments: [
    { label: 'Submitted', count: '4' },
    { label: 'Approved, ready to pay', count: '5' },
    { label: 'Paid via M-Pesa', count: '9' },
    { label: 'Failed or disputed', count: '1' },
  ],
  workload: [
    { name: 'Creator A', jobs: 4, progress: 90 },
    { name: 'Creator B', jobs: 3, progress: 65 },
    { name: 'Creator C', jobs: 2, progress: 40 },
    { name: 'Creator D', jobs: 1, progress: 20 },
  ],
  budgets: [
    { name: 'School allocation', remaining: '68%', progress: 32 },
    { name: 'Sponsors', remaining: '80%', progress: 20 },
    { name: 'Event income', remaining: '45%', progress: 55 },
    { name: 'Membership fees', remaining: '90%', progress: 10 },
  ],
  leaderboard: [
    { name: 'Creator A', rating: '4.9' },
    { name: 'Creator B', rating: '4.7' },
    { name: 'Creator C', rating: '4.6' },
  ],
  creatorOfMonth: 'Creator A',
}
