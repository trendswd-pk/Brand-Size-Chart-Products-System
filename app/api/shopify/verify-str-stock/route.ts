import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import {
  fetchAllShopifySkus,
  normalizeShopifySku,
  shopifyVariantAdminUrl,
  type ShopifyProductStatus,
  type ShopifySkuIndex,
} from '@/lib/shopify'
import { brandMatchesShopifyVendor } from '@/lib/shopifyBrandMatch'
import type { PosStockShopifyStatus } from '@/lib/posStockShopify'
import { applyStrStockShopifyStatuses } from '@/lib/strStockServer'
import { attachPosBrandsToStrRows } from '@/lib/strStockBrand'
import { groupRowsByBrandStore } from '@/lib/posStockBrandStores'
import { shopifyStoreErrorStatus } from '@/lib/shopifyStoreAction'
import { runWithShopifyStoreDomain } from '@/lib/shopifyStoreContext'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const STR_STOCK_PAGE_KEY = 'str-stock'
const FETCH_PAGE_SIZE = 1000

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
}

function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE_HEADERS })
}

async function getSession(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

async function canEdit(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', STR_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_edit
}

function mapShopifyStatus(productStatus: ShopifyProductStatus): PosStockShopifyStatus {
  if (productStatus === 'DRAFT') return 'draft_on_shopify'
  if (productStatus === 'ARCHIVED') return 'archived_on_shopify'
  return 'on_shopify'
}

function resolveStatus(sku: string, brand: string, shopifySkus: ShopifySkuIndex): PosStockShopifyStatus {
  const key = normalizeShopifySku(sku)
  if (!key) return 'no_sku'
  const info = shopifySkus.get(key)
  if (!info) return 'not_on_shopify'
  if (brand.trim() && info.vendor && !brandMatchesShopifyVendor(brand, info.vendor)) {
    return 'brand_mismatch'
  }
  return mapShopifyStatus(info.productStatus)
}

function resolveShopifyQuantity(
  sku: string,
  shopifySkus: ShopifySkuIndex,
  shopify_status: PosStockShopifyStatus
): number | null {
  if (shopify_status === 'no_sku' || shopify_status === 'not_on_shopify') return null
  const key = normalizeShopifySku(sku)
  if (!key) return null
  const info = shopifySkus.get(key)
  if (!info) return null
  return info.availableQuantity
}

function resolveShopifyAdminUrl(
  sku: string,
  shopifySkus: ShopifySkuIndex,
  shopify_status: PosStockShopifyStatus
): string | null {
  if (shopify_status === 'no_sku' || shopify_status === 'not_on_shopify') return null
  const key = normalizeShopifySku(sku)
  if (!key) return null
  const info = shopifySkus.get(key)
  if (!info) return null
  return shopifyVariantAdminUrl(info.productId, info.variantId)
}

type StrRow = { id: string; sku: string | null }

async function fetchStrRows(ids?: string[]): Promise<StrRow[]> {
  const admin = getSupabaseAdmin()
  if (ids && ids.length > 0) {
    const all: StrRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin.from('str_stock').select('id, sku').in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as StrRow[]))
    }
    return all
  }

  const all: StrRow[] = []
  let from = 0
  while (true) {
    const { data, error } = await admin
      .from('str_stock')
      .select('id, sku')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as StrRow[]
    all.push(...batch)
    if (batch.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }
  return all
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEdit(session.userId, session.role))) return forbidden()

  let ids: string[] | undefined
  try {
    const body = (await request.json().catch(() => ({}))) as { ids?: string[] }
    if (Array.isArray(body.ids) && body.ids.length > 0) {
      ids = body.ids.filter((id) => typeof id === 'string' && id.trim())
    }
  } catch {
    ids = undefined
  }

  try {
    const stores = await listShopifyStoresServer()
    if (stores.length === 0) {
      throw new Error('Connect a Shopify store in Settings → Shopify Stores first.')
    }

    const rows = await attachPosBrandsToStrRows(await fetchStrRows(ids))
    const { groups, unmatched } = groupRowsByBrandStore(rows, stores)
    const checkedAt = new Date().toISOString()

    let onShopify = 0
    let notOnShopify = 0
    let noSku = 0
    let draftOnShopify = 0
    let archivedOnShopify = 0
    let brandMismatch = 0
    let shopifySkuCount = 0
    const updates: Array<{
      id: string
      shopify_status: PosStockShopifyStatus
      shopify_quantity: number | null
      shopify_admin_url: string | null
      shopify_checked_at: string
    }> = []
    const storeSummaries: Array<{ storeName: string; storeDomain: string; checked: number; brands: string[] }> = []

    for (const group of groups) {
      const shopifySkus = await runWithShopifyStoreDomain(group.store.domain, () => fetchAllShopifySkus())
      shopifySkuCount += shopifySkus.size
      const brands = [...new Set(group.rows.map((row) => String(row.brand ?? '').trim()).filter(Boolean))]

      for (const row of group.rows) {
        const sku = String(row.sku ?? '')
        const brand = String(row.brand ?? '')
        const shopify_status = resolveStatus(sku, brand, shopifySkus)
        switch (shopify_status) {
          case 'on_shopify':
            onShopify++
            break
          case 'not_on_shopify':
            notOnShopify++
            break
          case 'no_sku':
            noSku++
            break
          case 'draft_on_shopify':
            draftOnShopify++
            break
          case 'archived_on_shopify':
            archivedOnShopify++
            break
          case 'brand_mismatch':
            brandMismatch++
            break
        }
        updates.push({
          id: row.id,
          shopify_status,
          shopify_quantity: resolveShopifyQuantity(sku, shopifySkus, shopify_status),
          shopify_admin_url: resolveShopifyAdminUrl(sku, shopifySkus, shopify_status),
          shopify_checked_at: checkedAt,
        })
      }

      storeSummaries.push({
        storeName: group.store.shop_name || group.store.domain,
        storeDomain: group.store.domain,
        checked: group.rows.length,
        brands,
      })
    }

    await applyStrStockShopifyStatuses(updates)

    return NextResponse.json(
      {
        checked: updates.length,
        onShopify,
        notOnShopify,
        noSku,
        draftOnShopify,
        archivedOnShopify,
        brandMismatch,
        skippedUnmatchedBrand: unmatched.length,
        shopifySkuCount,
        updates,
        stores: storeSummaries,
        storeName: storeSummaries.map((entry) => entry.storeName).join(', '),
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Shopify verification failed.'
    return NextResponse.json({ error: message }, { status: shopifyStoreErrorStatus(message), headers: NO_STORE_HEADERS })
  }
}
