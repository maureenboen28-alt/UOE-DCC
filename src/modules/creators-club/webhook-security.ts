import 'server-only'
import { consumeRateLimit, requestIdentity } from '@/lib/rate-limit'
import { isClubDarajaCallbackTokenValid } from './mpesa-provider'
export { readBoundedJson } from '@/lib/read-bounded-json'

export async function authorizeClubWebhook(request: Request, token: string, scope: string) {
  if (!isClubDarajaCallbackTokenValid(token)) return { authorized: false as const, status: 401, message: 'Unauthorized' }
  const result = await consumeRateLimit(`club-webhook:${scope}`, requestIdentity(request), 40, 60_000)
  if (!result.allowed) return { authorized: false as const, status: 429, message: `Too many callbacks. Retry in ${result.retryAfterSeconds} seconds.` }
  return { authorized: true as const }
}

