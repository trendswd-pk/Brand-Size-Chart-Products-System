import { bumpDashboardDataRevision } from './dashboardDataRevision'
import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'
import {
  sortSizeLabels,
  DEFAULT_SIZE_LABELS,
  garmentTypeLabelFromRows,
  measurementProfileForSlug,
  type GarmentTypeRow,
} from './sizeVariants'
import {
  fieldsForProfile,
  fetchMeasurementFields,
  DEFAULT_MEASUREMENT_FIELDS,
  type MeasurementFieldDef,
  type MeasurementFieldsCatalog,
} from './measurementFields'

export { DEFAULT_SIZE_LABELS, sortSizeLabels } from './sizeVariants'
export type { MeasurementFieldDef, MeasurementFieldsCatalog } from './measurementFields'

export const SIZE_CHART_CATEGORY = {
  women: 'women',
  kids: 'kids',
} as const

export type SizeChartCategory = (typeof SIZE_CHART_CATEGORY)[keyof typeof SIZE_CHART_CATEGORY]

export const SIZE_CHART_STATUS = {
  pending: 'Pending',
  updated: 'Updated',
} as const

export type SizeChartStatus = (typeof SIZE_CHART_STATUS)[keyof typeof SIZE_CHART_STATUS]

const SIZE_CHART_STATUS_SET = new Set<string>(Object.values(SIZE_CHART_STATUS))

export function normalizeSizeChartStatus(raw: unknown): SizeChartStatus {
  const s = String(raw ?? '').trim()
  if (SIZE_CHART_STATUS_SET.has(s)) return s as SizeChartStatus
  return SIZE_CHART_STATUS.pending
}

/** Garment type slug stored in size_charts JSON (from Settings → Variants → Garment Type). */
export type GarmentType = string

export const LEGACY_GARMENT_SLUGS = ['shirt', 'trouser', 'shalwar'] as const

export type SizeLabel = string

export type SizeMeasurements = Record<string, string>

export type SizeChartMeasurements = Record<string, SizeMeasurements>

export type MeasurementField = MeasurementFieldDef

export function measurementFieldsForGarment(
  slug: GarmentType,
  garmentTypeRows: GarmentTypeRow[] = [],
  catalog: MeasurementFieldsCatalog = DEFAULT_MEASUREMENT_FIELDS
): MeasurementFieldDef[] {
  const profile = measurementProfileForSlug(slug, garmentTypeRows)
  return fieldsForProfile(profile, catalog)
}

export function garmentTypeLabel(slug: GarmentType, garmentTypeRows: GarmentTypeRow[] = []): string {
  return garmentTypeLabelFromRows(slug, garmentTypeRows)
}

export function formatGarmentTypesLabel(types: GarmentType[], garmentTypeRows: GarmentTypeRow[] = []): string {
  if (types.length === 0) return '—'
  return types.map((t) => garmentTypeLabel(t, garmentTypeRows)).join(', ')
}

export function formatSizesLabel(sizes: string[], orderHint: string[] = [...DEFAULT_SIZE_LABELS]): string {
  if (sizes.length === 0) return '—'
  return sortSizeLabels(sizes, orderHint).join(', ')
}

/** Selected sizes per garment type, e.g. { shirt: ['S','M'], trouser: ['L'], shalwar: ['M'] } */
export type GarmentSizeSelection = Partial<Record<GarmentType, string[]>>

/** Measurements nested by garment then size. */
export type FullMeasurements = Partial<Record<GarmentType, SizeChartMeasurements>>

export type SizeChart = {
  id: string
  article_code: string
  category: SizeChartCategory
  garment_types: GarmentType[]
  selected_sizes: GarmentSizeSelection
  measurements: FullMeasurements
  status: SizeChartStatus
  created_at: string
  updated_at: string
}

export type SizeChartInput = {
  article_code: string
  category: SizeChartCategory
  garment_types: GarmentType[]
  selected_sizes: GarmentSizeSelection
  measurements: FullMeasurements
}

const LEGACY_GARMENT_SLUG_SET = new Set<string>(LEGACY_GARMENT_SLUGS)

function isGarmentSlugKey(key: string, knownSlugs?: Set<string>): boolean {
  const k = key.toLowerCase()
  if (knownSlugs?.has(k)) return true
  return LEGACY_GARMENT_SLUG_SET.has(k)
}

function isSizeLabelKey(key: string, knownGarmentSlugs?: Set<string>): boolean {
  const k = key.trim().toUpperCase()
  if (isGarmentSlugKey(key, knownGarmentSlugs)) return false
  return k.length > 0
}

function normalizeGarmentSlug(raw: string): GarmentType {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '')
}

function parseGarmentTypes(row: Record<string, unknown>): GarmentType[] {
  const fromArray = row.garment_types
  if (Array.isArray(fromArray)) {
    const types = fromArray
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((s) => normalizeGarmentSlug(s))
    if (types.length > 0) return [...new Set(types)]
  }
  if (typeof row.garment_type === 'string' && row.garment_type.trim()) {
    return [normalizeGarmentSlug(row.garment_type)]
  }
  return []
}

function isLegacyFlatMeasurements(raw: Record<string, unknown>): boolean {
  const keys = Object.keys(raw)
  if (keys.length === 0) return false
  return keys.some((k) => isSizeLabelKey(k))
}

function parseSelectedSizes(row: Record<string, unknown>, garmentTypes: GarmentType[]): GarmentSizeSelection {
  const raw = row.selected_sizes
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const out: GarmentSizeSelection = {}
    for (const gt of garmentTypes) {
      const arr = (raw as Record<string, unknown>)[gt]
      if (Array.isArray(arr)) {
        out[gt] = arr.filter((s): s is string => typeof s === 'string' && isSizeLabelKey(s))
      }
    }
    if (Object.keys(out).length > 0) return out
  }

  const measurements = row.measurements
  if (!measurements || typeof measurements !== 'object' || Array.isArray(measurements)) return {}

  const m = measurements as Record<string, unknown>
  if (isLegacyFlatMeasurements(m) && garmentTypes.length === 1) {
    const sizes = Object.keys(m).filter((k) => isSizeLabelKey(k))
    return { [garmentTypes[0]]: sizes }
  }

  const out: GarmentSizeSelection = {}
  for (const gt of garmentTypes) {
    const block = m[gt]
    if (block && typeof block === 'object' && !Array.isArray(block)) {
      out[gt] = Object.keys(block as Record<string, unknown>).filter((k) => isSizeLabelKey(k))
    }
  }
  return out
}

function parseMeasurements(row: Record<string, unknown>, garmentTypes: GarmentType[]): FullMeasurements {
  const raw = row.measurements
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}

  const m = raw as Record<string, unknown>
  if (isLegacyFlatMeasurements(m) && garmentTypes.length === 1) {
    return { [garmentTypes[0]]: m as SizeChartMeasurements }
  }

  const out: FullMeasurements = {}
  for (const gt of garmentTypes) {
    const block = m[gt]
    if (block && typeof block === 'object' && !Array.isArray(block)) {
      out[gt] = block as SizeChartMeasurements
    }
  }
  return out
}

function rowToSizeChart(row: Record<string, unknown>): SizeChart {
  const garment_types = parseGarmentTypes(row)
  const selected_sizes = parseSelectedSizes(row, garment_types)
  const measurements = parseMeasurements(row, garment_types)
  return {
    id: String(row.id ?? ''),
    article_code: String(row.article_code ?? '').trim(),
    category: row.category === 'kids' ? 'kids' : 'women',
    garment_types,
    selected_sizes,
    measurements,
    status: normalizeSizeChartStatus(row.status),
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

export function emptyMeasurementsForGarment(
  slug: GarmentType,
  sizes: string[],
  garmentTypeRows: GarmentTypeRow[] = [],
  catalog: MeasurementFieldsCatalog = DEFAULT_MEASUREMENT_FIELDS
): SizeChartMeasurements {
  const fields = measurementFieldsForGarment(slug, garmentTypeRows, catalog)
  const perSize: SizeMeasurements = {}
  for (const f of fields) perSize[f.key] = ''
  const out: SizeChartMeasurements = {}
  for (const size of sizes) out[size] = { ...perSize }
  return out
}

export function emptyFullMeasurements(
  garmentTypes: GarmentType[],
  selectedSizes: GarmentSizeSelection,
  garmentTypeRows: GarmentTypeRow[] = [],
  catalog: MeasurementFieldsCatalog = DEFAULT_MEASUREMENT_FIELDS
): FullMeasurements {
  const out: FullMeasurements = {}
  for (const gt of garmentTypes) {
    out[gt] = emptyMeasurementsForGarment(gt, selectedSizes[gt] ?? [], garmentTypeRows, catalog)
  }
  return out
}

export function normalizeArticleCode(raw: string): string {
  return raw.trim().toUpperCase()
}

export function sanitizeFullMeasurements(
  raw: FullMeasurements,
  garmentTypes: GarmentType[],
  selectedSizes: GarmentSizeSelection,
  garmentTypeRows: GarmentTypeRow[] = [],
  catalog: MeasurementFieldsCatalog = DEFAULT_MEASUREMENT_FIELDS
): FullMeasurements {
  const out: FullMeasurements = {}
  for (const gt of garmentTypes) {
    const sizes = sortSizeLabels(selectedSizes[gt] ?? [])
    const fields = measurementFieldsForGarment(gt, garmentTypeRows, catalog)
    const perGarment: SizeChartMeasurements = {}
    const source = raw[gt] ?? {}
    for (const size of sizes) {
      const row = source[size] ?? {}
      const cleaned: SizeMeasurements = {}
      // Only persist keys present on the submitted row so unselected measurement
      // fields stay unselected when the chart is opened again for edit.
      for (const f of fields) {
        if (!(f.key in row)) continue
        cleaned[f.key] = String(row[f.key] ?? '').trim()
      }
      perGarment[size] = cleaned
    }
    out[gt] = perGarment
  }
  return out
}

export function sanitizeSelectedSizes(
  raw: GarmentSizeSelection,
  garmentTypes: GarmentType[]
): GarmentSizeSelection {
  const out: GarmentSizeSelection = {}
  for (const gt of garmentTypes) {
    const sizes = sortSizeLabels((raw[gt] ?? []).filter((s) => isSizeLabelKey(s)))
    if (sizes.length > 0) out[gt] = sizes
  }
  return out
}

export function allSizesInChart(chart: SizeChart): string[] {
  const set = new Set<string>()
  for (const gt of chart.garment_types) {
    for (const s of chart.selected_sizes[gt] ?? []) set.add(s)
  }
  return sortSizeLabels([...set])
}

function loadSizeCharts(userId: string): SizeChart[] {
  ensureSeeded(userId)
  return readJson<SizeChart[]>(userId, 'sizeCharts', [])
}

function saveSizeCharts(userId: string, charts: SizeChart[]): void {
  writeJson(userId, 'sizeCharts', charts)
}

export async function fetchSizeCharts(
  category: SizeChartCategory,
  _signal?: AbortSignal
): Promise<SizeChart[]> {
  const userId = requireUserId()
  return loadSizeCharts(userId)
    .filter((c) => c.category === category)
    .sort((a, b) => a.article_code.localeCompare(b.article_code))
}

export async function fetchSizeChartById(id: string): Promise<SizeChart | null> {
  const chartId = String(id ?? '').trim()
  if (!chartId) return null
  const userId = requireUserId()
  return loadSizeCharts(userId).find((chart) => chart.id === chartId) ?? null
}

function buildDbPayload(input: SizeChartInput, catalog: MeasurementFieldsCatalog) {
  const garment_types = [...input.garment_types]
  const selected_sizes = sanitizeSelectedSizes(input.selected_sizes, garment_types)
  const measurements = sanitizeFullMeasurements(
    input.measurements,
    garment_types,
    selected_sizes,
    [],
    catalog
  )
  return {
    article_code: normalizeArticleCode(input.article_code),
    category: input.category,
    garment_type: garment_types[0] ?? 'shirt',
    garment_types,
    selected_sizes,
    measurements,
  }
}

export async function createSizeChart(input: SizeChartInput): Promise<SizeChart> {
  const catalog = await fetchMeasurementFields()
  const payload = buildDbPayload(input, catalog)
  if (!payload.article_code) throw new Error('Article code is required.')
  if (payload.garment_types.length === 0) throw new Error('Select at least one garment type.')
  for (const gt of payload.garment_types) {
    if ((payload.selected_sizes[gt] ?? []).length === 0) {
      throw new Error(`Select at least one size for ${gt}.`)
    }
  }

  const userId = requireUserId()
  const charts = loadSizeCharts(userId)
  if (charts.some((c) => c.article_code === payload.article_code && c.category === payload.category)) {
    throw new Error(`Article code "${payload.article_code}" already exists.`)
  }
  const now = new Date().toISOString()
  const chart: SizeChart = {
    id: newId('sc'),
    article_code: payload.article_code,
    category: payload.category,
    garment_types: payload.garment_types,
    selected_sizes: payload.selected_sizes,
    measurements: payload.measurements,
    status: SIZE_CHART_STATUS.pending,
    created_at: now,
    updated_at: now,
  }
  charts.push(chart)
  saveSizeCharts(userId, charts)
  bumpDashboardDataRevision()
  return chart
}

export async function updateSizeChart(id: string, input: SizeChartInput): Promise<SizeChart> {
  const catalog = await fetchMeasurementFields()
  const payload = buildDbPayload(input, catalog)
  if (!payload.article_code) throw new Error('Article code is required.')
  if (payload.garment_types.length === 0) throw new Error('Select at least one garment type.')
  for (const gt of payload.garment_types) {
    if ((payload.selected_sizes[gt] ?? []).length === 0) {
      throw new Error(`Select at least one size for ${gt}.`)
    }
  }

  const userId = requireUserId()
  const charts = loadSizeCharts(userId)
  const idx = charts.findIndex((c) => c.id === id && c.category === input.category)
  if (idx < 0) throw new Error('Size chart not found.')
  if (
    charts.some(
      (c) =>
        c.id !== id &&
        c.article_code === payload.article_code &&
        c.category === payload.category
    )
  ) {
    throw new Error(`Article code "${payload.article_code}" already exists.`)
  }
  const updated: SizeChart = {
    ...charts[idx],
    article_code: payload.article_code,
    garment_types: payload.garment_types,
    selected_sizes: payload.selected_sizes,
    measurements: payload.measurements,
    updated_at: new Date().toISOString(),
  }
  charts[idx] = updated
  saveSizeCharts(userId, charts)
  bumpDashboardDataRevision()
  return updated
}

export async function updateSizeChartStatus(
  id: string,
  category: SizeChartCategory,
  status: SizeChartStatus
): Promise<SizeChart> {
  const normalized = normalizeSizeChartStatus(status)
  const userId = requireUserId()
  const charts = loadSizeCharts(userId)
  const idx = charts.findIndex((c) => c.id === id && c.category === category)
  if (idx < 0) throw new Error('Size chart not found.')
  const updated: SizeChart = {
    ...charts[idx],
    status: normalized,
    updated_at: new Date().toISOString(),
  }
  charts[idx] = updated
  saveSizeCharts(userId, charts)
  bumpDashboardDataRevision()
  return updated
}

export async function deleteSizeChart(id: string, category: SizeChartCategory): Promise<void> {
  const userId = requireUserId()
  const charts = loadSizeCharts(userId).filter((c) => !(c.id === id && c.category === category))
  saveSizeCharts(userId, charts)
  bumpDashboardDataRevision()
}
