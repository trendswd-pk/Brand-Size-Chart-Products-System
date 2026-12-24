'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Menu } from 'lucide-react'
import Sidebar from './Sidebar'
import BusinessBrandMark from './BusinessBrandMark'
import { useAuth } from '@/context/AuthContext'
import { useBusinessProfile } from '@/context/BusinessProfileContext'
import { getPageKeyFromPath, resolveAuthRedirectPath } from '@/lib/permissions'
import { clearDashboardCache, fetchDashboardPayload } from '@/lib/dashboardCache'

export default function LayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, loading, permissions, canView } = useAuth()
  const { profile: businessProfile } = useBusinessProfile()
  /** Off-canvas sidebar drawer visibility (all screen sizes). */
  const [navOpen, setNavOpen] = useState(false)

  // Close the drawer after navigation (e.g. back/forward, programmatic redirects).
  useEffect(() => {
    setNavOpen(false)
  }, [pathname])

  useEffect(() => {
    if (loading) return
    if (!user) {
      clearDashboardCache()
      return
    }
    if (pathname === '/login' || pathname === '/access-denied' || pathname === '/') return
    if (!canView('dashboard')) return
    void fetchDashboardPayload().catch(() => {})
  }, [canView, loading, pathname, user])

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
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2 rounded-md outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
          aria-label={`${businessProfile.businessName} — Home`}
          title="Home"
        >
          <BusinessBrandMark
            businessName={businessProfile.businessName}
            logoUrl={businessProfile.logoUrl}
            size="sm"
          />
          <span
            className="truncate text-base font-bold text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300"
            title={businessProfile.businessName}
          >
            {businessProfile.businessName}
          </span>
        </Link>
      </header>
      <main className="flex-1 min-h-0 overflow-y-auto">{children}</main>
    </div>
  )
}
