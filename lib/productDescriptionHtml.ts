import type { GarmentTypeRow } from '@/lib/sizeVariants'

export const DEFAULT_PRODUCT_DISCLAIMER =
  'The product color may vary slightly due to photographic lighting or individual screen settings.'

export type ProductDescriptionData = {
  /** Garment type slugs selected for description fields in the product form. */
  selected_garment_types: string[]
  garment_materials: Record<string, string>
  garment_lengths: Record<string, string>
  /** Selected Style Set label (Settings → Variants), shown bold before Cutline. */
  style_set: string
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

/** Form + Shopify description label for a garment length field. */
export function garmentLengthFieldLabel(
  row: Pick<GarmentTypeRow, 'slug' | 'label' | 'measurement_profile'>
): string {
  if (row.measurement_profile === 'bottom') return `${row.label} Open at Bottom`
  return `${row.label} Length Small Size`
}

export function emptyDescriptionData(garmentTypeRows: GarmentTypeRow[]): ProductDescriptionData {
  const garment_materials: Record<string, string> = {}
  const garment_lengths: Record<string, string> = {}
  for (const row of garmentTypeRows) {
    garment_materials[row.slug] = ''
    garment_lengths[row.slug] = ''
  }
  return {
    selected_garment_types: [],
    garment_materials,
    garment_lengths,
    style_set: '',
    cutline: '',
    includes: '',
    disclaimer: DEFAULT_PRODUCT_DISCLAIMER,
  }
}

function copySavedStringMap(raw: unknown, target: Record<string, string>): void {
  if (!raw || typeof raw !== 'object') return
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const slug = String(key ?? '').trim()
    if (!slug || typeof value !== 'string') continue
    target[slug] = value
  }
}

function parseSelectedGarmentTypes(
  raw: unknown,
  garmentTypeRows: GarmentTypeRow[],
  materials: Record<string, string>,
  lengths: Record<string, string>
): string[] {
  // Last saved selection wins, including an empty list. Infer only for older
  // records that never stored selected_garment_types.
  if (Array.isArray(raw)) {
    const selected = raw.map((value) => String(value ?? '').trim()).filter(Boolean)
    return [...new Set(selected)]
  }
  return garmentTypeRows
    .filter((row) => materials[row.slug]?.trim() || lengths[row.slug]?.trim())
    .map((row) => row.slug)
}

/** Garment type rows currently selected for description entry / HTML output. */
export function getDescriptionGarmentTypeRows(
  garmentTypeRows: GarmentTypeRow[],
  data: ProductDescriptionData
): GarmentTypeRow[] {
  const selected = new Set(data.selected_garment_types)
  if (selected.size === 0) return []
  return garmentTypeRows.filter((row) => selected.has(row.slug))
}

export function normalizeDescriptionData(
  raw: unknown,
  garmentTypeRows: GarmentTypeRow[]
): ProductDescriptionData {
  const base = emptyDescriptionData(garmentTypeRows)
  if (!raw || typeof raw !== 'object') return base
  const obj = raw as Record<string, unknown>

  copySavedStringMap(obj.garment_materials, base.garment_materials)
  copySavedStringMap(obj.garment_lengths, base.garment_lengths)
  for (const row of garmentTypeRows) {
    if (typeof base.garment_materials[row.slug] !== 'string') base.garment_materials[row.slug] = ''
    if (typeof base.garment_lengths[row.slug] !== 'string') base.garment_lengths[row.slug] = ''
  }

  if (typeof obj.disclaimer === 'string') base.disclaimer = obj.disclaimer
  if (typeof obj.style_set === 'string') base.style_set = obj.style_set.trim()

  base.selected_garment_types = parseSelectedGarmentTypes(
    obj.selected_garment_types,
    garmentTypeRows,
    base.garment_materials,
    base.garment_lengths
  )

  const activeRows = getDescriptionGarmentTypeRows(garmentTypeRows, base)
  base.cutline = buildAutoCutline(activeRows, base.garment_materials)
  base.includes = buildAutoIncludes(activeRows, base.garment_materials)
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
  const activeRows = getDescriptionGarmentTypeRows(garmentTypeRows, data)
  return {
    ...data,
    cutline: buildAutoCutline(activeRows, data.garment_materials),
    includes: buildAutoIncludes(activeRows, data.garment_materials),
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

  const styleSet = data.style_set.trim()
  if (styleSet) {
    parts.push(`<p><strong>${escapeHtml(styleSet)}</strong></p>`)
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
        `<p><strong>${escapeHtml(garmentLengthFieldLabel(row))}:</strong> ${escapeHtml(length)}</p>`
      )
    }
  }

  const disclaimer = data.disclaimer.trim() || DEFAULT_PRODUCT_DISCLAIMER
  if (disclaimer) {
    parts.push(`<p><strong>Disclaimer:</strong> ${escapeHtml(disclaimer)}</p>`)
  }

  return parts.join('')
}
