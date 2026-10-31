import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'

export const DEFAULT_SIZE_LABELS = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const

export type MeasurementProfile = 'shirt' | 'bottom' | 'dupatta'

export function normalizeMeasurementProfile(value: unknown): MeasurementProfile {
  if (value === 'shirt' || value === 'dupatta') return value
  return 'bottom'
}

export type SizeVariantRow = {
  id: string
  label: string
  sort_order: number
  auto_select: boolean
  created_at: string
}

export type GarmentTypeRow = {
  id: string
  label: string
  slug: string
  measurement_profile: MeasurementProfile
  sort_order: number
  created_at: string
}

export type StyleSetRow = {
  id: string
  label: string
  sort_order: number
  created_at: string
}

export type SizeVariants = {
  womenRows: SizeVariantRow[]
  kidsRows: SizeVariantRow[]
  garmentTypeRows: GarmentTypeRow[]
  styleSetRows: StyleSetRow[]
  womenSizes: string[]
  kidsSizes: string[]
  garmentTypeSlugs: string[]
}

const DEFAULT_GARMENT_TYPE_ROWS: GarmentTypeRow[] = [
  { id: 'default-g-shirt', label: 'Shirt', slug: 'shirt', measurement_profile: 'shirt', sort_order: 1, created_at: '' },
  { id: 'default-g-trouser', label: 'Trouser', slug: 'trouser', measurement_profile: 'bottom', sort_order: 2, created_at: '' },
  { id: 'default-g-shalwar', label: 'Shalwar', slug: 'shalwar', measurement_profile: 'bottom', sort_order: 3, created_at: '' },
]

const DEFAULT_STYLE_SET_ROWS: StyleSetRow[] = [
  { id: 'default-ss-1', label: 'Maxi', sort_order: 1, created_at: '' },
  { id: 'default-ss-2', label: 'Frock', sort_order: 2, created_at: '' },
  { id: 'default-ss-3', label: 'Kurti', sort_order: 3, created_at: '' },
  { id: 'default-ss-4', label: 'Kaftan', sort_order: 4, created_at: '' },
]

export const DEFAULT_SIZE_VARIANTS: SizeVariants = {
  womenRows: DEFAULT_SIZE_LABELS.map((label, i) => ({
    id: `default-w-${i}`,
    label,
    sort_order: i + 1,
    auto_select: true,
    created_at: '',
  })),
  kidsRows: DEFAULT_SIZE_LABELS.map((label, i) => ({
    id: `default-k-${i}`,
    label,
    sort_order: i + 1,
    auto_select: true,
    created_at: '',
  })),
  garmentTypeRows: DEFAULT_GARMENT_TYPE_ROWS,
  styleSetRows: DEFAULT_STYLE_SET_ROWS,
  womenSizes: [...DEFAULT_SIZE_LABELS],
  kidsSizes: [...DEFAULT_SIZE_LABELS],
  garmentTypeSlugs: DEFAULT_GARMENT_TYPE_ROWS.map((r) => r.slug),
}

const SIZE_VARIANTS_CACHE_KEY = 'trends-wd-size-variants-cache-v5'
export const SIZE_VARIANTS_UPDATED_EVENT = 'trends-wd-size-variants-updated'

export type SizeVariantTable = 'women_sizes' | 'kids_sizes'
export type VariantTable = SizeVariantTable | 'garment_types' | 'style_sets'

export function normalizeStyleSetLabel(raw: string): string {
  return normalizeGarmentLabel(raw)
}

export function normalizeSizeLabel(raw: string): string {
  return String(raw ?? '').trim().toUpperCase()
}

export function normalizeGarmentLabel(raw: string): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ')
}

export function garmentLabelToSlug(label: string): string {
  return normalizeGarmentLabel(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function sortSizeLabels(sizes: string[], orderHint: string[] = [...DEFAULT_SIZE_LABELS]): string[] {
  const order = new Map(orderHint.map((s, i) => [s.toUpperCase(), i]))
  return [...new Set(sizes.map((s) => normalizeSizeLabel(s)).filter(Boolean))].sort(
    (a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999) || a.localeCompare(b)
  )
}

export function sizesForCategory(category: 'women' | 'kids', variants: SizeVariants): string[] {
  return category === 'kids' ? variants.kidsSizes : variants.womenSizes
}

export function autoSelectSizesForCategory(category: 'women' | 'kids', variants: SizeVariants): string[] {
  const rows = category === 'kids' ? variants.kidsRows : variants.womenRows
  const orderHint = category === 'kids' ? variants.kidsSizes : variants.womenSizes
  return sortSizeLabels(
    rows.filter((r) => r.auto_select).map((r) => r.label),
    orderHint
  )
}

function rowToSizeVariant(row: Record<string, unknown>): SizeVariantRow {
  return {
    id: String(row.id ?? ''),
    label: normalizeSizeLabel(String(row.label ?? '')),
    sort_order: Number(row.sort_order) || 0,
    auto_select: row.auto_select === true,
    created_at: String(row.created_at ?? ''),
  }
}

function rowToGarmentType(row: Record<string, unknown>): GarmentTypeRow {
  const profile = normalizeMeasurementProfile(row.measurement_profile)
  const label = normalizeGarmentLabel(String(row.label ?? ''))
  const slug = String(row.slug ?? '').trim() || garmentLabelToSlug(label)
  return {
    id: String(row.id ?? ''),
    label,
    slug,
    measurement_profile: profile,
    sort_order: Number(row.sort_order) || 0,
    created_at: String(row.created_at ?? ''),
  }
}

function sortRows<T extends { sort_order: number; label: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label))
}

function buildSizeVariants(
  womenRows: SizeVariantRow[],
  kidsRows: SizeVariantRow[],
  garmentTypeRows: GarmentTypeRow[],
  styleSetRows: StyleSetRow[] = []
): SizeVariants {
  const women = sortRows(womenRows)
  const kids = sortRows(kidsRows)
  const garments = sortRows(garmentTypeRows)
  const styles = sortRows(styleSetRows)
  return {
    womenRows: women,
    kidsRows: kids,
    garmentTypeRows: garments,
    styleSetRows: styles,
    womenSizes: women.map((r) => r.label),
    kidsSizes: kids.map((r) => r.label),
    garmentTypeSlugs: garments.map((r) => r.slug),
  }
}

export function readCachedSizeVariants(): SizeVariants {
  if (typeof window === 'undefined') return { ...DEFAULT_SIZE_VARIANTS }
  try {
    const raw = window.localStorage.getItem(SIZE_VARIANTS_CACHE_KEY)
    if (!raw) return { ...DEFAULT_SIZE_VARIANTS }
    const parsed = JSON.parse(raw) as Partial<SizeVariants>
    const womenRows = Array.isArray(parsed.womenRows) ? parsed.womenRows : DEFAULT_SIZE_VARIANTS.womenRows
    const kidsRows = Array.isArray(parsed.kidsRows) ? parsed.kidsRows : DEFAULT_SIZE_VARIANTS.kidsRows
    const garmentTypeRows = Array.isArray(parsed.garmentTypeRows)
      ? parsed.garmentTypeRows
      : DEFAULT_SIZE_VARIANTS.garmentTypeRows
    const styleSetRows = Array.isArray(parsed.styleSetRows)
      ? parsed.styleSetRows
      : DEFAULT_SIZE_VARIANTS.styleSetRows
    return buildSizeVariants(womenRows, kidsRows, garmentTypeRows, styleSetRows)
  } catch {
    return { ...DEFAULT_SIZE_VARIANTS }
  }
}

/** Write size-variants cache only — does not broadcast (safe inside the provider apply path). */
export function persistSizeVariants(variants: SizeVariants): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SIZE_VARIANTS_CACHE_KEY, JSON.stringify(variants))
  } catch {
    // ignore
  }
}

export function notifySizeVariantsUpdated(variants: SizeVariants): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(SIZE_VARIANTS_UPDATED_EVENT, { detail: variants }))
  } catch {
    // ignore
  }
}

/** Persist + notify other listeners (settings mutations / cross-tab sync). */
export function cacheSizeVariants(variants: SizeVariants): void {
  persistSizeVariants(variants)
  notifySizeVariantsUpdated(variants)
}

function loadStoredVariants(userId: string): SizeVariants | null {
  ensureSeeded(userId)
  const stored = readJson<SizeVariants | null>(userId, 'sizeVariants', null)
  if (!stored) return null
  return buildSizeVariants(
    Array.isArray(stored.womenRows) ? stored.womenRows : [],
    Array.isArray(stored.kidsRows) ? stored.kidsRows : [],
    Array.isArray(stored.garmentTypeRows) ? stored.garmentTypeRows : [],
    Array.isArray(stored.styleSetRows) ? stored.styleSetRows : DEFAULT_STYLE_SET_ROWS
  )
}

function saveStoredVariants(userId: string, variants: SizeVariants): void {
  writeJson(userId, 'sizeVariants', variants)
  cacheSizeVariants(variants)
}

export async function fetchSizeVariants(): Promise<SizeVariants> {
  const userId = requireUserId()
  let variants = loadStoredVariants(userId)
  if (!variants || (variants.womenRows.length === 0 && variants.kidsRows.length === 0)) {
    variants = { ...DEFAULT_SIZE_VARIANTS }
    saveStoredVariants(userId, variants)
  } else {
    cacheSizeVariants(variants)
  }
  return variants
}

function nextSortOrderFromRows(rows: Array<{ sort_order: number }>): number {
  return rows.reduce((max, row) => Math.max(max, Number(row.sort_order) || 0), 0) + 1
}

function duplicateLabelMessage(table: VariantTable, label: string): string {
  if (table === 'women_sizes') return `Size "${label}" already exists in Women sizes.`
  if (table === 'kids_sizes') return `Size "${label}" already exists in Kids sizes.`
  if (table === 'style_sets') return `Style "${label}" already exists in Style Set.`
  return `Garment type "${label}" already exists.`
}

export async function addSizeVariant(table: SizeVariantTable, labelRaw: string): Promise<SizeVariantRow> {
  const label = normalizeSizeLabel(labelRaw)
  if (!label) throw new Error('Size label is required.')
  const userId = requireUserId()
  const variants = (await fetchSizeVariants()) as SizeVariants
  const key = table === 'women_sizes' ? 'womenRows' : 'kidsRows'
  if (variants[key].some((r) => r.label === label)) {
    throw new Error(duplicateLabelMessage(table, label))
  }
  const row: SizeVariantRow = {
    id: newId(table === 'women_sizes' ? 'w' : 'k'),
    label,
    sort_order: nextSortOrderFromRows(variants[key]),
    auto_select: false,
    created_at: new Date().toISOString(),
  }
  const next = buildSizeVariants(
    table === 'women_sizes' ? [...variants.womenRows, row] : variants.womenRows,
    table === 'kids_sizes' ? [...variants.kidsRows, row] : variants.kidsRows,
    variants.garmentTypeRows,
    variants.styleSetRows
  )
  saveStoredVariants(userId, next)
  return row
}

export async function updateSizeVariant(
  table: SizeVariantTable,
  id: string,
  labelRaw: string
): Promise<SizeVariantRow> {
  const label = normalizeSizeLabel(labelRaw)
  if (!label) throw new Error('Size label is required.')
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  const key = table === 'women_sizes' ? 'womenRows' : 'kidsRows'
  if (variants[key].some((r) => r.id !== id && r.label === label)) {
    throw new Error(duplicateLabelMessage(table, label))
  }
  let updated: SizeVariantRow | null = null
  const rows = variants[key].map((r) => {
    if (r.id !== id) return r
    updated = { ...r, label }
    return updated
  })
  if (!updated) throw new Error('Size not found.')
  const next = buildSizeVariants(
    table === 'women_sizes' ? rows : variants.womenRows,
    table === 'kids_sizes' ? rows : variants.kidsRows,
    variants.garmentTypeRows,
    variants.styleSetRows
  )
  saveStoredVariants(userId, next)
  return updated
}

export async function updateSizeVariantAutoSelect(
  table: SizeVariantTable,
  id: string,
  auto_select: boolean
): Promise<SizeVariantRow> {
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  const key = table === 'women_sizes' ? 'womenRows' : 'kidsRows'
  let updated: SizeVariantRow | null = null
  const rows = variants[key].map((r) => {
    if (r.id !== id) return r
    updated = { ...r, auto_select }
    return updated
  })
  if (!updated) throw new Error('Size not found.')
  const next = buildSizeVariants(
    table === 'women_sizes' ? rows : variants.womenRows,
    table === 'kids_sizes' ? rows : variants.kidsRows,
    variants.garmentTypeRows,
    variants.styleSetRows
  )
  saveStoredVariants(userId, next)
  return updated
}

export async function deleteSizeVariant(table: SizeVariantTable, id: string): Promise<void> {
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  const next = buildSizeVariants(
    table === 'women_sizes' ? variants.womenRows.filter((r) => r.id !== id) : variants.womenRows,
    table === 'kids_sizes' ? variants.kidsRows.filter((r) => r.id !== id) : variants.kidsRows,
    variants.garmentTypeRows,
    variants.styleSetRows
  )
  saveStoredVariants(userId, next)
}

export type GarmentTypeInput = {
  label: string
  measurement_profile: MeasurementProfile
}

export async function addGarmentType(input: GarmentTypeInput): Promise<GarmentTypeRow> {
  const label = normalizeGarmentLabel(input.label)
  if (!label) throw new Error('Garment type name is required.')
  const slug = garmentLabelToSlug(label)
  if (!slug) throw new Error('Garment type name is required.')
  const measurement_profile = normalizeMeasurementProfile(input.measurement_profile)
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  if (variants.garmentTypeRows.some((r) => r.label.toLowerCase() === label.toLowerCase() || r.slug === slug)) {
    throw new Error(duplicateLabelMessage('garment_types', label))
  }
  const row: GarmentTypeRow = {
    id: newId('g'),
    label,
    slug,
    measurement_profile,
    sort_order: nextSortOrderFromRows(variants.garmentTypeRows),
    created_at: new Date().toISOString(),
  }
  const next = buildSizeVariants(variants.womenRows, variants.kidsRows, [...variants.garmentTypeRows, row], variants.styleSetRows)
  saveStoredVariants(userId, next)
  return row
}

export async function updateGarmentType(
  id: string,
  input: GarmentTypeInput
): Promise<GarmentTypeRow> {
  const label = normalizeGarmentLabel(input.label)
  if (!label) throw new Error('Garment type name is required.')
  const slug = garmentLabelToSlug(label)
  if (!slug) throw new Error('Garment type name is required.')
  const measurement_profile = normalizeMeasurementProfile(input.measurement_profile)
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  if (
    variants.garmentTypeRows.some(
      (r) => r.id !== id && (r.label.toLowerCase() === label.toLowerCase() || r.slug === slug)
    )
  ) {
    throw new Error(duplicateLabelMessage('garment_types', label))
  }
  let updated: GarmentTypeRow | null = null
  const rows = variants.garmentTypeRows.map((r) => {
    if (r.id !== id) return r
    updated = { ...r, label, slug, measurement_profile }
    return updated
  })
  if (!updated) throw new Error('Garment type not found.')
  const next = buildSizeVariants(variants.womenRows, variants.kidsRows, rows, variants.styleSetRows)
  saveStoredVariants(userId, next)
  return updated
}

export async function deleteGarmentType(id: string): Promise<void> {
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  const next = buildSizeVariants(
    variants.womenRows,
    variants.kidsRows,
    variants.garmentTypeRows.filter((r) => r.id !== id),
    variants.styleSetRows
  )
  saveStoredVariants(userId, next)
}

export async function addStyleSet(labelRaw: string): Promise<StyleSetRow> {
  const label = normalizeStyleSetLabel(labelRaw)
  if (!label) throw new Error('Style name is required.')
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  if (variants.styleSetRows.some((r) => r.label.toLowerCase() === label.toLowerCase())) {
    throw new Error(duplicateLabelMessage('style_sets', label))
  }
  const row: StyleSetRow = {
    id: newId('ss'),
    label,
    sort_order: nextSortOrderFromRows(variants.styleSetRows),
    created_at: new Date().toISOString(),
  }
  const next = buildSizeVariants(
    variants.womenRows,
    variants.kidsRows,
    variants.garmentTypeRows,
    [...variants.styleSetRows, row]
  )
  saveStoredVariants(userId, next)
  return row
}

export async function updateStyleSet(id: string, labelRaw: string): Promise<StyleSetRow> {
  const label = normalizeStyleSetLabel(labelRaw)
  if (!label) throw new Error('Style name is required.')
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  if (variants.styleSetRows.some((r) => r.id !== id && r.label.toLowerCase() === label.toLowerCase())) {
    throw new Error(duplicateLabelMessage('style_sets', label))
  }
  let updated: StyleSetRow | null = null
  const rows = variants.styleSetRows.map((r) => {
    if (r.id !== id) return r
    updated = { ...r, label }
    return updated
  })
  if (!updated) throw new Error('Style not found.')
  const next = buildSizeVariants(variants.womenRows, variants.kidsRows, variants.garmentTypeRows, rows)
  saveStoredVariants(userId, next)
  return updated
}

export async function deleteStyleSet(id: string): Promise<void> {
  const userId = requireUserId()
  const variants = await fetchSizeVariants()
  const next = buildSizeVariants(
    variants.womenRows,
    variants.kidsRows,
    variants.garmentTypeRows,
    variants.styleSetRows.filter((r) => r.id !== id)
  )
  saveStoredVariants(userId, next)
}

export function garmentTypeLabelFromRows(slug: string, rows: GarmentTypeRow[]): string {
  const row = rows.find((r) => r.slug === slug)
  return row?.label ?? slug.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function measurementProfileForSlug(slug: string, rows: GarmentTypeRow[]): MeasurementProfile {
  const row = rows.find((r) => r.slug === slug)
  if (row) return row.measurement_profile
  if (slug === 'shirt') return 'shirt'
  if (slug === 'dupatta') return 'dupatta'
  return 'bottom'
}
