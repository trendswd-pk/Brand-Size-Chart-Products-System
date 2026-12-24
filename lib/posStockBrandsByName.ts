import { getSupabaseAdmin } from '@/lib/supabase-server'

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function escapeIlike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/**
 * POS Brand for each Name / Item Code (case-insensitive).
 * Keys in the returned map are lowercase names.
 */
export async function fetchPosBrandsByNamesServer(names: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))]
  const brands: Record<string, string> = {}
  if (unique.length === 0) return brands

  const admin = getSupabaseAdmin()
  for (let i = 0; i < unique.length; i += 40) {
    const chunk = unique.slice(i, i + 40)
    const orClause = chunk
      .map((name) => `name.ilike.${quoteFilterValue(escapeIlike(name))}`)
      .join(',')
    const { data, error } = await admin.from('pos_stock').select('name, brand').or(orClause)
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      const rec = row as Record<string, unknown>
      const name = parseOptionalText(rec.name)
      const brand = parseOptionalText(rec.brand)
      if (!name || !brand) continue
      const key = name.toLowerCase()
      if (!brands[key]) brands[key] = brand
    }
  }
  return brands
}
