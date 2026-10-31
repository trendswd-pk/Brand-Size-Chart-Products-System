import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { normalizeShopifySku } from '@/lib/shopify'
import {
  buildAdditiveAvailableQuantityUpdates,
  fetchShopifySkuInventoryIndex,
  setShopifyAvailableQuantities,
  type ShopifyInventoryQuantityUpdate,
} from '@/lib/shopifyInventoryPush'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const STR_STOCK_PAGE_KEY = 'str-stock'
const FETCH_PAGE_SIZE = 1000

/** Local statuses that mean the SKU was verified as present on Shopify (any product status). */
const ON_SHOPIFY_STATUSES = new Set(['on_shopify', 'draft_on_shopify', 'archived_on_shopify'])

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

async function canEditStrStock(userId: string, role: string): Promise<boolean> {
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

type StrStockPushRow = {
  id: string
  sku: string | null
  received_quantity: number
  shopify_status: string | null
}

async function fetchStrStockRowsForPush(ids?: string[]): Promise<StrStockPushRow[]> {
  const admin = getSupabaseAdmin()

  if (ids && ids.length > 0) {
    const all: StrStockPushRow[] = []
    const chunkSize = 500
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize)
      const { data, error } = await admin
        .from('str_stock')
        .select('id, sku, received_quantity, shopify_status')
        .in('id', chunk)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as StrStockPushRow[]))
    }
    return all
  }

  const all: StrStockPushRow[] = []
  let from = 0
  while (true) {
    const { data, error } = await admin
      .from('str_stock')
      .select('id, sku, received_quantity, shopify_status')
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as StrStockPushRow[]
    all.push(...batch)
    if (batch.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }
  return all
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canEditStrStock(session.userId, session.role))) return forbidden()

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
    const [rows, inventoryIndex] = await Promise.all([
      fetchStrStockRowsForPush(ids),
      fetchShopifySkuInventoryIndex(),
    ])
    const checkedAt = new Date().toISOString()
    const admin = getSupabaseAdmin()

    let updated = 0
    let skippedNoSku = 0
    let skippedZeroQty = 0
    let skippedNotOnShopify = 0
    let skippedNotVerified = 0

    // Aggregate by SKU so duplicate STR rows add once with summed received qty.
    type Agg = { addQty: number; ids: string[]; verified: boolean }
    const bySku = new Map<string, Agg>()

    for (const row of rows) {
      const skuKey = normalizeShopifySku(row.sku)
      if (!skuKey) {
        skippedNoSku++
        continue
      }
      const qty = Math.max(0, Math.trunc(Number(row.received_quantity) || 0))
      if (qty === 0) {
        skippedZeroQty++
        continue
      }
      const verified = ON_SHOPIFY_STATUSES.has(String(row.shopify_status ?? ''))
      const existing = bySku.get(skuKey)
      if (existing) {
        existing.addQty += qty
        existing.ids.push(row.id)
        existing.verified = existing.verified || verified
      } else {
        bySku.set(skuKey, { addQty: qty, ids: [row.id], verified })
      }
    }

    const inventoryUpdates: ShopifyInventoryQuantityUpdate[] = []
    const localUpdates: Array<{ ids: string[]; shopify_quantity: number }> = []
    let skusPushed = 0

    for (const [skuKey, agg] of bySku) {
      if (!agg.verified) {
        skippedNotVerified += agg.ids.length
        continue
      }
      const inventoryTarget = inventoryIndex.get(skuKey)
      if (!inventoryTarget) {
        skippedNotOnShopify += agg.ids.length
        continue
      }

      const quantityUpdates = buildAdditiveAvailableQuantityUpdates(inventoryTarget, agg.addQty)
      inventoryUpdates.push(...quantityUpdates)
      const newAvailable = quantityUpdates.reduce((sum, entry) => sum + entry.quantity, 0)
      localUpdates.push({ ids: agg.ids, shopify_quantity: newAvailable })
      updated += agg.ids.length
      skusPushed += 1
    }

    const uniqueInventoryUpdates = [
      ...new Map(
        inventoryUpdates.map((entry) => [`${entry.inventoryItemId}::${entry.locationId}`, entry] as const)
      ).values(),
    ]

    await setShopifyAvailableQuantities(uniqueInventoryUpdates)

    for (const entry of localUpdates) {
      const chunkSize = 100
      for (let i = 0; i < entry.ids.length; i += chunkSize) {
        const chunk = entry.ids.slice(i, i + chunkSize)
        const { error } = await admin
          .from('str_stock')
          .update({
            shopify_quantity: entry.shopify_quantity,
            shopify_checked_at: checkedAt,
          })
          .in('id', chunk)
        if (error) throw new Error(error.message)
      }
    }

    return NextResponse.json(
      {
        updated,
        skusPushed,
        skippedNoSku,
        skippedZeroQty,
        skippedNotOnShopify,
        skippedNotVerified,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to push STR stock to Shopify.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
