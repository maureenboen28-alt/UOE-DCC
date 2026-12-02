'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { SignOut } from '@/components/sign-out'

export type WorkspaceNavigationSection = {
  title?: string
  links: Array<{ label: string; href: string }>
}

export function WorkspaceSidebar({
  clubName,
  subtitle,
  homeHref,
  sections,
}: {
  clubName: string
  subtitle: string
  homeHref: string
  sections: WorkspaceNavigationSection[]
}) {
  const pathname = usePathname()

  return <aside className="flex w-full shrink-0 flex-col bg-[#19266b] text-white md:h-full md:w-[248px] md:overflow-y-auto">
    <div className="px-4 pb-3 pt-4 md:pb-5 md:pt-6">
      <Link href={homeHref} className="flex items-center gap-2 leading-tight text-white no-underline">
        <Image src="/uoe-digital-content-creators-club-logo.png" alt="" aria-hidden="true" width={40} height={40} priority unoptimized className="h-10 w-10 shrink-0 rounded-full bg-white object-contain" />
        <span>
          <span className="block text-[13px] font-bold leading-snug">{clubName}</span>
          <span className="mt-1 block text-xs text-indigo-200">{subtitle}</span>
        </span>
      </Link>
    </div>
    <nav aria-label="Main navigation" className="flex gap-4 overflow-x-auto px-4 pb-3 md:block md:space-y-5 md:pb-5">
      {sections.map((section, index) => <div className="shrink-0 md:space-y-1" key={section.title ?? index}>
        {section.title && <p className="mb-1 hidden px-2 text-[11px] font-bold tracking-[0.12em] text-yellow-400 md:block">{section.title}</p>}
        <div className="flex gap-1 md:block">
          {section.links.map(({ label, href }) => {
            const active = href === '/member' || href === '/admin' || href === '/creators-club'
              ? pathname === href
              : pathname === href || pathname.startsWith(`${href}/`)
            return <Link key={href} href={href} prefetch={false}
              aria-current={active ? 'page' : undefined}
              className={`block min-h-10 whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-medium no-underline transition-colors ${active ? 'bg-[#ffc400] text-[#14235f]' : 'text-indigo-100 hover:bg-white/10 hover:text-white'}`}>
              {label}
            </Link>
          })}
        </div>
      </div>)}
    </nav>
    <div className="border-t border-indigo-400/30 px-4 py-3 md:mt-auto md:py-4">
      <SignOut />
    </div>
  </aside>
}
