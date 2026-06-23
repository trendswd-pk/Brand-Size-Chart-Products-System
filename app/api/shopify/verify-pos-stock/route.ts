import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { fetchAllShopifySkus, normalizeShopifySku, type ShopifyProductStatus, type ShopifySkuIndex } from '@/lib/shopify'
import type { PosStockShopifyStatus } from '@/lib/posStockShopify'
import { applyPosStockShopifyStatuses } from '@/lib/posStockServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const POS_STOCK_PAGE_KEY = 'pos-stock'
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

async function canEditPosStock(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  if (role === 'viewer') return false
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_edit')
    .eq('user_id', userId)
    .eq('page_key', POS_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_edit
}

function mapShopifyStatus(productStatus: ShopifyProductStatus): PosStockShopifyStatus {
  if (productStatus === 'DRAFT') return 'draft_on_shopify'
  if (productStatus === 'ARCHIVED') return 'archived_on_shopify'
  return 'on_shopify'
}

function resolvePosStockShopifyStatus(sku: string, shopifySkus: ShopifySkuIndex): PosStockShopifyStatus {
  const key = normalizeShopifySku(sku)
  if (!key) return 'no_sku'
  const info = shopifySkus.get(key)
  if (!info) return 'not_on_shopify'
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
  return info.onHandQuantity
}

function resolveShopifyAvailableQuantity(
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

function resolveShopifyCommittedQuantity(
  sku: string,
  shopifySkus: ShopifySkuIndex,
  shopify_status: PosStockShopifyStatus
): number | null {
  if (shopify_status === 'no_sku' || shopify_status === 'not_on_shopify') return null
  const key = normalizeShopifySku(sku)
  if (!key) return null
  const info = shopifySkus.get(key)
  if (!info) return null
  return info.committedQuantity
}

type PosStockRow = {
  id: string
  sku: string | null
}

async function fetchPosStockRows(ids?: string[]): Promise<PosStockRow[]> {
  const admin = getSupabaseAdmin()

  if (ids && ids.length > 0) {
    const all: PosStockRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin.from('pos_stock').select('id, sku').in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as PosStockRow[]))
    }
    return all
  }

  const all: PosStockRow[] = []
  let from = 0

  while (true) {
    const { data, error } = await admin
      .from('pos_stock')
      .select('id, sku')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)

    if (error) throw new Error(error.message)

    const batch = (data ?? []) as PosStockRow[]
    all.push(...batch)
    if (batch.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }

  return all
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditPosStock(session.userId, session.role))) return forbidden()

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
    const shopifySkus = await fetchAllShopifySkus()
    const rows = await fetchPosStockRows(ids)
    const checkedAt = new Date().toISOString()

    let onShopify = 0
    let notOnShopify = 0
    let noSku = 0
    let draftOnShopify = 0
    let archivedOnShopify = 0

    const updates = rows.map((row) => {
      const shopify_status = resolvePosStockShopifyStatus(String(row.sku ?? ''), shopifySkus)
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
      }
      return {
        id: row.id,
        shopify_status,
        shopify_quantity: resolveShopifyQuantity(String(row.sku ?? ''), shopifySkus, shopify_status),
        shopify_available_quantity: resolveShopifyAvailableQuantity(String(row.sku ?? ''), shopifySkus, shopify_status),
        shopify_committed_quantity: resolveShopifyCommittedQuantity(String(row.sku ?? ''), shopifySkus, shopify_status),
        shopify_checked_at: checkedAt,
      }
    })

    await applyPosStockShopifyStatuses(updates)

    return NextResponse.json(
      {
        checked: updates.length,
        onShopify,
        notOnShopify,
        noSku,
        draftOnShopify,
        archivedOnShopify,
        shopifySkuCount: shopifySkus.size,
        updates,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Shopify verification failed.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
