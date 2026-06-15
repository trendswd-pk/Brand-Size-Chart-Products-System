'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Menu } from 'lucide-react'
import Sidebar from './Sidebar'
import BusinessBrandMark from './BusinessBrandMark'
import RequestProfilerPanel from './RequestProfilerPanel'
import { useAuth } from '@/context/AuthContext'
import { useBusinessProfile } from '@/context/BusinessProfileContext'
import { getPageKeyFromPath, getFirstViewablePath } from '@/lib/permissions'

export default function LayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, loading, canView, logout } = useAuth()
  const { profile: businessProfile } = useBusinessProfile()
  /** Off-canvas sidebar drawer visibility (all screen sizes). */
  const [navOpen, setNavOpen] = useState(false)

  // Close the drawer after navigation (e.g. back/forward, programmatic redirects).
  useEffect(() => {
    setNavOpen(false)
  }, [pathname])

  useEffect(() => {
    if (pathname === '/login' || loading || !user) return
    const pageKey = getPageKeyFromPath(pathname)
    if (!pageKey || canView(pageKey)) return
    const target = getFirstViewablePath(canView)
    if (target != null && target !== pathname) {
      router.replace(target)
      return
    }
    if (target == null) {
      void logout().then(() => router.replace('/login'))
    }
  }, [pathname, user, loading, canView, router, logout])

  if (pathname === '/login') {
    return (
      <>
        {children}
        <RequestProfilerPanel />
      </>
    )
  }
  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-900">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />
      <header className="flex items-center gap-3 px-4 py-3 bg-white dark:bg-gray-800 shadow-sm shrink-0">
        <button
          type="button"
          onClick={() => setNavOpen(true)}
          className="p-2 rounded-md text-gray-700 hover:bg-primary-50 hover:text-primary-600 dark:text-gray-300 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 order-last ml-auto -mr-2 md:order-first md:ml-0 md:mr-0 md:-ml-2"
          aria-label="Open menu"
        >
          <Menu className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <BusinessBrandMark
            businessName={businessProfile.businessName}
            logoUrl={businessProfile.logoUrl}
            size="sm"
          />
          <span
            className="text-base font-bold text-primary-600 dark:text-primary-400 truncate"
            title={businessProfile.businessName}
          >
            {businessProfile.businessName}
          </span>
        </div>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto">{children}</main>
      <RequestProfilerPanel />
    </div>
  )
}
