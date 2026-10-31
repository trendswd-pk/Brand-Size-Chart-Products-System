import type { MeasurementProfile } from './sizeVariants'
import { ensureSeeded, newId, readJson, requireUserId, writeJson } from './demoStore'

export type MeasurementFieldRow = {
  id: string
  label: string
  field_key: string
  sort_order: number
  auto_select: boolean
  created_at: string
}

export type MeasurementFieldDef = {
  key: string
  label: string
}

export type MeasurementFieldTable = 'shirt_measurements' | 'bottom_measurements' | 'dupatta_measurements'

export type MeasurementFieldsCatalog = {
  shirtRows: MeasurementFieldRow[]
  bottomRows: MeasurementFieldRow[]
  dupattaRows: MeasurementFieldRow[]
}

const DEFAULT_SHIRT_ROWS: MeasurementFieldRow[] = [
  { id: 'default-sm-1', label: 'LENGTH', field_key: 'length', sort_order: 1, auto_select: true, created_at: '' },
  { id: 'default-sm-2', label: 'SHOULDER', field_key: 'shoulder', sort_order: 2, auto_select: true, created_at: '' },
  { id: 'default-sm-3', label: 'CHEST', field_key: 'chest', sort_order: 3, auto_select: true, created_at: '' },
  { id: 'default-sm-4', label: 'FRONT BORDER', field_key: 'front_border', sort_order: 4, auto_select: true, created_at: '' },
  { id: 'default-sm-5', label: 'ARM HOLE', field_key: 'arm_hole', sort_order: 5, auto_select: true, created_at: '' },
  { id: 'default-sm-6', label: 'SLEEVE LENGTH', field_key: 'sleeve_length', sort_order: 6, auto_select: true, created_at: '' },
  { id: 'default-sm-7', label: 'SLEEVE OPENING', field_key: 'sleeve_opening', sort_order: 7, auto_select: true, created_at: '' },
]

const DEFAULT_BOTTOM_ROWS: MeasurementFieldRow[] = [
  { id: 'default-bm-1', label: 'WAIST', field_key: 'waist', sort_order: 1, auto_select: true, created_at: '' },
  { id: 'default-bm-2', label: 'LENGTH', field_key: 'length', sort_order: 2, auto_select: true, created_at: '' },
  { id: 'default-bm-3', label: 'THIGH', field_key: 'thigh', sort_order: 3, auto_select: true, created_at: '' },
  { id: 'default-bm-4', label: 'BOTTOM', field_key: 'bottom', sort_order: 4, auto_select: true, created_at: '' },
  { id: 'default-bm-5', label: 'HIP', field_key: 'hip', sort_order: 5, auto_select: true, created_at: '' },
]

const DEFAULT_DUPATTA_ROWS: MeasurementFieldRow[] = [
  { id: 'default-dm-1', label: 'LENGTH', field_key: 'length', sort_order: 1, auto_select: true, created_at: '' },
  { id: 'default-dm-2', label: 'WIDTH', field_key: 'width', sort_order: 2, auto_select: true, created_at: '' },
]

export const DEFAULT_MEASUREMENT_FIELDS: MeasurementFieldsCatalog = {
  shirtRows: DEFAULT_SHIRT_ROWS,
  bottomRows: DEFAULT_BOTTOM_ROWS,
  dupattaRows: DEFAULT_DUPATTA_ROWS,
}

const MEASUREMENT_FIELDS_CACHE_KEY = 'trends-wd-measurement-fields-cache-v3'
export const MEASUREMENT_FIELDS_UPDATED_EVENT = 'trends-wd-measurement-fields-updated'

const TABLE_SCOPE: Record<MeasurementFieldTable, string> = {
  shirt_measurements: 'Shirt',
  bottom_measurements: 'Bottom',
  dupatta_measurements: 'Dupatta',
}

export function normalizeMeasurementLabel(raw: string): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').toUpperCase()
}

export function measurementLabelToKey(label: string): string {
  return normalizeMeasurementLabel(label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function rowToMeasurementField(row: Record<string, unknown>): MeasurementFieldRow {
  const label = normalizeMeasurementLabel(String(row.label ?? ''))
  const field_key = String(row.field_key ?? '').trim() || measurementLabelToKey(label)
  return {
    id: String(row.id ?? ''),
    label,
    field_key,
    sort_order: Number(row.sort_order) || 0,
    auto_select: row.auto_select === true,
    created_at: String(row.created_at ?? ''),
  }
}

function sortRows(rows: MeasurementFieldRow[]): MeasurementFieldRow[] {
  return [...rows].sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label))
}

function buildCatalog(
  shirtRows: MeasurementFieldRow[],
  bottomRows: MeasurementFieldRow[],
  dupattaRows: MeasurementFieldRow[]
): MeasurementFieldsCatalog {
  return {
    shirtRows: sortRows(shirtRows),
    bottomRows: sortRows(bottomRows),
    dupattaRows: sortRows(dupattaRows),
  }
}

function rowsForProfile(profile: MeasurementProfile, catalog: MeasurementFieldsCatalog): MeasurementFieldRow[] {
  if (profile === 'shirt') return catalog.shirtRows
  if (profile === 'dupatta') return catalog.dupattaRows
  return catalog.bottomRows
}

export function rowsToFieldDefs(rows: MeasurementFieldRow[]): MeasurementFieldDef[] {
  return sortRows(rows).map((r) => ({ key: r.field_key, label: r.label }))
}

export function fieldsForProfile(
  profile: MeasurementProfile,
  catalog: MeasurementFieldsCatalog = DEFAULT_MEASUREMENT_FIELDS
): MeasurementFieldDef[] {
  return rowsToFieldDefs(rowsForProfile(profile, catalog))
}

export function autoSelectFieldKeysForProfile(
  profile: MeasurementProfile,
  catalog: MeasurementFieldsCatalog = DEFAULT_MEASUREMENT_FIELDS
): string[] {
  return sortRows(rowsForProfile(profile, catalog).filter((r) => r.auto_select)).map((r) => r.field_key)
}

export function readCachedMeasurementFields(): MeasurementFieldsCatalog {
  if (typeof window === 'undefined') return { ...DEFAULT_MEASUREMENT_FIELDS }
  try {
    const raw = window.localStorage.getItem(MEASUREMENT_FIELDS_CACHE_KEY)
    if (!raw) return { ...DEFAULT_MEASUREMENT_FIELDS }
    const parsed = JSON.parse(raw) as Partial<MeasurementFieldsCatalog>
    const shirtRows = Array.isArray(parsed.shirtRows) ? parsed.shirtRows : DEFAULT_MEASUREMENT_FIELDS.shirtRows
    const bottomRows = Array.isArray(parsed.bottomRows) ? parsed.bottomRows : DEFAULT_MEASUREMENT_FIELDS.bottomRows
    const dupattaRows = Array.isArray(parsed.dupattaRows)
      ? parsed.dupattaRows
      : DEFAULT_MEASUREMENT_FIELDS.dupattaRows
    return buildCatalog(shirtRows, bottomRows, dupattaRows)
  } catch {
    return { ...DEFAULT_MEASUREMENT_FIELDS }
  }
}

/** Write measurement-fields cache only — does not broadcast (safe inside the provider apply path). */
export function persistMeasurementFields(catalog: MeasurementFieldsCatalog): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(MEASUREMENT_FIELDS_CACHE_KEY, JSON.stringify(catalog))
  } catch {
    // ignore
  }
}

export function notifyMeasurementFieldsUpdated(catalog: MeasurementFieldsCatalog): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(MEASUREMENT_FIELDS_UPDATED_EVENT, { detail: catalog }))
  } catch {
    // ignore
  }
}

/** Persist + notify other listeners (settings mutations / cross-tab sync). */
export function cacheMeasurementFields(catalog: MeasurementFieldsCatalog): void {
  persistMeasurementFields(catalog)
  notifyMeasurementFieldsUpdated(catalog)
}

function catalogKey(table: MeasurementFieldTable): keyof MeasurementFieldsCatalog {
  if (table === 'shirt_measurements') return 'shirtRows'
  if (table === 'dupatta_measurements') return 'dupattaRows'
  return 'bottomRows'
}

function loadCatalog(userId: string): MeasurementFieldsCatalog {
  ensureSeeded(userId)
  const stored = readJson<Partial<MeasurementFieldsCatalog> | null>(userId, 'measurementFields', null)
  if (!stored) {
    const catalog = { ...DEFAULT_MEASUREMENT_FIELDS }
    writeJson(userId, 'measurementFields', catalog)
    return catalog
  }
  return buildCatalog(
    Array.isArray(stored.shirtRows) ? stored.shirtRows : DEFAULT_MEASUREMENT_FIELDS.shirtRows,
    Array.isArray(stored.bottomRows) ? stored.bottomRows : DEFAULT_MEASUREMENT_FIELDS.bottomRows,
    Array.isArray(stored.dupattaRows) ? stored.dupattaRows : DEFAULT_MEASUREMENT_FIELDS.dupattaRows
  )
}

function saveCatalog(userId: string, catalog: MeasurementFieldsCatalog): void {
  writeJson(userId, 'measurementFields', catalog)
  cacheMeasurementFields(catalog)
}

export async function fetchMeasurementFields(): Promise<MeasurementFieldsCatalog> {
  const userId = requireUserId()
  const catalog = loadCatalog(userId)
  cacheMeasurementFields(catalog)
  return catalog
}

function nextSortOrderFromRows(rows: MeasurementFieldRow[]): number {
  return rows.reduce((max, row) => Math.max(max, Number(row.sort_order) || 0), 0) + 1
}

function duplicateMessage(table: MeasurementFieldTable, label: string, fieldKey: string): string {
  const scope = TABLE_SCOPE[table]
  return `Measurement "${label}" or key "${fieldKey}" already exists in ${scope} measurements.`
}

export async function addMeasurementField(
  table: MeasurementFieldTable,
  labelRaw: string
): Promise<MeasurementFieldRow> {
  const label = normalizeMeasurementLabel(labelRaw)
  if (!label) throw new Error('Measurement label is required.')
  const field_key = measurementLabelToKey(label)
  if (!field_key) throw new Error('Measurement label is required.')
  const userId = requireUserId()
  const catalog = await fetchMeasurementFields()
  const key = catalogKey(table)
  const rows = catalog[key]
  if (rows.some((r) => r.label === label || r.field_key === field_key)) {
    throw new Error(duplicateMessage(table, label, field_key))
  }
  const row: MeasurementFieldRow = {
    id: newId('mf'),
    label,
    field_key,
    sort_order: nextSortOrderFromRows(rows),
    auto_select: false,
    created_at: new Date().toISOString(),
  }
  const next = buildCatalog(
    key === 'shirtRows' ? [...rows, row] : catalog.shirtRows,
    key === 'bottomRows' ? [...rows, row] : catalog.bottomRows,
    key === 'dupattaRows' ? [...rows, row] : catalog.dupattaRows
  )
  saveCatalog(userId, next)
  return row
}

export async function updateMeasurementField(
  table: MeasurementFieldTable,
  id: string,
  labelRaw: string
): Promise<MeasurementFieldRow> {
  const label = normalizeMeasurementLabel(labelRaw)
  if (!label) throw new Error('Measurement label is required.')
  const userId = requireUserId()
  const catalog = await fetchMeasurementFields()
  const key = catalogKey(table)
  if (catalog[key].some((r) => r.id !== id && r.label === label)) {
    throw new Error(duplicateMessage(table, label, ''))
  }
  let updated: MeasurementFieldRow | null = null
  const rows = catalog[key].map((r) => {
    if (r.id !== id) return r
    updated = { ...r, label }
    return updated
  })
  if (!updated) throw new Error('Measurement field not found.')
  const next = buildCatalog(
    key === 'shirtRows' ? rows : catalog.shirtRows,
    key === 'bottomRows' ? rows : catalog.bottomRows,
    key === 'dupattaRows' ? rows : catalog.dupattaRows
  )
  saveCatalog(userId, next)
  return updated
}

export async function updateMeasurementFieldAutoSelect(
  table: MeasurementFieldTable,
  id: string,
  auto_select: boolean
): Promise<MeasurementFieldRow> {
  const userId = requireUserId()
  const catalog = await fetchMeasurementFields()
  const key = catalogKey(table)
  let updated: MeasurementFieldRow | null = null
  const rows = catalog[key].map((r) => {
    if (r.id !== id) return r
    updated = { ...r, auto_select }
    return updated
  })
  if (!updated) throw new Error('Measurement field not found.')
  const next = buildCatalog(
    key === 'shirtRows' ? rows : catalog.shirtRows,
    key === 'bottomRows' ? rows : catalog.bottomRows,
    key === 'dupattaRows' ? rows : catalog.dupattaRows
  )
  saveCatalog(userId, next)
  return updated
}

export async function deleteMeasurementField(table: MeasurementFieldTable, id: string): Promise<void> {
  const userId = requireUserId()
  const catalog = await fetchMeasurementFields()
  const key = catalogKey(table)
  const rows = catalog[key].filter((r) => r.id !== id)
  const next = buildCatalog(
    key === 'shirtRows' ? rows : catalog.shirtRows,
    key === 'bottomRows' ? rows : catalog.bottomRows,
    key === 'dupattaRows' ? rows : catalog.dupattaRows
  )
  saveCatalog(userId, next)
}
