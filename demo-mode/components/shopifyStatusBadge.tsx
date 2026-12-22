import { formatPosStockShopifyStatus } from '@/lib/posStockShopify'

/**
 * High-contrast Shopify status chip.
 * Class strings live here so Tailwind’s content scan (components/) always emits them —
 * lib-only class strings alone can be purged and vanish in dark mode.
 */
const SHOPIFY_STATUS_BADGE_CLASS: Record<string, string> = {
  on_shopify:
    'bg-emerald-100 text-emerald-950 ring-1 ring-inset ring-emerald-600/30 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-400/40',
  draft_on_shopify:
    'bg-amber-100 text-amber-950 ring-1 ring-inset ring-amber-600/30 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-400/40',
  archived_on_shopify:
    'bg-gray-200 text-gray-900 ring-1 ring-inset ring-gray-500/30 dark:bg-gray-700 dark:text-gray-50 dark:ring-gray-400/40',
  not_on_shopify:
    'bg-red-100 text-red-950 ring-1 ring-inset ring-red-600/30 dark:bg-red-950 dark:text-red-100 dark:ring-red-400/40',
  brand_mismatch:
    'bg-orange-100 text-orange-950 ring-1 ring-inset ring-orange-600/30 dark:bg-orange-950 dark:text-orange-100 dark:ring-orange-400/40',
  no_sku:
    'bg-gray-200 text-gray-800 ring-1 ring-inset ring-gray-500/30 dark:bg-gray-700 dark:text-gray-100 dark:ring-gray-400/30',
  unchecked:
    'bg-gray-100 text-gray-700 ring-1 ring-inset ring-gray-400/40 dark:bg-gray-800 dark:text-gray-200 dark:ring-gray-500/40',
}

export function shopifyStatusBadgeClass(status: string | null | undefined): string {
  const key = status && status in SHOPIFY_STATUS_BADGE_CLASS ? status : 'unchecked'
  return SHOPIFY_STATUS_BADGE_CLASS[key] ?? SHOPIFY_STATUS_BADGE_CLASS.unchecked
}

export function ShopifyStatusBadge({ status }: { status: string | null | undefined }) {
  const { label } = formatPosStockShopifyStatus(status)
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${shopifyStatusBadgeClass(status)}`}
    >
      {label}
    </span>
  )
}
