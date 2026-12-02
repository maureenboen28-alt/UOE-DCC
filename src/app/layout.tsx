import type { Metadata, Viewport } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { getClubSettings } from '@/modules/admin/settings-service'
import { InstallApp } from './install-app'
import { ServiceWorkerRegistration } from './service-worker-registration'
import './globals.css'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { clubName } = await getClubSettings()
  return {
    title: { default: `${clubName} Management System`, template: `%s | ${clubName}` },
    description: `The members-only management system for ${clubName}.`,
    robots: { index: false, follow: false },
    manifest: '/manifest.webmanifest',
    icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
    appleWebApp: { capable: true, title: clubName, statusBarStyle: 'default' },
  }
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#1e40af' }
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { clubName } = await getClubSettings()
  return <html lang="en"><body>
    <header className="border-b-4 border-b-amber-400 border-slate-200 bg-white"><div className="mx-auto max-w-3xl px-5 py-5 sm:px-8"><Link href="/" className="inline-flex min-h-11 items-center gap-3 font-semibold text-blue-950"><Image src="/uoe-digital-content-creators-club-logo.png" alt="" aria-hidden="true" width={44} height={44} priority unoptimized className="h-11 w-11 rounded-full bg-white object-contain ring-2 ring-amber-300" /><span>{clubName}<span className="block text-xs font-normal tracking-wide text-slate-500">MEMBERS’ MANAGEMENT SYSTEM</span></span></Link></div></header>
    <InstallApp />
    <main className="min-h-screen w-full">{children}</main>
    <footer className="mx-auto flex max-w-3xl flex-wrap items-center gap-3 px-5 pb-8 text-sm text-slate-500 sm:px-8"><span>{clubName} · All times in Africa/Nairobi</span><Link href="/privacy" className="min-h-11 inline-flex items-center underline underline-offset-4">Privacy</Link></footer>
    <ServiceWorkerRegistration />
  </body></html>
}
