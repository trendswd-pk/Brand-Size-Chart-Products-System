'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Settings2, Wand2 } from 'lucide-react'
import {
  emptyFullMeasurements,
  garmentTypeLabel,
  measurementFieldsForGarment,
  normalizeArticleCode,
  sortSizeLabels,
  type FullMeasurements,
  type GarmentSizeSelection,
  type GarmentType,
  type SizeChart,
  type SizeChartCategory,
} from '@/lib/sizeCharts'
import { measurementProfileForSlug, type GarmentTypeRow } from '@/lib/sizeVariants'
import { autoSelectFieldKeysForProfile, type MeasurementFieldsCatalog } from '@/lib/measurementFields'
import { useMeasurementFields } from '@/context/MeasurementFieldsContext'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import GarmentSelectionModal, {
  type GarmentMeasurementSelection,
  type GarmentSelectionState,
} from '@/components/size-chart/GarmentSelectionModal'
import {
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
} from '@/components/FormModal'
import {
  sizeChartBodyRowClass,
  sizeChartFieldInputClass,
  sizeChartFormBodyClass,
  sizeChartFormFooterActionsClass,
  sizeChartFormFooterPrimaryButtonClass,
  sizeChartFormFooterSecondaryButtonClass,
  sizeChartFormOverlayClass,
  sizeChartFormPanelClass,
  sizeChartInputClass,
  sizeChartInputErrorClass,
  sizeChartTabListClass,
  sizeChartTabPanelClass,
  sizeChartTabButtonClass,
  sizeChartStickyMeasureClass,
  sizeChartStickyThClass,
  sizeChartTableClass,
  sizeChartTableShellClass,
  sizeChartThClass,
  sizeChartTheadRowClass,
} from '@/components/size-chart/sizeChartStyles'
import { defaultNewChartGarmentState } from '@/lib/sizeChartFormDefaults'
import { applyWaistDefaultsToMeasurements } from '@/lib/sizeChartWaistDefaults'
import { fetchSizeChartBrandCatalog, type SizeChartBrandOption } from '@/lib/sizeChartBrandOptions'

const articleInputClass = sizeChartFieldInputClass
const inputClass = sizeChartInputClass

export type SizeChartFormValues = {
  article_code: string
  brand: string
  garment_types: GarmentType[]
  selected_sizes: GarmentSizeSelection
  measurements: FullMeasurements
}

type SizeChartEntryFormProps = {
  open: boolean
  editing: SizeChart | null
  duplicateFrom?: SizeChart | null
  category: SizeChartCategory
  sizeLabels: string[]
  autoSelectSizes: string[]
  garmentTypeOptions: GarmentTypeRow[]
  onClose: () => void
  onSubmit: (values: SizeChartFormValues) => Promise<void>
  submitting?: boolean
}

function buildInitialMeasurementSelection(
  editing: SizeChart,
  garment_types: GarmentType[],
  garmentTypeOptions: GarmentTypeRow[],
  catalog: MeasurementFieldsCatalog
): GarmentMeasurementSelection {
  const out: GarmentMeasurementSelection = {}
  for (const gt of garment_types) {
    const catalogFields = measurementFieldsForGarment(gt, garmentTypeOptions, catalog)
    const keyOrder = catalogFields.map((f) => f.key)
    const used = new Set<string>()
    const nonEmpty = new Set<string>()
    const perGarment = editing.measurements[gt] ?? {}
    for (const size of editing.selected_sizes[gt] ?? []) {
      const row = perGarment[size] ?? {}
      for (const key of keyOrder) {
        if (!(key in row)) continue
        used.add(key)
        if (String(row[key] ?? '').trim()) nonEmpty.add(key)
      }
    }
    const autoKeys = autoSelectFieldKeysForProfile(
      measurementProfileForSlug(gt, garmentTypeOptions),
      catalog
    )
    if (used.size === 0) {
      out[gt] = autoKeys
    } else if (used.size === keyOrder.length && keyOrder.length > 0) {
      // Legacy rows wrote every catalog key (including unselected). Prefer Auto
      // defaults, and keep any non-auto fields that already have values.
      const autoSet = new Set(autoKeys)
      out[gt] = keyOrder.filter((k) => autoSet.has(k) || nonEmpty.has(k))
    } else {
      out[gt] = keyOrder.filter((k) => used.has(k))
    }
  }
  return out
}

function buildInitialValues(
  editing: SizeChart | null,
  category: SizeChartCategory,
  sizeLabels: string[],
  autoSelectSizes: string[],
  garmentTypeOptions: GarmentTypeRow[],
  measurementCatalog: MeasurementFieldsCatalog
): {
  article_code: string
  brand: string
  garment_types: GarmentType[]
  selected_sizes: GarmentSizeSelection
  selected_measurement_fields: GarmentMeasurementSelection
  measurements: FullMeasurements
} {
  if (editing) {
    const garment_types = [...editing.garment_types]
    const selected_sizes: GarmentSizeSelection = {}
    for (const gt of garment_types) {
      selected_sizes[gt] = sortSizeLabels(editing.selected_sizes[gt] ?? [], sizeLabels)
    }
    const selected_measurement_fields = buildInitialMeasurementSelection(
      editing,
      garment_types,
      garmentTypeOptions,
      measurementCatalog
    )
    const measurements = emptyFullMeasurements(
      garment_types,
      selected_sizes,
      garmentTypeOptions,
      measurementCatalog
    )
    for (const gt of garment_types) {
      const allowed = new Set(selected_measurement_fields[gt] ?? [])
      const src = editing.measurements[gt] ?? {}
      for (const size of selected_sizes[gt] ?? []) {
        const row = { ...(measurements[gt]?.[size] ?? {}) }
        for (const key of allowed) {
          row[key] = src[size]?.[key] ?? row[key] ?? ''
        }
        measurements[gt] = { ...(measurements[gt] ?? {}), [size]: row }
      }
    }
    return {
      article_code: editing.article_code,
      brand: String(editing.brand ?? '').trim(),
      garment_types,
      selected_sizes,
      selected_measurement_fields,
      measurements,
    }
  }

  const defaults = defaultNewChartGarmentState(
    category,
    sizeLabels,
    autoSelectSizes,
    garmentTypeOptions,
    measurementCatalog
  )
  const measurements = pruneMeasurements(
    {},
    defaults.garment_types,
    defaults.selected_sizes,
    defaults.selected_measurement_fields,
    garmentTypeOptions,
    measurementCatalog
  )

  return {
    article_code: '',
    brand: '',
    garment_types: defaults.garment_types,
    selected_sizes: defaults.selected_sizes,
    selected_measurement_fields: defaults.selected_measurement_fields,
    measurements,
  }
}

function garmentSummary(
  types: GarmentType[],
  selectedSizes: GarmentSizeSelection,
  garmentTypeOptions: GarmentTypeRow[]
): string {
  if (types.length === 0) return 'Click to select garments, sizes & measurements…'
  return types
    .map((t) => {
      const sizes = (selectedSizes[t] ?? []).join(', ')
      return sizes
        ? `${garmentTypeLabel(t, garmentTypeOptions)} (${sizes})`
        : garmentTypeLabel(t, garmentTypeOptions)
    })
    .join(' · ')
}

function measurementRowsForSizes(
  type: GarmentType,
  sizes: string[],
  fieldKeys: string[],
  existing: Record<string, Record<string, string>> = {},
  garmentTypeOptions: GarmentTypeRow[],
  measurementCatalog: MeasurementFieldsCatalog
) {
  const fields = measurementFieldsForGarment(type, garmentTypeOptions, measurementCatalog).filter((f) =>
    fieldKeys.includes(f.key)
  )
  const out = { ...existing }
  for (const size of sizes) {
    const row: Record<string, string> = {}
    for (const f of fields) row[f.key] = existing[size]?.[f.key] ?? ''
    out[size] = row
  }
  return out
}

function pruneMeasurements(
  measurements: FullMeasurements,
  garmentTypes: GarmentType[],
  selectedSizes: GarmentSizeSelection,
  selectedMeasurementFields: GarmentMeasurementSelection,
  garmentTypeOptions: GarmentTypeRow[],
  catalog: MeasurementFieldsCatalog
): FullMeasurements {
  const out: FullMeasurements = {}
  for (const gt of garmentTypes) {
    const fieldKeys = selectedMeasurementFields[gt] ?? []
    const sizes = selectedSizes[gt] ?? []
    out[gt] = measurementRowsForSizes(
      gt,
      sizes,
      fieldKeys,
      measurements[gt] ?? {},
      garmentTypeOptions,
      catalog
    )
  }
  return out
}

type EmptyMeasurementCell = {
  garment: GarmentType
  size: string
  fieldKey: string
  fieldLabel: string
}

function measurementCellKey(garment: GarmentType, size: string, fieldKey: string): string {
  return `${garment}|${size}|${fieldKey}`
}

function findEmptyMeasurementCells(
  garmentTypes: GarmentType[],
  selectedSizes: GarmentSizeSelection,
  selectedMeasurementFields: GarmentMeasurementSelection,
  measurements: FullMeasurements,
  garmentTypeOptions: GarmentTypeRow[],
  catalog: MeasurementFieldsCatalog
): EmptyMeasurementCell[] {
  const empty: EmptyMeasurementCell[] = []
  for (const gt of garmentTypes) {
    const fieldKeys = selectedMeasurementFields[gt] ?? []
    const fields = measurementFieldsForGarment(gt, garmentTypeOptions, catalog).filter((f) =>
      fieldKeys.includes(f.key)
    )
    for (const size of selectedSizes[gt] ?? []) {
      for (const field of fields) {
        const val = measurements[gt]?.[size]?.[field.key] ?? ''
        if (!String(val).trim()) {
          empty.push({ garment: gt, size, fieldKey: field.key, fieldLabel: field.label })
        }
      }
    }
  }
  return empty
}

export default function SizeChartEntryForm({
  open,
  editing,
  duplicateFrom = null,
  category,
  sizeLabels,
  autoSelectSizes,
  garmentTypeOptions,
  onClose,
  onSubmit,
  submitting = false,
}: SizeChartEntryFormProps) {
  const { catalog: measurementCatalog } = useMeasurementFields()
  const [articleCode, setArticleCode] = useState('')
  const [brand, setBrand] = useState('')
  const [brandOptions, setBrandOptions] = useState<SizeChartBrandOption[]>([])
  const [brandOptionsLoading, setBrandOptionsLoading] = useState(false)
  const [brandOptionsError, setBrandOptionsError] = useState('')
  const [garmentTypes, setGarmentTypes] = useState<GarmentType[]>([])
  const [selectedSizes, setSelectedSizes] = useState<GarmentSizeSelection>({})
  const [selectedMeasurementFields, setSelectedMeasurementFields] = useState<GarmentMeasurementSelection>({})
  const [measurements, setMeasurements] = useState<FullMeasurements>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [invalidMeasurementCells, setInvalidMeasurementCells] = useState<Set<string>>(() => new Set())
  const [garmentModalOpen, setGarmentModalOpen] = useState(false)
  const [activeGarmentTab, setActiveGarmentTab] = useState<GarmentType | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const focusNextTabRef = useRef<GarmentType | null>(null)
  const focusMeasurementRef = useRef<EmptyMeasurementCell | null>(null)

  const isDuplicate = !editing && !!duplicateFrom
  const prefillChart = editing ?? duplicateFrom

  const prefillChartId = prefillChart?.id ?? null

  useEffect(() => {
    if (!open) return
    const initial = buildInitialValues(
      prefillChart,
      category,
      sizeLabels,
      autoSelectSizes,
      garmentTypeOptions,
      measurementCatalog
    )
    setArticleCode(initial.article_code)
    setBrand(initial.brand)
    setGarmentTypes(initial.garment_types)
    setSelectedSizes(initial.selected_sizes)
    setSelectedMeasurementFields(initial.selected_measurement_fields)
    setMeasurements(initial.measurements)
    setFormError(null)
    setInvalidMeasurementCells(new Set())
    setGarmentModalOpen(false)
    setActiveGarmentTab(initial.garment_types[0] ?? null)
    // Only re-seed when the dialog opens or the chart id changes. Refreshing
    // auto-select / catalog lists must not re-check sizes or measurements the
    // user already cleared.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional open/id gate
  }, [open, prefillChartId, category])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setBrandOptionsLoading(true)
    setBrandOptionsError('')
    void fetchSizeChartBrandCatalog()
      .then((catalog) => {
        if (!cancelled) setBrandOptions(catalog.options)
      })
      .catch((err) => {
        if (!cancelled) {
          setBrandOptions([])
          setBrandOptionsError(err instanceof Error ? err.message : 'Could not load Brands.')
        }
      })
      .finally(() => {
        if (!cancelled) setBrandOptionsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  const garmentSlugs = useMemo(() => garmentTypeOptions.map((r) => r.slug), [garmentTypeOptions])

  const garmentTabs = useMemo(
    () => garmentSlugs.filter((slug) => garmentTypes.includes(slug)),
    [garmentSlugs, garmentTypes]
  )

  useEffect(() => {
    if (garmentTabs.length === 0) {
      setActiveGarmentTab(null)
      return
    }
    if (!activeGarmentTab || !garmentTabs.includes(activeGarmentTab)) {
      setActiveGarmentTab(garmentTabs[garmentTabs.length - 1] ?? null)
    }
  }, [garmentTabs, activeGarmentTab])

  useEffect(() => {
    const nextTab = focusNextTabRef.current
    if (!nextTab || !formRef.current) return
    focusNextTabRef.current = null
    const first = formRef.current.querySelector<HTMLInputElement>(
      `input[data-size-chart-entry][data-garment-tab="${nextTab}"]`
    )
    first?.focus()
    first?.select()
  }, [activeGarmentTab])

  useEffect(() => {
    const cell = focusMeasurementRef.current
    if (!cell || !formRef.current) return
    focusMeasurementRef.current = null
    const focusInput = () => {
      const input = formRef.current?.querySelector<HTMLInputElement>(
        `input[data-garment-tab="${cell.garment}"][data-size-label="${cell.size}"][data-field-key="${cell.fieldKey}"]`
      )
      input?.focus()
      input?.select()
    }
    requestAnimationFrame(() => requestAnimationFrame(focusInput))
  }, [activeGarmentTab])

  const getEntryInputs = useCallback((form: HTMLFormElement): HTMLInputElement[] => {
    return Array.from(form.querySelectorAll<HTMLInputElement>('input[data-size-chart-entry]')).filter(
      (el) => !el.disabled && el.getClientRects().length > 0
    )
  }, [])

  const handleFormKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLFormElement>) => {
      if (e.key !== 'Enter') return
      if (!(e.target instanceof HTMLInputElement)) return
      if (!('sizeChartEntry' in e.target.dataset)) return

      e.preventDefault()
      e.stopPropagation()

      const form = e.currentTarget
      const inputs = getEntryInputs(form)
      const idx = inputs.indexOf(e.target)

      if (idx >= 0 && idx < inputs.length - 1) {
        const next = inputs[idx + 1]
        next.focus()
        next.select()
        return
      }

      if (e.target.id === 'article-code' && garmentTabs.length === 0) {
        form.querySelector<HTMLButtonElement>('[data-garment-type-trigger]')?.focus()
        return
      }

      const tabIdx = activeGarmentTab ? garmentTabs.indexOf(activeGarmentTab) : -1
      if (tabIdx >= 0 && tabIdx < garmentTabs.length - 1) {
        const nextTab = garmentTabs[tabIdx + 1]
        focusNextTabRef.current = nextTab
        setActiveGarmentTab(nextTab)
      }
    },
    [activeGarmentTab, garmentTabs, getEntryInputs]
  )

  const garmentSelectionState = useMemo<GarmentSelectionState>(
    () => ({
      garmentTypes,
      selectedSizes,
      selectedMeasurementFields,
    }),
    [garmentTypes, selectedSizes, selectedMeasurementFields]
  )

  const applyGarmentSelection = useCallback(
    (next: GarmentSelectionState) => {
      setGarmentTypes(next.garmentTypes)
      setSelectedSizes(next.selectedSizes)
      setSelectedMeasurementFields(next.selectedMeasurementFields)
      setMeasurements((prev) =>
        pruneMeasurements(
          prev,
          next.garmentTypes,
          next.selectedSizes,
          next.selectedMeasurementFields,
          garmentTypeOptions,
          measurementCatalog
        )
      )
      if (next.garmentTypes.length > 0) {
        setActiveGarmentTab(next.garmentTypes[next.garmentTypes.length - 1] ?? null)
      }
    },
    [garmentTypeOptions, measurementCatalog]
  )

  const setCell = useCallback((garment: GarmentType, size: string, fieldKey: string, value: string) => {
    const cellKey = measurementCellKey(garment, size, fieldKey)
    setInvalidMeasurementCells((prev) => {
      if (!prev.has(cellKey) || !String(value).trim()) return prev
      const next = new Set(prev)
      next.delete(cellKey)
      return next
    })
    setMeasurements((prev) => ({
      ...prev,
      [garment]: {
        ...(prev[garment] ?? {}),
        [size]: {
          ...(prev[garment]?.[size] ?? {}),
          [fieldKey]: value,
        },
      },
    }))
  }, [])

  const applyWaistDefaults = useCallback((garment: GarmentType, sizes: string[]) => {
    const filledKeys = sizes
      .filter((size) => Boolean(size.trim()))
      .map((size) => measurementCellKey(garment, size, 'waist'))
    setMeasurements((prev) => applyWaistDefaultsToMeasurements(prev, garment, sizes))
    if (filledKeys.length === 0) return
    setInvalidMeasurementCells((prev) => {
      if (prev.size === 0) return prev
      const next = new Set(prev)
      for (const key of filledKeys) next.delete(key)
      return next
    })
  }, [])

  const measurementSections = useMemo(() => {
    return garmentTabs.map((gt) => {
      const fieldKeys = selectedMeasurementFields[gt] ?? []
      const fields = measurementFieldsForGarment(gt, garmentTypeOptions, measurementCatalog).filter((f) =>
        fieldKeys.includes(f.key)
      )
      return {
        type: gt,
        sizes: selectedSizes[gt] ?? [],
        fields,
      }
    })
  }, [garmentTabs, selectedSizes, selectedMeasurementFields, garmentTypeOptions, measurementCatalog])

  const activeSection = useMemo(
    () => measurementSections.find((s) => s.type === activeGarmentTab) ?? null,
    [measurementSections, activeGarmentTab]
  )

  const saveForm = useCallback(async () => {
    const code = normalizeArticleCode(articleCode)
    const selectedBrand = brand.trim()
    if (!selectedBrand) {
      setFormError('Brand is required.')
      return
    }
    if (!code) {
      setFormError('Article code is required.')
      return
    }
    if (garmentTypes.length === 0) {
      setFormError('Select at least one garment type.')
      return
    }
    for (const gt of garmentTypes) {
      if ((selectedSizes[gt] ?? []).length === 0) {
        setFormError(`Select at least one size for ${garmentTypeLabel(gt, garmentTypeOptions)}.`)
        return
      }
      if ((selectedMeasurementFields[gt] ?? []).length === 0) {
        setFormError(`Select at least one measurement for ${garmentTypeLabel(gt, garmentTypeOptions)}.`)
        return
      }
    }

    const emptyCells = findEmptyMeasurementCells(
      garmentTypes,
      selectedSizes,
      selectedMeasurementFields,
      measurements,
      garmentTypeOptions,
      measurementCatalog
    )
    if (emptyCells.length > 0) {
      setFormError(null)
      setInvalidMeasurementCells(
        new Set(emptyCells.map((cell) => measurementCellKey(cell.garment, cell.size, cell.fieldKey)))
      )
      focusMeasurementRef.current = emptyCells[0]
      setActiveGarmentTab(emptyCells[0].garment)
      return
    }

    setFormError(null)
    setInvalidMeasurementCells(new Set())
    const cleaned = pruneMeasurements(
      measurements,
      garmentTypes,
      selectedSizes,
      selectedMeasurementFields,
      garmentTypeOptions,
      measurementCatalog
    )
    try {
      await onSubmit({
        article_code: code,
        brand: selectedBrand,
        garment_types: garmentTypes,
        selected_sizes: selectedSizes,
        measurements: cleaned,
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save size chart.')
    }
  }, [
    articleCode,
    brand,
    garmentTypes,
    selectedSizes,
    selectedMeasurementFields,
    measurements,
    garmentTypeOptions,
    measurementCatalog,
    onSubmit,
  ])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await saveForm()
  }

  if (!open) return null

  return (
    <>
      <div className={sizeChartFormOverlayClass} role="dialog" aria-modal="true" aria-labelledby="size-chart-form-title">
        <div className={sizeChartFormPanelClass}>
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            onKeyDownCapture={handleFormKeyDown}
            className="flex h-full min-h-0 flex-col"
          >
            <FormModalHeader
              titleId="size-chart-form-title"
              title={editing ? 'Edit Size Chart' : isDuplicate ? 'Duplicate Size Chart' : 'Add Size Chart'}
              subtitle={
                editing
                  ? editing.article_code
                  : isDuplicate
                    ? 'Update the article code if needed, then save as a new chart'
                    : 'Brand and article code, then garment setup, then enter measurements'
              }
              onClose={onClose}
              closeDisabled={submitting}
            />
            <FormModalBody className={sizeChartFormBodyClass}>
              {formError ? (
                <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </p>
              ) : null}

              <div className="grid shrink-0 gap-4 lg:grid-cols-3">
                <div>
                  <div className="mb-1 flex items-center gap-1.5">
                    <label
                      htmlFor="size-chart-brand"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Brand <span className="text-red-500">*</span>
                    </label>
                    <FieldInfoIcon
                      ariaLabel="Brand help"
                      title="Select the Brand this size chart belongs to. Update at Shopify uses this Brand to pick the matching connected store."
                    >
                      Select the Brand this size chart belongs to. Update at Shopify uses this Brand to pick the matching
                      connected store.
                    </FieldInfoIcon>
                  </div>
                  <select
                    id="size-chart-brand"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className={`${articleInputClass} max-w-none normal-case`}
                    disabled={submitting || brandOptionsLoading}
                    required
                  >
                    <option value="">{brandOptionsLoading ? 'Loading Brands…' : 'Select Brand'}</option>
                    {brand && !brandOptions.some((option) => option.brand === brand) ? (
                      <option value={brand}>{brand}</option>
                    ) : null}
                    {brandOptions.map((option) => (
                      <option key={option.brand} value={option.brand}>
                        {option.storeName ? `${option.brand} — ${option.storeName}` : option.brand}
                      </option>
                    ))}
                  </select>
                  {brandOptionsError ? (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{brandOptionsError}</p>
                  ) : null}
                </div>

                <div>
                  <div className="mb-1 flex items-center gap-1.5">
                    <label
                      htmlFor="article-code"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Article Code <span className="text-red-500">*</span>
                    </label>
                    <FieldInfoIcon
                      ariaLabel="Article Code help"
                      title="Unique code for this article — each size chart is linked to one article."
                    >
                      Unique code for this article — each size chart is linked to one article.
                    </FieldInfoIcon>
                  </div>
                  <input
                    id="article-code"
                    type="text"
                    data-size-chart-entry="true"
                    value={articleCode}
                    onChange={(e) => setArticleCode(e.target.value)}
                    placeholder="e.g. 17586"
                    className={articleInputClass}
                    autoComplete="off"
                    disabled={submitting}
                    required
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center gap-1.5">
                    <span className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Garment Type <span className="text-red-500">*</span>
                    </span>
                    <FieldInfoIcon
                      ariaLabel="Garment Type help"
                      title="Every selected size and measurement cell must be filled before saving."
                    >
                      Every selected size and measurement cell must be filled before saving.
                    </FieldInfoIcon>
                  </div>
                  <button
                    type="button"
                    data-garment-type-trigger
                    disabled={submitting}
                    onClick={() => setGarmentModalOpen(true)}
                    className="box-border flex h-10 w-full items-center justify-between gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-left text-sm leading-5 text-gray-900 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-600 dark:text-gray-100 dark:hover:bg-gray-500"
                  >
                    <span
                      className={`min-w-0 truncate ${garmentTypes.length === 0 ? 'text-gray-500 dark:text-gray-400' : ''}`}
                    >
                      {garmentSummary(garmentTypes, selectedSizes, garmentTypeOptions)}
                    </span>
                    <Settings2 className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-300" aria-hidden />
                  </button>
                </div>
              </div>

              {garmentTabs.length === 0 ? (
                <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
                  Use Garment Type above to select garments, sizes, and measurements — tabs will appear here.
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className={sizeChartTabListClass} role="tablist" aria-label="Garment measurement tabs">
                    {measurementSections.map(({ type, sizes }) => (
                      <button
                        key={type}
                        type="button"
                        role="tab"
                        id={`size-chart-tab-${type}`}
                        aria-selected={activeGarmentTab === type}
                        aria-controls={`size-chart-panel-${type}`}
                        onClick={() => setActiveGarmentTab(type)}
                        className={sizeChartTabButtonClass(activeGarmentTab === type)}
                      >
                        {garmentTypeLabel(type, garmentTypeOptions)}
                        {sizes.length > 0 ? (
                          <span className="ml-1.5 text-xs font-normal opacity-80">({sizes.join(', ')})</span>
                        ) : null}
                      </button>
                    ))}
                  </div>

                  {activeSection ? (
                    <div
                      key={activeSection.type}
                      id={`size-chart-panel-${activeSection.type}`}
                      role="tabpanel"
                      aria-labelledby={`size-chart-tab-${activeSection.type}`}
                      className={sizeChartTabPanelClass}
                    >
                      {activeSection.sizes.length === 0 ? (
                        <div className="flex min-h-[12rem] items-center justify-center rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
                          Open Garment Type and select sizes for{' '}
                          <span className="mx-1 font-medium text-gray-700 dark:text-gray-200">
                            {garmentTypeLabel(activeSection.type, garmentTypeOptions)}
                          </span>
                          .
                        </div>
                      ) : activeSection.fields.length === 0 ? (
                        <div className="flex min-h-[12rem] items-center justify-center rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
                          No measurements selected — open Garment Type and tick at least one measurement row.
                        </div>
                      ) : (
                        <div className={sizeChartTableShellClass}>
                          <table className={sizeChartTableClass}>
                            <thead>
                              <tr className={sizeChartTheadRowClass}>
                                <th scope="col" className={sizeChartStickyThClass}>
                                  Measurement
                                </th>
                                {activeSection.sizes.map((size) => (
                                  <th key={size} scope="col" className={sizeChartThClass}>
                                    {size}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {activeSection.fields.map((field, rowIdx) => (
                                <tr key={field.key} className={sizeChartBodyRowClass(rowIdx)}>
                                  <th scope="row" className={sizeChartStickyMeasureClass(rowIdx)}>
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="min-w-0 truncate">{field.label}</span>
                                      {field.key === 'waist' && category === 'women' ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            applyWaistDefaults(activeSection.type, activeSection.sizes)
                                          }
                                          disabled={submitting}
                                          title="Fill default waist: S 28-30, M 30-32, L 32-34, XL 34-36"
                                          className="inline-flex shrink-0 items-center gap-0.5 rounded border border-gray-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-700 hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 dark:border-gray-500 dark:bg-gray-700 dark:text-primary-300 dark:hover:bg-primary-900/30"
                                        >
                                          <Wand2 className="h-3 w-3" aria-hidden />
                                          Defaults
                                        </button>
                                      ) : null}
                                    </div>
                                  </th>
                                  {activeSection.sizes.map((size) => {
                                    const cellKey = measurementCellKey(activeSection.type, size, field.key)
                                    const isInvalid = invalidMeasurementCells.has(cellKey)
                                    return (
                                    <td
                                      key={`${activeSection.type}-${size}-${field.key}`}
                                      className="border-t border-gray-100 px-2 py-1.5 dark:border-gray-600"
                                    >
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        data-size-chart-entry="true"
                                        data-garment-tab={activeSection.type}
                                        data-size-label={size}
                                        data-field-key={field.key}
                                        value={measurements[activeSection.type]?.[size]?.[field.key] ?? ''}
                                        onChange={(e) =>
                                          setCell(activeSection.type, size, field.key, e.target.value)
                                        }
                                        className={
                                          isInvalid ? `${inputClass} ${sizeChartInputErrorClass}` : inputClass
                                        }
                                        disabled={submitting}
                                        required
                                        aria-required="true"
                                        aria-invalid={isInvalid}
                                        aria-label={`${garmentTypeLabel(activeSection.type, garmentTypeOptions)} ${field.label} size ${size}`}
                                      />
                                    </td>
                                    )
                                  })}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </FormModalBody>
            <FormModalFooter className={sizeChartFormFooterActionsClass}>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className={sizeChartFormFooterSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void saveForm()}
                className={sizeChartFormFooterPrimaryButtonClass}
              >
                {submitting ? 'Saving…' : editing ? 'Update Size Chart' : 'Save Size Chart'}
              </button>
            </FormModalFooter>
          </form>
        </div>
      </div>

      <GarmentSelectionModal
        open={garmentModalOpen}
        garmentTypeOptions={garmentTypeOptions}
        sizeLabels={sizeLabels}
        autoSelectSizes={autoSelectSizes}
        measurementCatalog={measurementCatalog}
        initial={garmentSelectionState}
        disabled={submitting}
        onClose={() => setGarmentModalOpen(false)}
        onApply={applyGarmentSelection}
      />
    </>
  )
}
