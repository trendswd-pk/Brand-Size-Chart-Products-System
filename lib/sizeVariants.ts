import { supabase } from './supabase'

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

function rowToStyleSet(row: Record<string, unknown>): StyleSetRow {
  return {
    id: String(row.id ?? ''),
    label: normalizeStyleSetLabel(String(row.label ?? '')),
    sort_order: Number(row.sort_order) || 0,
    created_at: String(row.created_at ?? ''),
  }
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

async function fetchSizeRows(table: SizeVariantTable): Promise<SizeVariantRow[]> {
  const { data, error } = await supabase
    .from(table)
    .select('id, label, sort_order, auto_select, created_at')
    .order('sort_order', { ascending: true })
    .order('label', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => rowToSizeVariant(row as Record<string, unknown>))
}

async function fetchGarmentTypeRows(): Promise<GarmentTypeRow[]> {
  const { data, error } = await supabase
    .from('garment_types')
    .select('id, label, slug, measurement_profile, sort_order, created_at')
    .order('sort_order', { ascending: true })
    .order('label', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => rowToGarmentType(row as Record<string, unknown>))
}

async function fetchStyleSetRows(): Promise<StyleSetRow[]> {
  const { data, error } = await supabase
    .from('style_sets')
    .select('id, label, sort_order, created_at')
    .order('sort_order', { ascending: true })
    .order('label', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []).map((row) => rowToStyleSet(row as Record<string, unknown>))
}

export async function fetchSizeVariants(): Promise<SizeVariants> {
  const [womenRows, kidsRows, garmentTypeRows, styleSetRows] = await Promise.all([
    fetchSizeRows('women_sizes'),
    fetchSizeRows('kids_sizes'),
    fetchGarmentTypeRows(),
    fetchStyleSetRows(),
  ])
  const variants = buildSizeVariants(womenRows, kidsRows, garmentTypeRows, styleSetRows)
  cacheSizeVariants(variants)
  return variants
}

async function nextSortOrder(table: VariantTable): Promise<number> {
  const { data, error } = await supabase
    .from(table)
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  const n = Number((data as { sort_order?: number } | null)?.sort_order ?? 0)
  return n + 1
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
  const sort_order = await nextSortOrder(table)
  const { data, error } = await supabase
    .from(table)
    .insert({ label, sort_order, auto_select: false })
    .select('id, label, sort_order, auto_select, created_at')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(duplicateLabelMessage(table, label))
    throw new Error(error.message)
  }
  return rowToSizeVariant(data as Record<string, unknown>)
}

export async function updateSizeVariant(
  table: SizeVariantTable,
  id: string,
  labelRaw: string
): Promise<SizeVariantRow> {
  const label = normalizeSizeLabel(labelRaw)
  if (!label) throw new Error('Size label is required.')
  const { data, error } = await supabase
    .from(table)
    .update({ label })
    .eq('id', id)
    .select('id, label, sort_order, auto_select, created_at')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(duplicateLabelMessage(table, label))
    throw new Error(error.message)
  }
  return rowToSizeVariant(data as Record<string, unknown>)
}

export async function updateSizeVariantAutoSelect(
  table: SizeVariantTable,
  id: string,
  auto_select: boolean
): Promise<SizeVariantRow> {
  const { data, error } = await supabase
    .from(table)
    .update({ auto_select })
    .eq('id', id)
    .select('id, label, sort_order, auto_select, created_at')
    .single()
  if (error) throw new Error(error.message)
  return rowToSizeVariant(data as Record<string, unknown>)
}

export async function deleteSizeVariant(table: SizeVariantTable, id: string): Promise<void> {
  const { error } = await supabase.from(table).delete().eq('id', id)
  if (error) throw new Error(error.message)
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
  const sort_order = await nextSortOrder('garment_types')
  const { data, error } = await supabase
    .from('garment_types')
    .insert({ label, slug, measurement_profile, sort_order })
    .select('id, label, slug, measurement_profile, sort_order, created_at')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(duplicateLabelMessage('garment_types', label))
    throw new Error(error.message)
  }
  return rowToGarmentType(data as Record<string, unknown>)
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
  const { data, error } = await supabase
    .from('garment_types')
    .update({ label, slug, measurement_profile })
    .eq('id', id)
    .select('id, label, slug, measurement_profile, sort_order, created_at')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(duplicateLabelMessage('garment_types', label))
    throw new Error(error.message)
  }
  return rowToGarmentType(data as Record<string, unknown>)
}

export async function deleteGarmentType(id: string): Promise<void> {
  const { error } = await supabase.from('garment_types').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function addStyleSet(labelRaw: string): Promise<StyleSetRow> {
  const label = normalizeStyleSetLabel(labelRaw)
  if (!label) throw new Error('Style name is required.')
  const sort_order = await nextSortOrder('style_sets')
  const { data, error } = await supabase
    .from('style_sets')
    .insert({ label, sort_order })
    .select('id, label, sort_order, created_at')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(duplicateLabelMessage('style_sets', label))
    throw new Error(error.message)
  }
  return rowToStyleSet(data as Record<string, unknown>)
}

export async function updateStyleSet(id: string, labelRaw: string): Promise<StyleSetRow> {
  const label = normalizeStyleSetLabel(labelRaw)
  if (!label) throw new Error('Style name is required.')
  const { data, error } = await supabase
    .from('style_sets')
    .update({ label })
    .eq('id', id)
    .select('id, label, sort_order, created_at')
    .single()
  if (error) {
    if (error.code === '23505') throw new Error(duplicateLabelMessage('style_sets', label))
    throw new Error(error.message)
  }
  return rowToStyleSet(data as Record<string, unknown>)
}

export async function deleteStyleSet(id: string): Promise<void> {
  const { error } = await supabase.from('style_sets').delete().eq('id', id)
  if (error) throw new Error(error.message)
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
