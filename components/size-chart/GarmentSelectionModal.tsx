'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  garmentTypeLabel,
  measurementFieldsForGarment,
  sortSizeLabels,
  type GarmentSizeSelection,
  type GarmentType,
} from '@/lib/sizeCharts'
import { measurementProfileForSlug, type GarmentTypeRow } from '@/lib/sizeVariants'
import { autoSelectFieldKeysForProfile, type MeasurementFieldsCatalog } from '@/lib/measurementFields'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import { sizeChartCheckboxClass } from '@/components/size-chart/sizeChartStyles'

export type GarmentMeasurementSelection = Partial<Record<GarmentType, string[]>>

export type GarmentSelectionState = {
  garmentTypes: GarmentType[]
  selectedSizes: GarmentSizeSelection
  selectedMeasurementFields: GarmentMeasurementSelection
}

type GarmentSelectionModalProps = {
  open: boolean
  garmentTypeOptions: GarmentTypeRow[]
  sizeLabels: string[]
  autoSelectSizes: string[]
  measurementCatalog: MeasurementFieldsCatalog
  initial: GarmentSelectionState
  disabled?: boolean
  onClose: () => void
  onApply: (next: GarmentSelectionState) => void
}

function defaultMeasurementKeysForGarment(
  type: GarmentType,
  garmentTypeOptions: GarmentTypeRow[],
  catalog: MeasurementFieldsCatalog
): string[] {
  const profile = measurementProfileForSlug(type, garmentTypeOptions)
  return autoSelectFieldKeysForProfile(profile, catalog)
}

function sizesFromOtherGarments(
  selectedSizes: GarmentSizeSelection,
  garmentTypes: GarmentType[],
  excludeType: GarmentType,
  sizeLabels: string[]
): string[] {
  const merged = new Set<string>()
  for (const gt of garmentTypes) {
    if (gt === excludeType) continue
    for (const size of selectedSizes[gt] ?? []) merged.add(size)
  }
  return sortSizeLabels([...merged], sizeLabels)
}

export function buildDefaultMeasurementSelection(
  garmentTypes: GarmentType[],
  garmentTypeOptions: GarmentTypeRow[],
  catalog: MeasurementFieldsCatalog
): GarmentMeasurementSelection {
  const out: GarmentMeasurementSelection = {}
  for (const gt of garmentTypes) {
    const profile = measurementProfileForSlug(gt, garmentTypeOptions)
    out[gt] = autoSelectFieldKeysForProfile(profile, catalog)
  }
  return out
}

export default function GarmentSelectionModal({
  open,
  garmentTypeOptions,
  sizeLabels,
  autoSelectSizes,
  measurementCatalog,
  initial,
  disabled = false,
  onClose,
  onApply,
}: GarmentSelectionModalProps) {
  const [draft, setDraft] = useState<GarmentSelectionState>(initial)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setDraft(initial)
    setError(null)
  }, [open, initial])

  const garmentSlugs = garmentTypeOptions.map((r) => r.slug)

  const toggleGarment = useCallback(
    (type: GarmentType, checked: boolean) => {
      setDraft((prev) => {
        if (!checked) {
          const garmentTypes = garmentSlugs.filter((t) => prev.garmentTypes.filter((x) => x !== type).includes(t))
          const selectedSizes = { ...prev.selectedSizes }
          const selectedMeasurementFields = { ...prev.selectedMeasurementFields }
          delete selectedSizes[type]
          delete selectedMeasurementFields[type]
          return { garmentTypes, selectedSizes, selectedMeasurementFields }
        }

        const garmentTypes = garmentSlugs.filter((t) => [...prev.garmentTypes, type].includes(t))
        const selectedSizes = { ...prev.selectedSizes }
        const selectedMeasurementFields = { ...prev.selectedMeasurementFields }

        if ((selectedSizes[type] ?? []).length === 0) {
          const copied = sizesFromOtherGarments(selectedSizes, prev.garmentTypes, type, sizeLabels)
          selectedSizes[type] =
            copied.length > 0 ? copied : sortSizeLabels([...autoSelectSizes], sizeLabels)
        }

        if ((selectedMeasurementFields[type] ?? []).length === 0) {
          selectedMeasurementFields[type] = defaultMeasurementKeysForGarment(
            type,
            garmentTypeOptions,
            measurementCatalog
          )
        }

        return { garmentTypes, selectedSizes, selectedMeasurementFields }
      })
    },
    [garmentSlugs, garmentTypeOptions, measurementCatalog, sizeLabels, autoSelectSizes]
  )

  const toggleSize = useCallback((type: GarmentType, size: string, checked: boolean) => {
    setDraft((prev) => {
      const current = prev.selectedSizes[type] ?? []
      const nextList = checked
        ? sortSizeLabels([...current, size], sizeLabels)
        : current.filter((s) => s !== size)
      return {
        ...prev,
        selectedSizes: { ...prev.selectedSizes, [type]: nextList },
      }
    })
  }, [sizeLabels])

  const toggleMeasurement = useCallback((type: GarmentType, fieldKey: string, checked: boolean) => {
    setDraft((prev) => {
      const current = prev.selectedMeasurementFields[type] ?? []
      const catalogKeys = measurementFieldsForGarment(type, garmentTypeOptions, measurementCatalog).map(
        (f) => f.key
      )
      const next = checked
        ? catalogKeys.filter((k) => current.includes(k) || k === fieldKey)
        : current.filter((k) => k !== fieldKey)
      return {
        ...prev,
        selectedMeasurementFields: { ...prev.selectedMeasurementFields, [type]: next },
      }
    })
  }, [garmentTypeOptions, measurementCatalog])

  const handleApply = () => {
    if (draft.garmentTypes.length === 0) {
      setError('Select at least one garment type.')
      return
    }
    for (const gt of draft.garmentTypes) {
      if ((draft.selectedSizes[gt] ?? []).length === 0) {
        setError(`Select at least one size for ${garmentTypeLabel(gt, garmentTypeOptions)}.`)
        return
      }
      if ((draft.selectedMeasurementFields[gt] ?? []).length === 0) {
        setError(`Select at least one measurement for ${garmentTypeLabel(gt, garmentTypeOptions)}.`)
        return
      }
    }
    setError(null)
    onApply(draft)
    onClose()
  }

  if (!open) return null

  return (
    <div
      className={`${formModalOverlayClass} z-[60]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="garment-selection-title"
      onClick={onClose}
    >
      <div
        className={`${formModalPanelClass} max-w-2xl sm:my-4`}
        onClick={(e) => e.stopPropagation()}
      >
        <FormModalHeader
          titleId="garment-selection-title"
          title="Garment Type, Sizes & Measurements"
          subtitle="Garments, sizes, and measurement rows for this size chart"
          onClose={onClose}
          closeDisabled={disabled}
        />
        <FormModalBody className="space-y-4">
          {error ? (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          ) : null}

          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Selection tip</p>
            <FieldInfoIcon
              ariaLabel="Garment selection help"
              title="Checking a garment pre-selects Auto sizes and measurements from Settings. Uncheck any row you want to skip."
            >
              Checking a garment pre-selects Auto sizes and measurements from Settings. Uncheck any row you want to
              skip.
            </FieldInfoIcon>
          </div>

          <div className="space-y-4">
            {garmentTypeOptions.map((option) => {
              const type = option.slug
              const checked = draft.garmentTypes.includes(type)
              const sizesForType = draft.selectedSizes[type] ?? []
              const fields = measurementFieldsForGarment(type, garmentTypeOptions, measurementCatalog)
              const selectedFieldKeys = draft.selectedMeasurementFields[type] ?? []

              return (
                <div
                  key={option.id}
                  className="rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4"
                >
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                    <input
                      type="checkbox"
                      className={sizeChartCheckboxClass}
                      checked={checked}
                      disabled={disabled}
                      onChange={(e) => toggleGarment(type, e.target.checked)}
                    />
                    {option.label}
                  </label>

                  {checked ? (
                    <div className="mt-3 space-y-3 border-t border-gray-200 pt-3 dark:border-gray-600">
                      <div>
                        <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Sizes
                        </p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                          {sizeLabels.map((size) => (
                            <label
                              key={`${type}-${size}`}
                              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-gray-700 dark:text-gray-300"
                            >
                              <input
                                type="checkbox"
                                className={sizeChartCheckboxClass}
                                checked={sizesForType.includes(size)}
                                disabled={disabled}
                                onChange={(e) => toggleSize(type, size, e.target.checked)}
                              />
                              {size}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Measurements
                        </p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                          {fields.map((field) => (
                            <label
                              key={`${type}-${field.key}`}
                              className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-gray-700 dark:text-gray-300"
                            >
                              <input
                                type="checkbox"
                                className={sizeChartCheckboxClass}
                                checked={selectedFieldKeys.includes(field.key)}
                                disabled={disabled}
                                onChange={(e) => toggleMeasurement(type, field.key, e.target.checked)}
                              />
                              {field.label}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </FormModalBody>
        <FormModalFooter>
          <button type="button" onClick={onClose} disabled={disabled} className={formModalSecondaryButtonClass}>
            Cancel
          </button>
          <button type="button" onClick={handleApply} disabled={disabled} className={formModalPrimaryButtonClass}>
            Apply
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
