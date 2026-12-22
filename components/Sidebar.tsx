'use client'

import { useState, useEffect, useLayoutEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Package,
  Shirt,
  Baby,
  Warehouse,
  ClipboardList,
  Settings,
  ChevronDown,
  Sun,
  Moon,
  LogOut,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useBusinessProfile } from '@/context/BusinessProfileContext'
import { THEME_STORAGE_KEY } from '@/lib/theme'
import BusinessBrandMark from '@/components/BusinessBrandMark'
import { getBusinessNameInitials } from '@/lib/businessProfile'

interface SubItem {
  name: string
  path: string
  pageKey: string
  action?: 'theme' | 'logout'
}

interface MenuItem {
  name: string
  path: string
  pageKey: string
  icon: LucideIcon
  subItems?: SubItem[]
}

/** Root path `/` must match exactly — `startsWith('/' + '/')` would be wrong. */
function isSubPathActive(pathname: string, sub: SubItem): boolean {
  if (sub.action) return false
  if (sub.path === '/') return pathname === '/'
  return pathname === sub.path || pathname.startsWith(sub.path + '/')
}

type SidebarProps = {
  /** Off-canvas drawer visibility (all screen sizes) — controlled by LayoutContent's hamburger button. */
  open?: boolean
  onClose?: () => void
}

/** Off-canvas navigation drawer (mobile + desktop). Opens over the page from the left. */
export default function Sidebar({ open = false, onClose }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { user, logout, canView } = useAuth()

  const handleLogout = async () => {
    await logout()
    router.replace('/login')
  }
  /** Parent `path` of the one open submenu, or `null` (accordion: only one at a time). */
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [theme, setTheme] = useState<'light' | 'dark'>('dark')
  const { profile: businessProfile } = useBusinessProfile()
  const businessName = businessProfile.businessName
  const logoUrl = businessProfile.logoUrl
  const hasLogo = Boolean(logoUrl.trim())
  const businessInitials = getBusinessNameInitials(businessName)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY) as 'light' | 'dark' | null
      if (stored === 'dark' || stored === 'light') {
        setTheme(stored)
      }
    } catch {}
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {}
  }, [theme])

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))

  const menuItems: MenuItem[] = useMemo(() => {
    const settingsSubItems: SubItem[] = [
      { name: 'Variants', path: '/settings/variants', pageKey: 'settings-variants' },
      { name: 'Measurements', path: '/settings/measurements', pageKey: 'settings-measurements' },
      { name: 'Shopify Stores', path: '/settings/shopify-stores', pageKey: 'settings-shopify-stores' },
      ...(user?.role === 'admin'
        ? [{ name: 'Users and Access', path: '/settings/users-access', pageKey: 'settings-users-access' }]
        : []),
      { name: 'Profile', path: '/profile', pageKey: 'settings' },
      { name: 'Dark', path: '#', pageKey: 'settings', action: 'theme' },
      { name: 'Sign out', path: '#', pageKey: 'settings', action: 'logout' },
    ]
    const all: MenuItem[] = [
      {
        name: 'Dashboard',
        path: '/',
        pageKey: 'dashboard',
        icon: LayoutDashboard,
      },
      {
        name: 'Products Details',
        path: '/products-details',
        pageKey: 'products-details',
        icon: Package,
      },
      {
        name: 'Women Size Chart',
        path: '/women-size-chart',
        pageKey: 'women-size-chart',
        icon: Shirt,
      },
      {
        name: 'Kids Size Chart',
        path: '/kids-size-chart',
        pageKey: 'kids-size-chart',
        icon: Baby,
      },
      {
        name: 'POS Stock',
        path: '/pos-stock',
        pageKey: 'pos-stock',
        icon: Warehouse,
      },
      {
        name: 'STR Stock',
        path: '/str-stock',
        pageKey: 'str-stock',
        icon: ClipboardList,
      },
      {
        name: 'Settings',
        path: '/settings',
        pageKey: 'settings',
        icon: Settings,
        subItems: settingsSubItems,
      },
    ]
    return all
      .map((item) => {
        if (!item.subItems?.length) return item
        const visibleSubs = item.subItems.filter((sub) => canView(sub.pageKey))
        return { ...item, subItems: visibleSubs.length > 0 ? visibleSubs : undefined }
      })
      .filter((item) => {
        const parentVisible = canView(item.pageKey)
        if (!item.subItems?.length) return parentVisible
        return parentVisible || (item.subItems?.length ?? 0) > 0
      })
  }, [user?.role, canView])

  const hasActiveSubItem = useCallback(
    (item: MenuItem) => item.subItems?.some((sub) => isSubPathActive(pathname, sub)) ?? false,
    [pathname]
  )

  useLayoutEffect(() => {
    const match = menuItems.find(
      (item) =>
        !!item.subItems?.length &&
        (pathname === item.path || hasActiveSubItem(item))
    )
    setOpenMenu(match?.path ?? null)
  }, [pathname, hasActiveSubItem, menuItems])

  const toggleExpand = (path: string) => {
    setOpenMenu((prev) => (prev === path ? null : path))
  }

  // Drawer open: lock page scroll behind the overlay + close on Escape.
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] transform flex-col bg-white shadow-xl transition-transform duration-200 ease-out dark:bg-gray-800 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Main navigation"
        aria-hidden={!open}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <BusinessBrandMark businessName={businessName} logoUrl={logoUrl} size="sm" />
            {hasLogo ? (
              <span
                className="text-lg font-bold text-primary-600 dark:text-primary-400 tracking-tight shrink-0"
                title={businessName}
              >
                {businessInitials}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-gray-600 hover:bg-primary-50 hover:text-primary-600 dark:text-gray-300 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 shrink-0"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <nav className="flex-1 mt-2 min-h-0 overflow-y-auto overflow-x-hidden" aria-label="Sidebar menu">
          <ul className="space-y-0">
            {menuItems.map((item) => {
              const Icon = item.icon
              const hasSubItems = item.subItems && item.subItems.length > 0
              const isExpanded = openMenu === item.path
              const isParentActive =
                pathname === item.path ||
                (hasSubItems ? hasActiveSubItem(item) : pathname.startsWith(item.path + '/'))
              const isActive =
                hasSubItems ? isParentActive : pathname === item.path || pathname.startsWith(item.path + '/')

              return (
                <li key={item.pageKey}>
                  <div
                    className={`flex items-center justify-between px-6 py-3 text-gray-700 dark:text-gray-300 hover:bg-primary-50 dark:hover:bg-gray-700 hover:text-primary-600 dark:hover:text-primary-400 transition-colors ${
                      isActive && !hasSubItems ? 'bg-primary-50 dark:bg-gray-700 text-primary-600 dark:text-primary-400 border-r-4 border-primary-600' : ''
                    } ${isActive && hasSubItems ? 'bg-primary-50/70 dark:bg-gray-700/70 text-primary-600 dark:text-primary-400 border-r-4 border-primary-600' : ''}`}
                  >
                    <Link
                      href={item.path}
                      prefetch={false}
                      onClick={onClose}
                      className="flex flex-1 items-center min-w-0"
                      aria-current={pathname === item.path ? 'page' : undefined}
                    >
                      <Icon className="w-5 h-5 shrink-0 mr-3" aria-hidden />
                      <span className="font-medium truncate">{item.name}</span>
                    </Link>
                    {hasSubItems && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          toggleExpand(item.path)
                        }}
                        className="ml-2 shrink-0 p-1 rounded hover:bg-primary-100 dark:hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500"
                        aria-expanded={isExpanded}
                        aria-label={isExpanded ? 'Collapse submenu' : 'Expand submenu'}
                      >
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>
                  {hasSubItems && item.subItems && (
                    <div
                      className="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none"
                      style={{ gridTemplateRows: isExpanded ? '1fr' : '0fr' }}
                      aria-hidden={!isExpanded}
                    >
                      <div className="overflow-hidden min-h-0">
                        <ul className="bg-gray-50 dark:bg-gray-700/50">
                          {item.subItems.map((sub) => {
                            if (sub.action === 'theme') {
                              return (
                                <li key="theme">
                                  <button
                                    type="button"
                                    onClick={toggleTheme}
                                    className="flex w-full items-center gap-2 px-6 py-2 pl-14 text-xs text-gray-600 dark:text-gray-300 hover:bg-primary-50 dark:hover:bg-gray-700 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
                                    aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                                  >
                                    {theme === 'light' ? <Moon className="w-4 h-4 shrink-0" /> : <Sun className="w-4 h-4 shrink-0" />}
                                    {theme === 'light' ? 'Dark' : 'Light'}
                                  </button>
                                </li>
                              )
                            }
                            if (sub.action === 'logout') {
                              return (
                                <li key="logout">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose?.()
                                      void handleLogout()
                                    }}
                                    className="flex w-full items-center gap-2 px-6 py-2 pl-14 text-xs text-gray-600 dark:text-gray-300 hover:bg-red-50 dark:hover:bg-gray-700 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                                    aria-label="Sign out"
                                  >
                                    <LogOut className="w-4 h-4 shrink-0" />
                                    Sign out
                                  </button>
                                </li>
                              )
                            }
                            const isSubActive = isSubPathActive(pathname, sub)
                            return (
                              <li key={sub.pageKey}>
                                <Link
                                  href={sub.path}
                                  prefetch={false}
                                  onClick={onClose}
                                  className={`flex px-6 py-2 pl-14 text-xs text-gray-600 dark:text-gray-300 hover:bg-primary-50 dark:hover:bg-gray-700 hover:text-primary-600 dark:hover:text-primary-400 transition-colors ${
                                    isSubActive
                                      ? 'bg-primary-50 dark:bg-gray-700 text-primary-600 dark:text-primary-400 font-medium'
                                      : ''
                                  }`}
                                  aria-current={isSubActive ? 'page' : undefined}
                                >
                                  {sub.name}
                                </Link>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </nav>
      </aside>
    </>
  )
}
