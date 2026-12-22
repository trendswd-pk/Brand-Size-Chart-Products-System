/** Page keys used for user_permissions. Must match database/schema.sql and the sidebar. */
export const PAGE_KEYS = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'products-details', label: 'Products Details' },
  { key: 'women-size-chart', label: 'Women Size Chart' },
  { key: 'kids-size-chart', label: 'Kids Size Chart' },
  { key: 'pos-stock', label: 'POS Stock' },
  { key: 'str-stock', label: 'STR Stock' },
  { key: 'settings', label: 'Settings' },
  { key: 'settings-variants', label: 'Variants' },
  { key: 'settings-measurements', label: 'Measurements' },
  { key: 'settings-shopify-stores', label: 'Shopify Stores' },
  { key: 'settings-users-access', label: 'Users and Access' },
] as const

export type PageKey = (typeof PAGE_KEYS)[number]['key']

export type PermissionRow = {
  page_key: string
  can_view: boolean
  can_edit: boolean
  can_delete: boolean
}

/** Map pathname to permission page_key. Used for sidebar and route guard. */
export function getPageKeyFromPath(pathname: string): PageKey | null {
  if (!pathname || pathname === '/') return 'dashboard'
  if (pathname === '/dashboard') return 'dashboard'
  if (pathname === '/products-details') return 'products-details'
  if (pathname === '/women-size-chart') return 'women-size-chart'
  if (pathname === '/kids-size-chart') return 'kids-size-chart'
  if (pathname === '/pos-stock') return 'pos-stock'
  if (pathname === '/str-stock') return 'str-stock'
  if (pathname === '/settings/users-access') return 'settings-users-access'
  if (pathname === '/settings/variants') return 'settings-variants'
  if (pathname === '/settings/measurements') return 'settings-measurements'
  if (pathname === '/settings/shopify-stores') return 'settings-shopify-stores'
  if (pathname === '/settings') return 'settings'
  if (pathname === '/profile') return 'settings'
  return null
}

const PAGE_KEY_TO_PATH: Record<PageKey, string> = {
  dashboard: '/',
  'products-details': '/products-details',
  'women-size-chart': '/women-size-chart',
  'kids-size-chart': '/kids-size-chart',
  'pos-stock': '/pos-stock',
  'str-stock': '/str-stock',
  settings: '/settings',
  'settings-variants': '/settings/variants',
  'settings-measurements': '/settings/measurements',
  'settings-shopify-stores': '/settings/shopify-stores',
  'settings-users-access': '/settings/users-access',
}

/** Return first path the user has view access to, or `null` if none (avoid redirect loops). */
export function getFirstViewablePath(canView: (pageKey: string) => boolean): string | null {
  for (const { key } of PAGE_KEYS) {
    if (canView(key)) return PAGE_KEY_TO_PATH[key]
  }
  return null
}

export function canViewPage(
  pageKey: string,
  user: { role: string } | null | undefined,
  permissions: PermissionRow[] | null | undefined
): boolean {
  if (!user) return false
  if (user.role === 'admin') return true
  const entry = permissions?.find((row) => row.page_key === pageKey)
  return !!entry?.can_view
}

/** Pick a safe post-login or post-denial path from permissions (never logs the user out). */
export function resolveAuthRedirectPath(
  requestedPath: string,
  user: { role: string } | null | undefined,
  permissions: PermissionRow[] | null | undefined
): string {
  const canView = (pageKey: string) => canViewPage(pageKey, user, permissions)
  const pageKey = getPageKeyFromPath(requestedPath)
  if (pageKey && canView(pageKey)) return requestedPath
  return getFirstViewablePath(canView) ?? '/access-denied'
}
