'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Menu } from 'lucide-react'
import Sidebar from './Sidebar'
import BusinessBrandMark from './BusinessBrandMark'
import { useAuth } from '@/context/AuthContext'
import { useBusinessProfile } from '@/context/BusinessProfileContext'
import { getPageKeyFromPath, resolveAuthRedirectPath } from '@/lib/permissions'

export default function LayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, loading, permissions, canView, resetDemoData } = useAuth()
  const { profile: businessProfile } = useBusinessProfile()
  /** Off-canvas sidebar drawer visibility (all screen sizes). */
  const [navOpen, setNavOpen] = useState(false)

  // Close the drawer after navigation (e.g. back/forward, programmatic redirects).
  useEffect(() => {
    setNavOpen(false)
  }, [pathname])

  // Client-side auth gate (middleware is a no-op in demo mode).
  useEffect(() => {
    if (loading) return
    if (pathname === '/login') return
    if (!user) {
      const url = `/login?redirect=${encodeURIComponent(pathname || '/')}`
      router.replace(url)
    }
  }, [loading, user, pathname, router])

  useEffect(() => {
    if (pathname === '/login' || pathname === '/access-denied' || loading || !user) return
    // Non-admins: wait until permissions are loaded before enforcing routes.
    if (user.role !== 'admin' && permissions === null) return

    const pageKey = getPageKeyFromPath(pathname)
    if (!pageKey || canView(pageKey)) return

    const target = resolveAuthRedirectPath(pathname, user, permissions)
    if (target !== pathname) {
      router.replace(target)
    }
  }, [pathname, user, loading, permissions, canView, router])

  if (pathname === '/login') {
    return <>{children}</>
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <p className="text-gray-600 dark:text-gray-400">Loading…</p>
      </div>
    )
  }

  return (
    <div className="flex h-screen flex-col bg-gray-50 dark:bg-gray-900">
      <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-1.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-100">
        <p className="text-xs sm:text-sm font-medium truncate">
          Demo Mode — data is stored in this browser only
        </p>
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Reset demo data for this account? Seeded sample data will be restored.')) {
              resetDemoData()
            }
          }}
          className="shrink-0 text-xs font-semibold underline-offset-2 hover:underline text-amber-800 dark:text-amber-200"
        >
          Reset demo data
        </button>
      </div>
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
    </div>
  )
}
