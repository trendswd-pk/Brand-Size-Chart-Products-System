export const POS_STOCK_SHOPIFY_STATUSES = [
  'on_shopify',
  'draft_on_shopify',
  'archived_on_shopify',
  'not_on_shopify',
  'brand_mismatch',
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
  brandMismatch: number
  skippedUnmatchedBrand: number
  shopifySkuCount: number
  updates: PosStockShopifyStatusUpdate[]
  storeName?: string
  storeDomain?: string
  stores?: Array<{ storeName: string; storeDomain: string; checked: number; brands: string[] }>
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
          'bg-emerald-200 text-emerald-950 dark:bg-emerald-900 dark:text-emerald-50',
      }
    case 'draft_on_shopify':
      return {
        label: 'Draft',
        badgeClass: 'bg-amber-200 text-amber-950 dark:bg-amber-900 dark:text-amber-50',
      }
    case 'archived_on_shopify':
      return {
        label: 'Archived',
        badgeClass: 'bg-gray-200 text-gray-900 dark:bg-gray-600 dark:text-gray-50',
      }
    case 'not_on_shopify':
      return {
        label: 'Not on Shopify',
        badgeClass: 'bg-red-200 text-red-950 dark:bg-red-900 dark:text-red-50',
      }
    case 'brand_mismatch':
      return {
        label: 'Brand mismatch',
        badgeClass: 'bg-orange-200 text-orange-950 dark:bg-orange-900 dark:text-orange-50',
      }
    case 'no_sku':
      return {
        label: 'No SKU',
        badgeClass: 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100',
      }
    default:
      return {
        label: 'Not checked',
        badgeClass: 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200',
      }
  }
}

export async function verifyPosStockWithShopify(input: {
  ids?: string[]
  storeId?: string
} = {}): Promise<VerifyPosStockShopifyResult> {
  const res = await fetch('/api/shopify/verify-pos-stock', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  const payload = (await res.json().catch(() => ({}))) as VerifyPosStockShopifyResult & { error?: string }
  if (!res.ok) {
    throw new Error(payload.error || 'Shopify verification failed.')
  }
  return {
    ...payload,
    brandMismatch: Number(payload.brandMismatch ?? 0),
    skippedUnmatchedBrand: Number(payload.skippedUnmatchedBrand ?? 0),
    updates: Array.isArray(payload.updates) ? payload.updates : [],
  }
}

export type PushNetQtyToShopifyResult = {
  updated: number
  skippedNoSku: number
  skippedNoCommitted: number
  skippedNotOnShopify: number
  skippedNotActiveOnShopify: number
  skippedUnmatchedBrand?: number
  updates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }>
  storeName?: string
  storeDomain?: string
}

export async function pushNetQtyToShopify(input: {
  ids?: string[]
  storeId?: string
  brand?: string
} = {}): Promise<PushNetQtyToShopifyResult> {
  const res = await fetch('/api/shopify/push-net-qty', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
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
  skippedUnmatchedBrand?: number
  fields?: PushVariantDetailsFields
  ids: string[]
  storeName?: string
  storeDomain?: string
}

export async function pushVariantDetailsToShopify(input: {
  ids?: string[]
  fields?: PushVariantDetailsFields
  storeId?: string
  brand?: string
} = {}): Promise<PushVariantDetailsToShopifyResult> {
  const res = await fetch('/api/shopify/push-variant-details', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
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

export async function pushBarcodeToShopify(input: {
  ids?: string[]
  storeId?: string
  brand?: string
} = {}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'barcode' })
}

export async function pushPricesToShopify(input: {
  ids?: string[]
  storeId?: string
  brand?: string
} = {}): Promise<PushVariantDetailsToShopifyResult> {
  return pushVariantDetailsToShopify({ ...input, fields: 'prices' })
}
