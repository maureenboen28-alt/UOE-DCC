import 'server-only'
import { BillingPeriod } from '@prisma/client'
import { clubSettingsSchema, type ClubSettings } from '@/lib/validation/admin'
import { DEFAULT_CLUB_NAME } from '@/lib/club'
import { settingsRepository } from './settings-repository'

export const defaultClubSettings: ClubSettings = {
  clubName: DEFAULT_CLUB_NAME,
  attendanceThreshold: 60,
  absenceDeadlineHours: 48,
  graceDays: 7,
  subscriptionBillingPeriod: 'MONTHLY',
}

export async function getClubSettings(): Promise<ClubSettings> {
  const [rows, subscriptionFee] = await settingsRepository.getClubSettings()
  const values = new Map(rows.map((row) => [row.key, row.value]))
  const numberValue = (key: 'attendanceThreshold' | 'absenceDeadlineHours' | 'graceDays') => {
    const raw = values.get(key)
    const n = typeof raw === 'number' ? raw : Number(raw)
    return Number.isInteger(n) ? n : defaultClubSettings[key]
  }
  const clubName = values.get('clubName')
  const savedClubName = typeof clubName === 'string' ? clubName.trim() : ''
  const legacyClubNames = ['eagles drama club', 'eagles creators club']
  const configuredClubName = savedClubName
    ? legacyClubNames.includes(savedClubName.toLowerCase()) ? defaultClubSettings.clubName : savedClubName
    : defaultClubSettings.clubName
  const period = values.get('subscriptionBillingPeriod')
  const result = clubSettingsSchema.safeParse({
    clubName: configuredClubName,
    attendanceThreshold: numberValue('attendanceThreshold'),
    absenceDeadlineHours: numberValue('absenceDeadlineHours'),
    graceDays: numberValue('graceDays'),
    subscriptionBillingPeriod: typeof period === 'string' && Object.values(BillingPeriod).includes(period as BillingPeriod)
      ? period : subscriptionFee?.billingPeriod ?? defaultClubSettings.subscriptionBillingPeriod,
  })
  return result.success ? result.data : defaultClubSettings
}
