'use client'

import { useEffect, useMemo, useState } from 'react'
import { Store, Wand2, X } from 'lucide-react'
import { useMeasurementFields } from '@/context/MeasurementFieldsContext'
import { formatDisplayDate } from '@/lib/dateFormat'
import {
  formatGarmentTypesLabel,
  garmentTypeLabel,
  measurementFieldsForGarment,
  normalizeSizeChartStatus,
  SIZE_CHART_STATUS,
  sortSizeLabels,
  type GarmentType,
  type SizeChart,
  type SizeChartStatus,
} from '@/lib/sizeCharts'
import type { GarmentTypeRow } from '@/lib/sizeVariants'
import type { MeasurementFieldsCatalog } from '@/lib/measurementFields'
import {
  sizeChartBodyRowClass,
  sizeChartFormOverlayClass,
  sizeChartFormPanelClass,
  sizeChartTabButtonClass,
  sizeChartTabListClass,
  sizeChartTabPanelClass,
  sizeChartTableClass,
  sizeChartTableShellClass,
  sizeChartStickyMeasureClass,
  sizeChartStickyThClass,
  sizeChartThClass,
  sizeChartTheadRowClass,
} from '@/components/size-chart/sizeChartStyles'

type SizeChartDetailModalProps = {
  open: boolean
  chart: SizeChart | null
  sizeLabels: string[]
  garmentTypeOptions: GarmentTypeRow[]
  onClose: () => void
  /** Extra overlay classes (e.g. `!z-[60]` when stacked above another modal). */
  overlayClassName?: string
  /** When set, WAIST Defaults is shown and persists defaults for the active garment. */
  onApplyWaistDefaults?: (chart: SizeChart, garmentType: GarmentType) => Promise<void> | void
  applyingWaistDefaults?: boolean
  /** Opens the existing Update at Shopify product picker for this chart. */
  onUpdateAtShopify?: (chart: SizeChart) => void
}

type DetailSection = {
  type: GarmentType
  sizes: string[]
  fields: { key: string; label: string }[]
}

function buildDetailSections(
  chart: SizeChart,
  garmentTypeOptions: GarmentTypeRow[],
  sizeLabels: string[],
  catalog: MeasurementFieldsCatalog
): DetailSection[] {
  return chart.garment_types.map((gt) => {
    const sizes = sortSizeLabels(chart.selected_sizes[gt] ?? [], sizeLabels)
    const garmentData = chart.measurements[gt] ?? {}
    const catalogFields = measurementFieldsForGarment(gt, garmentTypeOptions, catalog)
    const keysWithData = new Set<string>()
    for (const size of sizes) {
      for (const [key, value] of Object.entries(garmentData[size] ?? {})) {
        if (String(value).trim()) keysWithData.add(key)
      }
    }
    // Women charts can show an empty WAIST row so the Defaults button is reachable.
    const includeEmptyWaist = chart.category === 'women'
    const fields = catalogFields
      .filter((f) => keysWithData.has(f.key) || (includeEmptyWaist && f.key === 'waist'))
      .map((f) => ({ key: f.key, label: f.label }))
    return { type: gt, sizes, fields }
  })
}

function statusBadgeClass(status: SizeChartStatus): string {
  if (status === SIZE_CHART_STATUS.updated) {
    return 'bg-white/20 text-white'
  }
  return 'bg-amber-400/30 text-amber-100'
}

export default function SizeChartDetailModal({
  open,
  chart,
  sizeLabels,
  garmentTypeOptions,
  onClose,
  overlayClassName = '',
  onApplyWaistDefaults,
  applyingWaistDefaults = false,
  onUpdateAtShopify,
}: SizeChartDetailModalProps) {
  const { catalog } = useMeasurementFields()
  const [activeGarmentTab, setActiveGarmentTab] = useState<GarmentType | null>(null)

  const sections = useMemo(
    () => (chart ? buildDetailSections(chart, garmentTypeOptions, sizeLabels, catalog) : []),
    [chart, garmentTypeOptions, sizeLabels, catalog]
  )

  useEffect(() => {
    if (!open || !chart) return
    setActiveGarmentTab(chart.garment_types[0] ?? null)
  }, [open, chart])

  const activeSection = useMemo(
    () => sections.find((s) => s.type === activeGarmentTab) ?? null,
    [sections, activeGarmentTab]
  )

  if (!open || !chart) return null

  const status = normalizeSizeChartStatus(chart.status)

  return (
    <div
      className={`${sizeChartFormOverlayClass} ${overlayClassName}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-chart-detail-title"
      onClick={onClose}
    >
      <div
        className={`${sizeChartFormPanelClass} max-w-6xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 bg-gradient-to-r from-primary-700 to-primary-600 px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-6">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-primary-100">Article Code</p>
            <h2 id="size-chart-detail-title" className="truncate text-2xl font-bold tracking-tight text-white">
              {chart.article_code}
            </h2>
            <p className="mt-1 text-sm text-white/80">
              {chart.brand ? `${chart.brand} · ` : ''}
              {formatGarmentTypesLabel(chart.garment_types, garmentTypeOptions)}
              <span> · Updated {formatDisplayDate(chart.updated_at)}</span>
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-start justify-end gap-2">
            {onUpdateAtShopify ? (
              <button
                type="button"
                onClick={() => onUpdateAtShopify(chart)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white/50"
                title="Upload this size chart PNG to selected Shopify products"
              >
                <Store className="h-3.5 w-3.5" aria-hidden />
                Update at Shopify
              </button>
            ) : null}
            <div className="flex min-w-[88px] flex-col items-center">
              <span
                className={`rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm ${statusBadgeClass(status)}`}
              >
                {status}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-2.5 text-white/90 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus:ring-2 focus:ring-white/50"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-white px-4 py-4 dark:bg-gray-800 sm:px-6 sm:py-5">
          {sections.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">No measurement data saved.</p>
          ) : (
            <div className="flex min-h-0 flex-col gap-4">
              <div className={sizeChartTabListClass} role="tablist" aria-label="Garment measurement tabs">
                {sections.map(({ type, sizes }) => (
                  <button
                    key={type}
                    type="button"
                    role="tab"
                    aria-selected={activeGarmentTab === type}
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
                <div className={sizeChartTabPanelClass}>
                  {activeSection.sizes.length === 0 ? (
                    <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                      No sizes selected for {garmentTypeLabel(activeSection.type, garmentTypeOptions)}.
                    </p>
                  ) : activeSection.fields.length === 0 ? (
                    <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                      No measurements saved for {garmentTypeLabel(activeSection.type, garmentTypeOptions)}.
                    </p>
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
                                  {field.key === 'waist' && onApplyWaistDefaults ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void onApplyWaistDefaults(chart, activeSection.type)
                                      }
                                      disabled={applyingWaistDefaults}
                                      title="Fill default waist: S 28-30, M 30-32, L 32-34, XL 34-36"
                                      className="inline-flex shrink-0 items-center gap-0.5 rounded border border-gray-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-700 hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 dark:border-gray-500 dark:bg-gray-700 dark:text-primary-300 dark:hover:bg-primary-900/30"
                                    >
                                      <Wand2 className="h-3 w-3" aria-hidden />
                                      {applyingWaistDefaults ? 'Saving…' : 'Defaults'}
                                    </button>
                                  ) : null}
                                </div>
                              </th>
                              {activeSection.sizes.map((size) => {
                                const value =
                                  chart.measurements[activeSection.type]?.[size]?.[field.key] ?? ''
                                return (
                                  <td
                                    key={`${activeSection.type}-${size}-${field.key}`}
                                    className="border-t border-gray-100 px-2 py-2 text-center text-sm text-gray-900 dark:border-gray-600 dark:text-gray-100"
                                  >
                                    {String(value).trim() || '—'}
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
        </div>
      </div>
    </div>
  )
}
