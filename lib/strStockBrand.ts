import { normalizeShopifySku } from '@/lib/shopify'
import { getSupabaseAdmin } from '@/lib/supabase-server'

const SKU_CHUNK_SIZE = 200

export async function fetchPosBrandsBySkus(
  skus: Array<string | null | undefined>
): Promise<Map<string, string>> {
  const unique = [...new Set(skus.map((sku) => String(sku ?? '').trim()).filter(Boolean))]
  const brands = new Map<string, string>()
  if (unique.length === 0) return brands

  const admin = getSupabaseAdmin()
  for (let i = 0; i < unique.length; i += SKU_CHUNK_SIZE) {
    const chunk = unique.slice(i, i + SKU_CHUNK_SIZE)
    const variants = [...new Set(chunk.flatMap((sku) => [sku, sku.toUpperCase(), sku.toLowerCase()]))]
    const { data, error } = await admin.from('pos_stock').select('sku, brand').in('sku', variants)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      const key = normalizeShopifySku(String(row.sku ?? ''))
      const brand = String(row.brand ?? '').trim()
      if (key && brand && !brands.has(key)) brands.set(key, brand)
    }
  }
  return brands
}

export function brandForStrSku(sku: string | null | undefined, brands: Map<string, string>): string {
  return brands.get(normalizeShopifySku(sku)) ?? ''
}

export async function attachPosBrandsToStrRows<T extends { sku?: string | null }>(
  rows: T[]
): Promise<Array<T & { brand: string }>> {
  const brands = await fetchPosBrandsBySkus(rows.map((row) => row.sku))
  return rows.map((row) => ({ ...row, brand: brandForStrSku(row.sku, brands) }))
}
