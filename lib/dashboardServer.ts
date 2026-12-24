import { getSupabaseAdmin } from '@/lib/supabase-server'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'
import { PRODUCT_STATUS } from '@/lib/productDetails'
import { SIZE_CHART_CATEGORY, SIZE_CHART_STATUS } from '@/lib/sizeCharts'
import type {
  DashboardBrandStock,
  DashboardChartRow,
  DashboardPayload,
  DashboardPosGroupCount,
  DashboardPosStockSection,
  DashboardProductRow,
  DashboardProductsSection,
  DashboardShopifySection,
  DashboardSizeChartsSection,
  DashboardStrStockSection,
} from '@/lib/dashboardTypes'

const PAGE_SIZE = 1000

type CountQuery = {
  eq: (column: string, value: string | number | boolean) => CountQuery
  is: (column: string, value: null) => CountQuery
  in: (column: string, values: string[]) => CountQuery
}

async function countRows(
  table: string,
  apply?: (query: CountQuery) => CountQuery
): Promise<number> {
  let query = getSupabaseAdmin().from(table).select('id', { count: 'exact', head: true }) as unknown as CountQuery
  if (apply) query = apply(query)
  const { count, error } = (await query) as unknown as { count: number | null; error: { message: string } | null }
  if (error) throw new Error(error.message)
  return count ?? 0
}

function asText(value: unknown): string {
  return String(value ?? '').trim()
}

function asInt(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? Math.trunc(n) : 0
}

function isMissingColumn(message: string, column: string): boolean {
  const text = message.toLowerCase()
  return text.includes(column.toLowerCase()) && (text.includes('column') || text.includes('schema cache'))
}

function mapProductRow(row: Record<string, unknown>): DashboardProductRow {
  const sizeChartId = asText(row.size_chart_id)
  const requiredRaw = row.size_chart_required
  const sizeChartRequired =
    requiredRaw === false || requiredRaw === 'false' || requiredRaw === 0 || requiredRaw === '0'
      ? false
      : requiredRaw === true || requiredRaw === 'true' || requiredRaw === 1 || requiredRaw === '1'
        ? true
        : Boolean(sizeChartId)
  return {
    id: asText(row.id),
    title: asText(row.title) || 'Untitled product',
    itemCode: asText(row.item_code),
    category: asText(row.category),
    status: asText(row.status) || PRODUCT_STATUS.pending,
    sizeChartRequired,
    hasSizeChart: Boolean(sizeChartId),
    updatedAt: asText(row.updated_at),
  }
}

async function fetchProductRows(select: string, limit: number, pendingChartOnly = false): Promise<DashboardProductRow[]> {
  let query = getSupabaseAdmin()
    .from('product_details')
    .select(select)
    .order('updated_at', { ascending: false })
    .limit(limit)
  if (pendingChartOnly) {
    query = query.eq('size_chart_required', true).is('size_chart_id', null)
  }
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => mapProductRow(row as unknown as Record<string, unknown>))
}

async function loadProductsSection(): Promise<DashboardProductsSection> {
  const [total, pending, processing, updated, women, kids] = await Promise.all([
    countRows('product_details'),
    countRows('product_details', (q) => q.eq('status', PRODUCT_STATUS.pending)),
    countRows('product_details', (q) => q.eq('status', PRODUCT_STATUS.processing)),
    countRows('product_details', (q) => q.eq('status', PRODUCT_STATUS.updated)),
    countRows('product_details', (q) => q.eq('category', 'Women')),
    countRows('product_details', (q) => q.eq('category', 'Kids')),
  ])

  const selectWithRequired =
    'id, title, item_code, category, status, size_chart_id, size_chart_required, updated_at'
  const selectWithoutRequired = 'id, title, item_code, category, status, size_chart_id, updated_at'

  let missingSizeChart = 0
  let recent: DashboardProductRow[] = []
  let needsChart: DashboardProductRow[] = []

  try {
    const [missing, recentRows, chartRows] = await Promise.all([
      countRows('product_details', (q) => q.eq('size_chart_required', true).is('size_chart_id', null)),
      fetchProductRows(selectWithRequired, 8),
      fetchProductRows(selectWithRequired, 6, true),
    ])
    missingSizeChart = missing
    recent = recentRows
    needsChart = chartRows
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!isMissingColumn(message, 'size_chart_required')) throw error
    recent = await fetchProductRows(selectWithoutRequired, 8)
    needsChart = recent.filter((row) => row.sizeChartRequired && !row.hasSizeChart).slice(0, 6)
    missingSizeChart = needsChart.length
  }

  return {
    total,
    pending,
    processing,
    updated,
    women,
    kids,
    missingSizeChart,
    recent,
    needsChart,
  }
}

async function loadSizeChartsSection(includeWomen: boolean, includeKids: boolean): Promise<DashboardSizeChartsSection> {
  const empty = { updated: 0, pending: 0, total: 0 }
  const women = includeWomen
    ? await (async () => {
        const [updated, pending] = await Promise.all([
          countRows('size_charts', (q) => q.eq('category', SIZE_CHART_CATEGORY.women).eq('status', SIZE_CHART_STATUS.updated)),
          countRows('size_charts', (q) => q.eq('category', SIZE_CHART_CATEGORY.women).eq('status', SIZE_CHART_STATUS.pending)),
        ])
        return { updated, pending, total: updated + pending }
      })()
    : empty
  const kids = includeKids
    ? await (async () => {
        const [updated, pending] = await Promise.all([
          countRows('size_charts', (q) => q.eq('category', SIZE_CHART_CATEGORY.kids).eq('status', SIZE_CHART_STATUS.updated)),
          countRows('size_charts', (q) => q.eq('category', SIZE_CHART_CATEGORY.kids).eq('status', SIZE_CHART_STATUS.pending)),
        ])
        return { updated, pending, total: updated + pending }
      })()
    : empty

  const categories = [
    ...(includeWomen ? [SIZE_CHART_CATEGORY.women] : []),
    ...(includeKids ? [SIZE_CHART_CATEGORY.kids] : []),
  ]

  let pending: DashboardChartRow[] = []
  if (categories.length > 0) {
    const selectWithBrand = 'id, article_code, brand, category, status, updated_at'
    const selectWithoutBrand = 'id, article_code, category, status, updated_at'
    const run = async (select: string) => {
      const { data, error } = await getSupabaseAdmin()
        .from('size_charts')
        .select(select)
        .eq('status', SIZE_CHART_STATUS.pending)
        .in('category', categories)
        .order('updated_at', { ascending: false })
        .limit(8)
      if (error) throw new Error(error.message)
      return (data ?? []).map((row) => {
        const record = row as unknown as Record<string, unknown>
        const category = asText(record.category) === SIZE_CHART_CATEGORY.kids ? 'kids' : 'women'
        return {
          id: asText(record.id),
          articleCode: asText(record.article_code),
          brand: asText(record.brand),
          category,
          status: asText(record.status) || SIZE_CHART_STATUS.pending,
          updatedAt: asText(record.updated_at),
        } satisfies DashboardChartRow
      })
    }
    try {
      pending = await run(selectWithBrand)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!isMissingColumn(message, 'brand')) throw error
      pending = await run(selectWithoutBrand)
    }
  }

  return { women, kids, pending }
}

async function fetchPagedRows(table: string, columns: string, totalHint?: number): Promise<Record<string, unknown>[]> {
  const total = typeof totalHint === 'number' ? totalHint : await countRows(table)
  if (total <= 0) return []
  const pageCount = Math.ceil(total / PAGE_SIZE)
  const pages = await Promise.all(
    Array.from({ length: pageCount }, async (_, page) => {
      const from = page * PAGE_SIZE
      const { data, error } = await getSupabaseAdmin()
        .from(table)
        .select(columns)
        .range(from, from + PAGE_SIZE - 1)
      if (error) throw new Error(error.message)
      return (data ?? []) as unknown as Record<string, unknown>[]
    })
  )
  return pages.flat()
}

async function loadPosStockSection(): Promise<DashboardPosStockSection> {
  const skuCount = await countRows('pos_stock')
  const [zeroQuantity, unchecked, onShopify, notOnShopify, brandMismatch, rows] = await Promise.all([
    countRows('pos_stock', (q) => q.eq('quantity', 0)),
    countRows('pos_stock', (q) => q.is('shopify_status', null)),
    countRows('pos_stock', (q) => q.eq('shopify_status', 'on_shopify')),
    countRows('pos_stock', (q) => q.eq('shopify_status', 'not_on_shopify')),
    countRows('pos_stock', (q) => q.eq('shopify_status', 'brand_mismatch')),
    fetchPagedRows('pos_stock', 'name, brand, quantity, shopify_status, stuff, category', skuCount),
  ])

  const listedOnShopify = new Set(['on_shopify', 'draft_on_shopify', 'archived_on_shopify', 'brand_mismatch'])
  const brandMap = new Map<string, DashboardBrandStock>()
  const nameMap = new Map<
    string,
    {
      quantity: number
      listed: boolean
      unchecked: boolean
      stuffVotes: Map<string, number>
      categoryVotes: Map<string, number>
    }
  >()
  let totalQuantity = 0
  for (const row of rows) {
    const quantity = asInt(row.quantity)
    totalQuantity += quantity
    const brand = asText(row.brand) || 'Unassigned'
    const current = brandMap.get(brand) ?? { brand, skuCount: 0, quantity: 0 }
    current.skuCount += 1
    current.quantity += quantity
    brandMap.set(brand, current)

    const name = asText(row.name)
    if (!name) continue
    const nameKey = name.toLowerCase()
    const nameRow = nameMap.get(nameKey) ?? {
      quantity: 0,
      listed: false,
      unchecked: false,
      stuffVotes: new Map<string, number>(),
      categoryVotes: new Map<string, number>(),
    }
    nameRow.quantity += quantity
    const status = asText(row.shopify_status)
    if (!status) nameRow.unchecked = true
    else if (listedOnShopify.has(status)) nameRow.listed = true
    if (quantity > 0) {
      const stuff = asText(row.stuff)
      const category = asText(row.category)
      nameRow.stuffVotes.set(stuff, (nameRow.stuffVotes.get(stuff) ?? 0) + 1)
      nameRow.categoryVotes.set(category, (nameRow.categoryVotes.get(category) ?? 0) + 1)
    }
    nameMap.set(nameKey, nameRow)
  }

  const stuffCounts = new Map<string, number>()
  const categoryCounts = new Map<string, number>()
  let notOnShopifyNames = 0
  for (const nameRow of nameMap.values()) {
    if (!(nameRow.quantity > 0 && !nameRow.listed && !nameRow.unchecked)) continue
    notOnShopifyNames += 1
    const stuff = majorityPosGroupValue(nameRow.stuffVotes)
    const category = majorityPosGroupValue(nameRow.categoryVotes)
    stuffCounts.set(stuff, (stuffCounts.get(stuff) ?? 0) + 1)
    categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1)
  }

  const brands = [...brandMap.values()].sort((a, b) => b.skuCount - a.skuCount || a.brand.localeCompare(b.brand))

  return {
    skuCount,
    totalQuantity,
    zeroQuantity,
    unchecked,
    onShopify,
    notOnShopify,
    notOnShopifyNames,
    notOnShopifyByStuff: sortPosGroupCounts(stuffCounts),
    notOnShopifyByCategory: sortPosGroupCounts(categoryCounts),
    brandMismatch,
    brands,
  }
}

function majorityPosGroupValue(votes: Map<string, number>): string {
  let best = ''
  let bestCount = -1
  for (const [value, count] of votes) {
    if (count > bestCount || (count === bestCount && value.localeCompare(best) < 0)) {
      best = value
      bestCount = count
    }
  }
  return best
}

function sortPosGroupCounts(counts: Map<string, number>): DashboardPosGroupCount[] {
  return [...counts.entries()]
    .map(([value, count]) => ({
      value: value || '__empty__',
      label: value || 'Unassigned',
      count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

async function loadStrStockSection(): Promise<DashboardStrStockSection> {
  const skuCount = await countRows('str_stock')
  const [unchecked, onShopify, notOnShopify, rows] = await Promise.all([
    countRows('str_stock', (q) => q.is('shopify_status', null)),
    countRows('str_stock', (q) => q.eq('shopify_status', 'on_shopify')),
    countRows('str_stock', (q) => q.eq('shopify_status', 'not_on_shopify')),
    fetchPagedRows('str_stock', 'received_quantity', skuCount),
  ])

  const totalReceived = rows.reduce((sum, row) => sum + asInt(row.received_quantity), 0)
  return { skuCount, totalReceived, unchecked, onShopify, notOnShopify }
}

async function loadShopifySection(): Promise<DashboardShopifySection> {
  const stores = await listShopifyStoresServer()
  return {
    stores: stores.map((store) => ({
      id: store.id,
      name: store.shop_name || store.domain,
      domain: store.domain,
      isDefault: store.is_default,
      lastVerifiedAt: store.last_verified_at,
    })),
  }
}

export type DashboardAccess = {
  products: boolean
  womenCharts: boolean
  kidsCharts: boolean
  posStock: boolean
  strStock: boolean
  shopifyStores: boolean
}

export async function loadDashboardPayload(access: DashboardAccess): Promise<DashboardPayload> {
  const [products, sizeCharts, posStock, strStock, shopify] = await Promise.all([
    access.products ? loadProductsSection() : Promise.resolve(null),
    access.womenCharts || access.kidsCharts
      ? loadSizeChartsSection(access.womenCharts, access.kidsCharts)
      : Promise.resolve(null),
    access.posStock ? loadPosStockSection() : Promise.resolve(null),
    access.strStock ? loadStrStockSection() : Promise.resolve(null),
    access.shopifyStores ? loadShopifySection() : Promise.resolve(null),
  ])

  return {
    generatedAt: new Date().toISOString(),
    products,
    sizeCharts,
    posStock,
    strStock,
    shopify,
  }
}
