import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'
import { getSupabaseAdmin } from '@/lib/supabase-server'

const FETCH_PAGE_SIZE = 1000
const FALLBACK_CONCURRENCY = 6
const BRAND_CACHE_TTL_MS = 30_000

let brandCache: { brands: string[]; expiresAt: number } | null = null

function uniqueSortedBrands(values: Array<string | null | undefined>): string[] {
  const brands = new Set<string>()
  for (const value of values) {
    const brand = String(value ?? '').trim()
    if (brand) brands.add(brand)
  }
  return [...brands].sort((a, b) => a.localeCompare(b))
}

function isMissingRpcError(error: { message?: string; code?: string } | null): boolean {
  const message = String(error?.message ?? '').toLowerCase()
  return (
    error?.code === 'PGRST202' ||
    error?.code === '42883' ||
    message.includes('distinct_pos_stock_brands') ||
    message.includes('could not find the function')
  )
}

async function fetchDistinctPosStockBrandsFromRpc(): Promise<string[] | null> {
  const { data, error } = await getSupabaseAdmin().rpc('distinct_pos_stock_brands')
  if (error) {
    if (isMissingRpcError(error)) return null
    throw new Error(error.message)
  }
  const rows = Array.isArray(data) ? data : []
  return uniqueSortedBrands(
    rows.map((row) => (typeof row === 'string' ? row : String((row as { brand?: string }).brand ?? '')))
  )
}

async function fetchBrandPage(from: number): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('pos_stock')
    .select('brand')
    .order('id', { ascending: true })
    .range(from, from + FETCH_PAGE_SIZE - 1)
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => String(row.brand ?? ''))
}

async function fetchDistinctPosStockBrandsByPaging(): Promise<string[]> {
  const admin = getSupabaseAdmin()
  const { count, error } = await admin.from('pos_stock').select('id', { count: 'exact', head: true })
  if (error) throw new Error(error.message)

  const total = count ?? 0
  if (total === 0) return []

  const pageCount = Math.ceil(total / FETCH_PAGE_SIZE)
  const brands: string[] = []

  for (let page = 0; page < pageCount; page += FALLBACK_CONCURRENCY) {
    const slice = Array.from({ length: Math.min(FALLBACK_CONCURRENCY, pageCount - page) }, (_, index) =>
      fetchBrandPage((page + index) * FETCH_PAGE_SIZE)
    )
    const batches = await Promise.all(slice)
    for (const batch of batches) brands.push(...batch)
  }

  return uniqueSortedBrands(brands)
}

export async function fetchDistinctPosStockBrandsServer(): Promise<string[]> {
  if (brandCache && Date.now() < brandCache.expiresAt) return brandCache.brands

  const rpcBrands = await fetchDistinctPosStockBrandsFromRpc()
  const brands = rpcBrands ?? (await fetchDistinctPosStockBrandsByPaging())
  brandCache = { brands, expiresAt: Date.now() + BRAND_CACHE_TTL_MS }
  return brands
}

export async function loadPosBrandStoreContext(): Promise<{
  stores: ShopifyStoreRow[]
  brands: string[]
}> {
  const [stores, brands] = await Promise.all([listShopifyStoresServer(), fetchDistinctPosStockBrandsServer()])
  return { stores, brands }
}

export function filterRowsByPosBrand<T extends { brand?: string | null }>(rows: T[], brand?: string | null): T[] {
  const key = String(brand ?? '').trim().toLowerCase()
  if (!key) return rows
  return rows.filter((row) => String(row.brand ?? '').trim().toLowerCase() === key)
}

export function groupRowsByBrandStore<T extends { brand?: string | null }>(
  rows: T[],
  stores: ShopifyStoreRow[]
): {
  groups: Array<{ store: ShopifyStoreRow; rows: T[] }>
  unmatched: T[]
} {
  const byStore = new Map<string, { store: ShopifyStoreRow; rows: T[] }>()
  const unmatched: T[] = []

  for (const row of rows) {
    const store = resolveStoreForPosBrand(String(row.brand ?? ''), stores)
    if (!store) {
      unmatched.push(row)
      continue
    }
    const current = byStore.get(store.id) ?? { store, rows: [] }
    current.rows.push(row)
    byStore.set(store.id, current)
  }

  return { groups: [...byStore.values()], unmatched }
}
