'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import { fetchPosStockRowsByName } from '@/lib/posStockProductLookup'
import type { PosStockItem } from '@/lib/posStock'
import { sortSizeLabels } from '@/lib/sizeVariants'
import { SIZE_CHART_CATEGORY } from '@/lib/sizeCharts'

type PosStockNameVariantsModalProps = {
  name: string | null
  onClose: () => void
}

type ColorGroup = {
  color: string
  rows: PosStockItem[]
}

function colorLabel(value: string): string {
  const trimmed = value.trim()
  return trimmed || 'No color'
}

function sizeSortValue(size: string, order: string[]): number {
  const normalized = size.trim().toUpperCase()
  const index = order.findIndex((label) => label.toUpperCase() === normalized)
  if (index >= 0) return index
  const numeric = Number(normalized)
  if (normalized && Number.isFinite(numeric)) return 500 + numeric
  return 900
}

function compareSizeRows(a: PosStockItem, b: PosStockItem, order: string[]): number {
  const sizeDiff = sizeSortValue(a.size, order) - sizeSortValue(b.size, order)
  if (sizeDiff !== 0) return sizeDiff
  const sizeLabel = a.size.trim().localeCompare(b.size.trim(), undefined, { numeric: true, sensitivity: 'base' })
  if (sizeLabel !== 0) return sizeLabel
  return a.sku.trim().localeCompare(b.sku.trim(), undefined, { numeric: true, sensitivity: 'base' })
}

function groupRowsByColor(rows: PosStockItem[], order: string[]): ColorGroup[] {
  const groups = new Map<string, ColorGroup>()
  for (const row of rows) {
    const color = colorLabel(row.color)
    const key = color.toLowerCase()
    const existing = groups.get(key)
    if (existing) existing.rows.push(row)
    else groups.set(key, { color, rows: [row] })
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      rows: [...group.rows].sort((a, b) => compareSizeRows(a, b, order)),
    }))
    .sort((a, b) => a.color.localeCompare(b.color, undefined, { sensitivity: 'base', numeric: true }))
}

function categorySizeOrder(
  rows: PosStockItem[],
  sizesForCategory: (category: typeof SIZE_CHART_CATEGORY.women | typeof SIZE_CHART_CATEGORY.kids) => string[]
): string[] {
  const kids = rows.some((row) => row.category.trim().toLowerCase().includes('kid'))
  const category = kids ? SIZE_CHART_CATEGORY.kids : SIZE_CHART_CATEGORY.women
  return sortSizeLabels(sizesForCategory(category), sizesForCategory(category))
}

const ALL_TAB = 'all'

function SkuList({
  rows,
  showColor,
}: {
  rows: PosStockItem[]
  showColor: boolean
}) {
  const gridClass = showColor
    ? 'grid grid-cols-[minmax(4.5rem,0.8fr)_minmax(0,1.5fr)_minmax(4.5rem,0.8fr)_2.75rem] gap-2'
    : 'grid grid-cols-[minmax(0,1.4fr)_minmax(4.5rem,0.8fr)_3.5rem] gap-2'

  return (
    <section className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-600">
      <div
        className={`${gridClass} hidden border-b border-gray-100 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500 sm:grid dark:border-gray-700 dark:text-gray-400`}
      >
        {showColor ? <span>Color</span> : null}
        <span>SKU</span>
        <span>Barcode</span>
        <span className="text-right">Qty</span>
      </div>
      <div className="border-b border-gray-100 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500 sm:hidden dark:border-gray-700 dark:text-gray-400">
        {showColor ? 'Color, SKU, Barcode' : 'SKU, Barcode'}
      </div>
      <ul className="divide-y divide-gray-100 dark:divide-gray-700">
        {rows.map((row) => (
          <li
            key={row.id}
            className="px-3 py-2 text-sm transition-colors hover:bg-gray-50 dark:hover:bg-gray-700/50"
          >
            <div className="sm:hidden">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-medium text-gray-900 dark:text-gray-100">
                  {showColor ? colorLabel(row.color) : row.sku.trim() || '—'}
                </span>
                <span className="shrink-0 tabular-nums text-gray-600 dark:text-gray-400">
                  {Number.isFinite(row.quantity) ? row.quantity : '—'}
                </span>
              </div>
              {showColor ? (
                <p className="mt-0.5 break-all text-gray-700 dark:text-gray-300">{row.sku.trim() || '—'}</p>
              ) : null}
              <p className="mt-0.5 break-all text-gray-500 dark:text-gray-400">{row.barcode.trim() || '—'}</p>
            </div>
            <div className={`${gridClass} hidden items-center sm:grid`}>
              {showColor ? (
                <span className="min-w-0 truncate font-medium text-gray-900 dark:text-gray-100" title={colorLabel(row.color)}>
                  {colorLabel(row.color)}
                </span>
              ) : null}
              <span className="min-w-0 break-all text-gray-700 dark:text-gray-300" title={row.sku || undefined}>
                {row.sku.trim() || '—'}
              </span>
              <span className="min-w-0 break-all text-gray-700 dark:text-gray-300" title={row.barcode || undefined}>
                {row.barcode.trim() || '—'}
              </span>
              <span className="text-right tabular-nums text-gray-600 dark:text-gray-400">
                {Number.isFinite(row.quantity) ? row.quantity : '—'}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function PosStockNameVariantsModal({ name, onClose }: PosStockNameVariantsModalProps) {
  const { sizesForCategory } = useSizeVariants()
  const [rows, setRows] = useState<PosStockItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState(ALL_TAB)

  useEffect(() => {
    if (!name) return
    let cancelled = false
    setLoading(true)
    setError('')
    setRows([])
    setActiveTab(ALL_TAB)
    void fetchPosStockRowsByName(name)
      .then((items) => {
        if (!cancelled) setRows(items)
      })
      .catch((err) => {
        if (!cancelled) {
          setRows([])
          setError(err instanceof Error ? err.message : 'Could not load colors and SKUs.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [name])

  useEffect(() => {
    if (!name) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [name, onClose])

  const sizeOrder = useMemo(() => categorySizeOrder(rows, sizesForCategory), [rows, sizesForCategory])
  const groups = useMemo(() => groupRowsByColor(rows, sizeOrder), [rows, sizeOrder])
  const allRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const colorDiff = colorLabel(a.color).localeCompare(colorLabel(b.color), undefined, {
          sensitivity: 'base',
          numeric: true,
        })
        if (colorDiff !== 0) return colorDiff
        return compareSizeRows(a, b, sizeOrder)
      }),
    [rows, sizeOrder]
  )
  const activeGroup = groups.find((group) => group.color.toLowerCase() === activeTab)
  const visibleRows = activeTab === ALL_TAB ? allRows : activeGroup?.rows ?? []
  const skuCount = rows.length

  if (!name) return null

  return (
    <div
      className={`${formModalOverlayClass} z-[80]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-stock-name-variants-title"
      onClick={onClose}
    >
      <div className={`${formModalPanelClass} max-w-2xl`} onClick={(event) => event.stopPropagation()}>
        <FormModalHeader
          title={name}
          titleId="pos-stock-name-variants-title"
          subtitle={
            loading
              ? 'Loading colors and SKUs…'
              : error
                ? 'Could not load this name'
                : `${groups.length} color${groups.length === 1 ? '' : 's'} · ${skuCount} SKU${skuCount === 1 ? '' : 's'}`
          }
          onClose={onClose}
        />
        <FormModalBody>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-500 dark:text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading colors and SKUs…
            </div>
          ) : error ? (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          ) : groups.length === 0 ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              No POS Stock rows found for this name.
            </p>
          ) : (
            <div className="space-y-3">
              <div
                className="flex gap-1 overflow-x-auto pb-1"
                role="tablist"
                aria-label="Colors"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === ALL_TAB}
                  onClick={() => setActiveTab(ALL_TAB)}
                  className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    activeTab === ALL_TAB
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600'
                  }`}
                >
                  All
                </button>
                {groups.map((group) => {
                  const tabId = group.color.toLowerCase()
                  const selected = activeTab === tabId
                  return (
                    <button
                      key={group.color}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tabId)}
                      className={`shrink-0 rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                        selected
                          ? 'bg-primary-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600'
                      }`}
                    >
                      {group.color}
                    </button>
                  )
                })}
              </div>
              <SkuList rows={visibleRows} showColor={activeTab === ALL_TAB} />
            </div>
          )}
        </FormModalBody>
        <FormModalFooter className="justify-end">
          <button type="button" onClick={onClose} className={formModalSecondaryButtonClass}>
            Close
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
