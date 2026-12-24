import type { ProductDetail } from '@/lib/productDetails'
import type { ProductVariantsData } from '@/lib/productVariants'

export function slugifyExportPart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function uniqueProductColors(product: ProductDetail): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const source = product.variants_data.colors.length
    ? product.variants_data.colors
    : product.variants_data.rows.map((row) => row.color)

  for (const raw of source) {
    const color = String(raw ?? '').trim()
    if (!color) continue
    const key = color.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(color)
  }
  return out
}

export function colorCodeForProduct(product: ProductDetail, color: string): string {
  const key = color.trim().toLowerCase()
  return String(product.variants_data.color_codes[key] ?? '').trim()
}

function variantsForColor(data: ProductVariantsData, color: string): ProductVariantsData | null {
  const key = color.trim().toLowerCase()
  if (!key) return null
  const rows = data.rows.filter((row) => row.color.trim().toLowerCase() === key)
  if (rows.length === 0) return null
  const matched = rows[0]?.color.trim() || color.trim()
  const colorCodes: Record<string, string> = {}
  const existing = data.color_codes[key]
  if (existing) colorCodes[key] = existing
  return {
    ...data,
    colors: [matched],
    color_codes: colorCodes,
    rows,
  }
}

export function titleWithColor(title: string, color: string): string {
  const base = title.trim()
  const name = color.trim()
  if (!name) return base
  if (!base) return name
  if (base.toLowerCase().includes(name.toLowerCase())) return base
  return `${base} | ${name}`
}

function sanitizeDownloadName(value: string): string {
  return value
    .trim()
    .replace(/[\\/:*?"<>\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Download name is the product title. Color exports append the color at the end. */
export function productDownloadFilename(title: string, extension: string, color?: string): string {
  const ext = extension.replace(/^\./, '').trim() || 'xlsx'
  let base = sanitizeDownloadName(title) || 'product'
  const colorName = color ? sanitizeDownloadName(color) : ''
  if (colorName) {
    const suffix = ` | ${colorName}`
    if (!base.toLowerCase().endsWith(suffix.toLowerCase())) {
      base = `${base}${suffix}`
    }
  }
  if (base.length > 180) base = base.slice(0, 180).trim()
  return `${base}.${ext}`
}

export function attachmentContentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '')
  const encoded = encodeURIComponent(filename).replace(/['()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`
}

/** One color as its own product: matching variants only, title includes the color name. */
export function productScopedToColor(product: ProductDetail, color: string): ProductDetail | null {
  const variants = variantsForColor(product.variants_data, color)
  if (!variants) return null
  const matched = variants.colors[0] || color.trim()
  return {
    ...product,
    title: titleWithColor(product.title, matched),
    variants_data: variants,
  }
}
