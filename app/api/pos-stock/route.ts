import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import {
  fetchAllPosStockServer,
  fetchPosStockPageServer,
  queryPosStockListServer,
  queryPosStockMatchingIdsServer,
  queryPosStockMatchingRowsServer,
  type PosStockListFiltersInput,
  type PosStockListSortInput,
  type PosStockShopifyStatusFilter,
} from '@/lib/posStockServer'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 300

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const POS_STOCK_PAGE_KEY = 'pos-stock'

const SHOPIFY_STATUS_VALUES = new Set<PosStockShopifyStatusFilter>([
  'all',
  'on_shopify',
  'not_on_shopify',
  'brand_mismatch',
  'no_sku',
  'unchecked',
])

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

async function canViewPosStock(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view')
    .eq('user_id', userId)
    .eq('page_key', POS_STOCK_PAGE_KEY)
    .maybeSingle()
  return !!data?.can_view
}

function parseBool(raw: string | null): boolean {
  if (!raw) return false
  return raw === '1' || raw.toLowerCase() === 'true' || raw.toLowerCase() === 'yes'
}

function parseListQuery(searchParams: URLSearchParams): {
  page: number
  pageSize: number
  allowLargePageSize: boolean
  search: string
  filters: PosStockListFiltersInput
  columnFilters: Record<string, string>
  sort: PosStockListSortInput
} {
  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1)
  const allowLargePageSize = parseBool(searchParams.get('batch'))
  const pageSize = Math.max(1, Number(searchParams.get('pageSize') ?? 50) || 50)
  const search = String(searchParams.get('q') ?? searchParams.get('search') ?? '')
  const shopifyRaw = String(searchParams.get('shopifyStatus') ?? 'all') as PosStockShopifyStatusFilter
  const shopifyStatus = SHOPIFY_STATUS_VALUES.has(shopifyRaw) ? shopifyRaw : 'all'

  const filters: PosStockListFiltersInput = {
    shopifyStatus,
    hideZeroQuantity: parseBool(searchParams.get('hideZeroQuantity')),
    hideZeroShopifyOnHand: parseBool(searchParams.get('hideZeroShopifyOnHand')),
    hideZeroShopifyAvailable: parseBool(searchParams.get('hideZeroShopifyAvailable')),
    hideZeroShopifyCommitted: parseBool(searchParams.get('hideZeroShopifyCommitted')),
    hideZeroNetQty: parseBool(searchParams.get('hideZeroNetQty')),
    notListedOnAnyWebsite: parseBool(searchParams.get('notListedOnAnyWebsite')),
    stuff: String(searchParams.get('stuff') ?? '').trim(),
    category: String(searchParams.get('category') ?? '').trim(),
    brand: String(searchParams.get('brand') ?? '').trim(),
  }

  const columnFilters: Record<string, string> = {}
  for (const [key, value] of searchParams.entries()) {
    if (!key.startsWith('cf_')) continue
    const colKey = key.slice(3)
    if (!colKey) continue
    columnFilters[colKey] = value
  }

  let sort: PosStockListSortInput = null
  const sortRaw = String(searchParams.get('sort') ?? '').trim()
  if (sortRaw) {
    const [key, directionRaw] = sortRaw.split(':')
    const direction = directionRaw === 'desc' ? 'desc' : 'asc'
    if (key) sort = { key, direction }
  }

  return { page, pageSize, allowLargePageSize, search, filters, columnFilters, sort }
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canViewPosStock(session.userId, session.role))) return forbidden()

  try {
    const { searchParams } = new URL(request.url)
    const wantsAll = searchParams.get('all') === '1'
    const offsetRaw = searchParams.get('offset')
    const limitRaw = searchParams.get('limit')
    const listMode = searchParams.get('list') === '1' || searchParams.has('page')
    const idsMode = searchParams.get('ids') === '1'
    const exportMode = searchParams.get('export') === '1'

    if (listMode || idsMode || exportMode) {
      const parsed = parseListQuery(searchParams)
      const base = {
        search: parsed.search,
        filters: parsed.filters,
        columnFilters: parsed.columnFilters,
        sort: parsed.sort,
      }

      if (idsMode) {
        const ids = await queryPosStockMatchingIdsServer(base)
        return NextResponse.json({ ids, totalCount: ids.length }, { headers: NO_STORE_HEADERS })
      }

      if (exportMode) {
        const rows = await queryPosStockMatchingRowsServer(base)
        return NextResponse.json({ rows, totalCount: rows.length }, { headers: NO_STORE_HEADERS })
      }

      const result = await queryPosStockListServer({
        page: parsed.page,
        pageSize: parsed.pageSize,
        allowLargePageSize: parsed.allowLargePageSize,
        ...base,
        countMode: 'exact',
      })
      return NextResponse.json(result, { headers: NO_STORE_HEADERS })
    }

    // Progressive / paged load (legacy full-catalog hydrate).
    if (!wantsAll && (offsetRaw !== null || limitRaw !== null)) {
      const offset = Math.max(0, Number(offsetRaw ?? 0) || 0)
      const limit = Math.min(1000, Math.max(1, Number(limitRaw ?? 1000) || 1000))
      const page = await fetchPosStockPageServer(offset, limit)
      return NextResponse.json(page, { headers: NO_STORE_HEADERS })
    }

    if (wantsAll) {
      const items = await fetchAllPosStockServer()
      return NextResponse.json({ items, total: items.length }, { headers: NO_STORE_HEADERS })
    }

    // Default: Courier-style first page.
    const page = await queryPosStockListServer({ page: 1, pageSize: 50, countMode: 'exact' })
    return NextResponse.json(page, { headers: NO_STORE_HEADERS })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load POS stock.' },
      { status: 500, headers: NO_STORE_HEADERS }
    )
  }
}
