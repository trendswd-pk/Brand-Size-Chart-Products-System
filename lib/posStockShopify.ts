export const POS_STOCK_SHOPIFY_STATUSES = [
  'on_shopify',
  'draft_on_shopify',
  'archived_on_shopify',
  'not_on_shopify',
  'no_sku',
] as const

export type PosStockShopifyStatus = (typeof POS_STOCK_SHOPIFY_STATUSES)[number]

export type PosStockShopifyStatusUpdate = {
  id: string
  shopify_status: string
  shopify_quantity: number | null
  shopify_available_quantity: number | null
  shopify_committed_quantity: number | null
  shopify_checked_at: string
}

export type VerifyPosStockShopifyResult = {
  checked: number
  onShopify: number
  notOnShopify: number
  noSku: number
  draftOnShopify: number
  archivedOnShopify: number
  shopifySkuCount: number
  updates: PosStockShopifyStatusUpdate[]
}

export function formatPosStockShopifyStatus(status: string | null | undefined): {
  label: string
  badgeClass: string
} {
  switch (status) {
    case 'on_shopify':
      return {
        label: 'On Shopify',
        badgeClass:
          'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
      }
    case 'draft_on_shopify':
      return {
        label: 'Draft',
        badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
      }
    case 'archived_on_shopify':
      return {
        label: 'Archived',
        badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
      }
    case 'not_on_shopify':
      return {
        label: 'Not on Shopify',
        badgeClass: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
      }
    case 'no_sku':
      return {
        label: 'No SKU',
        badgeClass: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
      }
    default:
      return {
        label: 'Not checked',
        badgeClass: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
      }
  }
}

export async function verifyPosStockWithShopify(input?: {
  ids?: string[]
}): Promise<VerifyPosStockShopifyResult> {
  const res = await fetch('/api/shopify/verify-pos-stock', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input ?? {}),
  })

  const payload = (await res.json().catch(() => ({}))) as VerifyPosStockShopifyResult & { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Shopify verification failed.')
  }
  return {
    ...payload,
    updates: Array.isArray(payload.updates) ? payload.updates : [],
  }
}

export type PushNetQtyToShopifyResult = {
  updated: number
  skippedNoSku: number
  skippedNoCommitted: number
  skippedNotOnShopify: number
  skippedNotActiveOnShopify: number
  updates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }>
}

export async function pushNetQtyToShopify(input?: {
  ids?: string[]
}): Promise<PushNetQtyToShopifyResult> {
  const res = await fetch('/api/shopify/push-net-qty', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input ?? {}),
  })

  const payload = (await res.json().catch(() => ({}))) as PushNetQtyToShopifyResult & { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to push Net Qty to Shopify.')
  }

  return {
    ...payload,
    updates: Array.isArray(payload.updates) ? payload.updates : [],
  }
}

export type PushVariantDetailsFields = 'barcode' | 'prices' | 'all'

export type PushVariantDetailsToShopifyResult = {
  updated: number
  skippedNoSku: number
  skippedNoData: number
  skippedNotOnShopify: number
  skippedNotActiveOnShopify: number
  fields?: PushVariantDetailsFields
  ids: string[]
}

export async function pushVariantDetailsToShopify(input?: {
  ids?: string[]
  fields?: PushVariantDetailsFields
}): Promise<PushVariantDetailsToShopifyResult> {
  const res = await fetch('/api/shopify/push-variant-details', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input ?? {}),
  })

  const payload = (await res.json().catch(() => ({}))) as PushVariantDetailsToShopifyResult & { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to push variant details to Shopify.')
  }

  return {
    ...payload,
    ids: Array.isArray(payload.ids) ? payload.ids : [],
  }
}

export async function pushBarcodeToShopify(input?: {
  ids?: string[]
}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'barcode' })
}

export async function pushPricesToShopify(input?: {
  ids?: string[]
}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'prices' })
}
