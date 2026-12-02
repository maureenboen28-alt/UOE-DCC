import type { MetadataRoute } from 'next'
import { getClubSettings } from '@/modules/admin/settings-service'

export const dynamic = 'force-dynamic'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { clubName } = await getClubSettings()
  return {
    name: `${clubName} Management System`,
    short_name: 'UoE DCC',
    description: `The members-only management system for ${clubName}.`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#1e40af',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/maskable_icon_x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
