import type { GarmentTypeRow } from '@/lib/sizeVariants'

export const DEFAULT_PRODUCT_DISCLAIMER =
  'The product color may vary slightly due to photographic lighting or individual screen settings.'

export type ProductDescriptionData = {
  garment_materials: Record<string, string>
  garment_lengths: Record<string, string>
  cutline: string
  includes: string
  disclaimer: string
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function emptyDescriptionData(garmentTypeRows: GarmentTypeRow[]): ProductDescriptionData {
  const garment_materials: Record<string, string> = {}
  const garment_lengths: Record<string, string> = {}
  for (const row of garmentTypeRows) {
    garment_materials[row.slug] = ''
    garment_lengths[row.slug] = ''
  }
  return {
    garment_materials,
    garment_lengths,
    cutline: '',
    includes: '',
    disclaimer: DEFAULT_PRODUCT_DISCLAIMER,
  }
}

export function normalizeDescriptionData(
  raw: unknown,
  garmentTypeRows: GarmentTypeRow[]
): ProductDescriptionData {
  const base = emptyDescriptionData(garmentTypeRows)
  if (!raw || typeof raw !== 'object') return base
  const obj = raw as Record<string, unknown>

  const materials = obj.garment_materials
  if (materials && typeof materials === 'object') {
    for (const row of garmentTypeRows) {
      const v = (materials as Record<string, unknown>)[row.slug]
      if (typeof v === 'string') base.garment_materials[row.slug] = v
    }
  }

  const lengths = obj.garment_lengths
  if (lengths && typeof lengths === 'object') {
    for (const row of garmentTypeRows) {
      const v = (lengths as Record<string, unknown>)[row.slug]
      if (typeof v === 'string') base.garment_lengths[row.slug] = v
    }
  }

  if (typeof obj.disclaimer === 'string') base.disclaimer = obj.disclaimer

  base.cutline = buildAutoCutline(garmentTypeRows, base.garment_materials)
  base.includes = buildAutoIncludes(garmentTypeRows, base.garment_materials)
  return base
}

/** Includes: all garment types with fabric filled — e.g. "Shirt with Trouser and Dupatta". */
export function buildAutoIncludes(
  garmentTypeRows: GarmentTypeRow[],
  garment_materials: Record<string, string>
): string {
  const filled = garmentTypeRows.filter((row) => garment_materials[row.slug]?.trim())
  if (filled.length < 2) return ''
  const [first, ...rest] = filled
  const restLabels = rest.map((row) => row.label)
  const restPart =
    restLabels.length === 1
      ? restLabels[0]
      : `${restLabels.slice(0, -1).join(', ')} and ${restLabels[restLabels.length - 1]}`
  return `${first.label} with ${restPart}`
}

/** Cutline: shirt (top) + one bottom garment label only — e.g. "Shirt with Trouser". */
export function buildAutoCutline(
  garmentTypeRows: GarmentTypeRow[],
  garment_materials: Record<string, string>
): string {
  const shirtRow = garmentTypeRows.find(
    (row) => row.measurement_profile === 'shirt' && garment_materials[row.slug]?.trim()
  )
  const bottomRow = garmentTypeRows.find(
    (row) => row.measurement_profile === 'bottom' && garment_materials[row.slug]?.trim()
  )
  if (!shirtRow || !bottomRow) return ''
  return `${shirtRow.label} with ${bottomRow.label}`
}

export function withAutoDescriptionFields(
  data: ProductDescriptionData,
  garmentTypeRows: GarmentTypeRow[]
): ProductDescriptionData {
  return {
    ...data,
    cutline: buildAutoCutline(garmentTypeRows, data.garment_materials),
    includes: buildAutoIncludes(garmentTypeRows, data.garment_materials),
  }
}

/** Build Shopify product body HTML from tab fields (bold labels like Shopify editor). */
export function buildShopifyBodyHtml(
  title: string,
  garmentTypeRows: GarmentTypeRow[],
  data: ProductDescriptionData
): string {
  const parts: string[] = []
  const header = title.trim()
  if (header) {
    parts.push(`<p><strong>${escapeHtml(header)}</strong></p>`)
  }

  for (const row of garmentTypeRows) {
    const material = data.garment_materials[row.slug]?.trim()
    if (material) {
      parts.push(`<p><strong>${escapeHtml(row.label)}:</strong> ${escapeHtml(material)}</p>`)
    }
  }

  const cutline = data.cutline.trim()
  if (cutline) {
    parts.push(`<p><strong>Cutline:</strong> ${escapeHtml(cutline)}</p>`)
  }

  const includes = data.includes.trim()
  if (includes) {
    parts.push(`<p><strong>Includes:</strong> ${escapeHtml(includes)}</p>`)
  }

  for (const row of garmentTypeRows) {
    const length = data.garment_lengths[row.slug]?.trim()
    if (length) {
      parts.push(
        `<p><strong>${escapeHtml(row.label)} Length Small Size:</strong> ${escapeHtml(length)}</p>`
      )
    }
  }

  const disclaimer = data.disclaimer.trim() || DEFAULT_PRODUCT_DISCLAIMER
  if (disclaimer) {
    parts.push(`<p><strong>Disclaimer:</strong> ${escapeHtml(disclaimer)}</p>`)
  }

  return parts.join('')
}
