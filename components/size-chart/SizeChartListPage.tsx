'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { ChevronLeft, ChevronRight, CheckCircle, Copy, ImageDown, Loader2, MoreVertical, Pencil, Plus, Store, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useMeasurementFields } from '@/context/MeasurementFieldsContext'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import SizeChartEntryForm, { type SizeChartFormValues } from '@/components/SizeChartEntryForm'
import SizeChartDetailModal from '@/components/size-chart/SizeChartDetailModal'
import UpdateSizeChartOnShopifyModal from '@/components/size-chart/UpdateSizeChartOnShopifyModal'
import { ShipmentsSearchField } from '@/components/ShipmentsSearchField'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
  formModalDangerButtonClass,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import {
  DEFAULT_SIZE_CHART_PAGE_SIZE,
  SIZE_CHART_STICKY_ACTION_WIDTH_PX,
  SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
  SIZE_CHART_TABLE_PAGE_SIZE_OPTIONS,
  sizeChartListPaginationBarClass,
  sizeChartListTableScrollClass,
  sizeChartListTableWrapperClass,
  sizeChartToolbarAddButtonClass,
  sizeChartToolbarSearchClass,
  sizeChartToolbarStatusClass,
} from '@/components/size-chart/sizeChartStyles'
import { formatDisplayDate } from '@/lib/dateFormat'
import {
  SIZE_CHART_LIST_BRAND_PARAM,
  SIZE_CHART_LIST_STATUS_PARAM,
  parseSizeChartListStatusParam,
  type SizeChartListStatusFilter,
} from '@/lib/sizeChartListNav'
import { normalizeBrandKey } from '@/lib/shopifyBrandMatch'
import { downloadSizeChartPng, type SizeChartExportLayout } from '@/lib/sizeChartExport'
import {
  SIZE_CHART_STATUS,
  createSizeChart,
  deleteSizeChart,
  fetchSizeCharts,
  formatGarmentTypesLabel,
  allSizesInChart,
  updateSizeChart,
  updateSizeChartStatus,
  type GarmentType,
  type SizeChart,
  type SizeChartCategory,
  type SizeChartStatus,
} from '@/lib/sizeCharts'
import { applyWaistDefaultsToMeasurements } from '@/lib/sizeChartWaistDefaults'

function sizeChartStatusBadgeClass(status: SizeChartStatus): string {
  const base = 'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold'
  if (status === SIZE_CHART_STATUS.updated) {
    return `${base} bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300`
  }
  return `${base} bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300`
}

const sizeChartMobileCardClass =
  'rounded-xl border border-gray-200 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800'

const sizeChartMobileFieldLabelClass =
  'text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400'

export type SizeChartListPageProps = {
  pageKey: string
  category: SizeChartCategory
  title: string
  exportTitle: string
  exportLayout: SizeChartExportLayout
}

export default function SizeChartListPage({
  pageKey,
  category,
  title,
  exportTitle,
  exportLayout,
}: SizeChartListPageProps) {
  const { canEdit, canDelete } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { catalog: measurementCatalog } = useMeasurementFields()
  const { sizesForCategory, autoSelectSizesForCategory, garmentTypeRows } = useSizeVariants()
  const sizeLabels = sizesForCategory(category)
  const autoSelectSizes = autoSelectSizesForCategory(category)
  const allowEdit = canEdit(pageKey)
  const allowDelete = canDelete(pageKey)

  const [charts, setCharts] = useState<SizeChart[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<SizeChart | null>(null)
  const [duplicateFrom, setDuplicateFrom] = useState<SizeChart | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<SizeChart | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [detailChart, setDetailChart] = useState<SizeChart | null>(null)
  const [applyingWaistDefaults, setApplyingWaistDefaults] = useState(false)
  const [statusTarget, setStatusTarget] = useState<SizeChart | null>(null)
  const [statusUpdating, setStatusUpdating] = useState(false)
  const [shopifyUpdateTarget, setShopifyUpdateTarget] = useState<SizeChart | null>(null)
  const [exportingChartId, setExportingChartId] = useState<string | null>(null)

  const [actionRowId, setActionRowId] = useState<string | null>(null)
  const [actionDropdownPos, setActionDropdownPos] = useState<{ top: number; left: number } | null>(null)

  const [currentPage, setCurrentPage] = useState(1)
  const [listPageSize, setListPageSize] = useState(DEFAULT_SIZE_CHART_PAGE_SIZE)
  const [searchNeedle, setSearchNeedle] = useState('')

  const statusFilter = useMemo(
    () => parseSizeChartListStatusParam(searchParams.get(SIZE_CHART_LIST_STATUS_PARAM)),
    [searchParams]
  )
  const brandFilter = useMemo(
    () => String(searchParams.get(SIZE_CHART_LIST_BRAND_PARAM) ?? '').trim(),
    [searchParams]
  )

  const replaceListParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString())
      mutate(params)
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
      setCurrentPage(1)
    },
    [pathname, router, searchParams]
  )

  const setStatusFilter = useCallback(
    (next: SizeChartListStatusFilter) => {
      replaceListParams((params) => {
        if (next === 'all') params.delete(SIZE_CHART_LIST_STATUS_PARAM)
        else params.set(SIZE_CHART_LIST_STATUS_PARAM, next)
      })
    },
    [replaceListParams]
  )

  const setBrandFilter = useCallback(
    (next: string) => {
      replaceListParams((params) => {
        const value = next.trim()
        if (!value) params.delete(SIZE_CHART_LIST_BRAND_PARAM)
        else params.set(SIZE_CHART_LIST_BRAND_PARAM, value)
      })
    },
    [replaceListParams]
  )

  const reload = useCallback(() => setRefreshKey((k) => k + 1), [])

  const handleSearchNeedleChange = useCallback((needle: string) => {
    setSearchNeedle(needle)
    setCurrentPage(1)
  }, [])

  const closeActionDropdown = useCallback(() => {
    setActionRowId(null)
    setActionDropdownPos(null)
  }, [])

  const openActionMenu = useCallback(
    (chart: SizeChart, e: React.MouseEvent<HTMLButtonElement>) => {
      if (actionRowId === chart.id) {
        closeActionDropdown()
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      let menuItems = 1
      if (allowEdit) menuItems += 3
      if (allowEdit && chart.status === SIZE_CHART_STATUS.pending) menuItems += 1
      if (allowDelete) menuItems += 1
      const dropdownH = menuItems * 40 + 12
      const above = spaceBelow < dropdownH + 16
      setActionDropdownPos({
        left: Math.min(rect.right - 120, window.innerWidth - 130),
        top: above ? rect.top - dropdownH - 4 : rect.bottom + 4,
      })
      setActionRowId(chart.id)
    },
    [actionRowId, allowEdit, allowDelete, closeActionDropdown]
  )

  useEffect(() => {
    const ac = new AbortController()
    setLoading(true)
    setLoadError(null)
    fetchSizeCharts(category, ac.signal)
      .then((rows) => {
        if (!ac.signal.aborted) setCharts(rows)
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (!ac.signal.aborted) {
          setLoadError(e instanceof Error ? e.message : 'Failed to load size charts.')
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false)
      })
    return () => ac.abort()
  }, [refreshKey, category])

  const showActionColumn = true
  const tableColSpan = 7

  const brandOptions = useMemo(() => {
    const brands = [...new Set(charts.map((chart) => String(chart.brand ?? '').trim()).filter(Boolean))]
    brands.sort((a, b) => a.localeCompare(b))
    if (brandFilter && !brands.some((brand) => normalizeBrandKey(brand) === normalizeBrandKey(brandFilter))) {
      brands.unshift(brandFilter)
    }
    return brands
  }, [charts, brandFilter])

  const filteredCharts = useMemo(() => {
    let rows = charts
    if (statusFilter !== 'all') {
      rows = rows.filter((c) => c.status === statusFilter)
    }
    if (brandFilter) {
      const wanted = normalizeBrandKey(brandFilter)
      rows = rows.filter((c) => normalizeBrandKey(c.brand) === wanted)
    }
    const q = searchNeedle.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(
      (c) => c.article_code.toLowerCase().includes(q) || String(c.brand ?? '').toLowerCase().includes(q)
    )
  }, [charts, searchNeedle, statusFilter, brandFilter])

  const totalItems = filteredCharts.length
  const totalPages = Math.max(1, Math.ceil(totalItems / listPageSize) || 1)
  const page = Math.min(Math.max(1, currentPage), totalPages)

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  const setPage = useCallback(
    (p: number) => setCurrentPage(Math.max(1, Math.min(p, totalPages))),
    [totalPages]
  )

  const tableRows = useMemo(() => {
    const start = (page - 1) * listPageSize
    return filteredCharts.slice(start, start + listPageSize)
  }, [filteredCharts, page, listPageSize])

  const openAdd = () => {
    setEditing(null)
    setDuplicateFrom(null)
    setFormOpen(true)
  }

  const openEdit = (chart: SizeChart) => {
    setDuplicateFrom(null)
    setEditing(chart)
    setFormOpen(true)
  }

  const openDuplicate = (chart: SizeChart) => {
    setEditing(null)
    setDuplicateFrom({
      ...chart,
      article_code: `${chart.article_code}-COPY`,
      garment_types: [...chart.garment_types],
      selected_sizes: structuredClone(chart.selected_sizes),
      measurements: structuredClone(chart.measurements),
    })
    setFormOpen(true)
  }

  const handleSubmit = async (values: SizeChartFormValues) => {
    setSubmitting(true)
    try {
      const payload = {
        article_code: values.article_code,
        brand: values.brand,
        category,
        garment_types: values.garment_types,
        selected_sizes: values.selected_sizes,
        measurements: values.measurements,
      }
      if (editing) {
        await updateSizeChart(editing.id, payload)
      } else {
        await createSizeChart(payload)
      }
      setFormOpen(false)
      setEditing(null)
      setDuplicateFrom(null)
      reload()
    } finally {
      setSubmitting(false)
    }
  }

  const handleApplyWaistDefaults = async (chart: SizeChart, garmentType: GarmentType) => {
    if (!allowEdit || applyingWaistDefaults) return
    setApplyingWaistDefaults(true)
    try {
      const sizes = chart.selected_sizes[garmentType] ?? []
      const measurements = applyWaistDefaultsToMeasurements(chart.measurements, garmentType, sizes)
      const updated = await updateSizeChart(chart.id, {
        article_code: chart.article_code,
        brand: chart.brand,
        category,
        garment_types: chart.garment_types,
        selected_sizes: chart.selected_sizes,
        measurements,
      })
      setDetailChart(updated)
      reload()
    } finally {
      setApplyingWaistDefaults(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteSizeChart(deleteTarget.id, category)
      setDeleteTarget(null)
      reload()
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to delete size chart.')
    } finally {
      setDeleting(false)
    }
  }

  const confirmStatusUpdate = async () => {
    if (!statusTarget) return
    setStatusUpdating(true)
    try {
      await updateSizeChartStatus(statusTarget.id, category, SIZE_CHART_STATUS.updated)
      setStatusTarget(null)
      reload()
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to update status.')
    } finally {
      setStatusUpdating(false)
    }
  }

  const handleExportSizeChart = async (chart: SizeChart) => {
    closeActionDropdown()
    setExportingChartId(chart.id)
    setLoadError(null)
    try {
      await downloadSizeChartPng({
        chart,
        garmentTypeOptions: garmentTypeRows,
        catalog: measurementCatalog,
        sizeLabels,
        title: exportTitle,
        layout: exportLayout,
      })
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to export size chart image.')
    } finally {
      setExportingChartId(null)
    }
  }

  const listPaginationBar =
    totalItems > 0 ? (
      <div className={sizeChartListPaginationBarClass}>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <span className="whitespace-nowrap">Records per page</span>
            <select
              value={listPageSize}
              onChange={(e) => {
                setListPageSize(Number(e.target.value))
                setCurrentPage(1)
              }}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200"
              aria-label="Records per page"
            >
              {SIZE_CHART_TABLE_PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1 sm:justify-end">
          <span className="mr-2 text-sm tabular-nums text-gray-600 dark:text-gray-400">
            {(page - 1) * listPageSize + 1}–{Math.min(page * listPageSize, totalItems)} of {totalItems}
          </span>
          <button
            type="button"
            onClick={() => setPage(page - 1)}
            disabled={page <= 1}
            className="rounded-md border border-gray-300 p-2 text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-400 dark:hover:bg-gray-700"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === totalPages || (p >= page - 2 && p <= page + 2))
            .reduce<number[]>((acc, p, i, arr) => {
              if (i > 0 && p - arr[i - 1] > 1) acc.push(-1)
              acc.push(p)
              return acc
            }, [])
            .map((p, idx) =>
              p === -1 ? (
                <span key={`ellip-${idx}`} className="px-2 text-gray-400">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`min-w-[2.25rem] rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${
                    p === page
                      ? 'bg-primary-600 text-white'
                      : 'border border-gray-300 text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700'
                  }`}
                >
                  {p}
                </button>
              )
            )}
          <button
            type="button"
            onClick={() => setPage(page + 1)}
            disabled={page >= totalPages}
            className="rounded-md border border-gray-300 p-2 text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-400 dark:hover:bg-gray-700"
            aria-label="Next page"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    ) : null

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-4 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-3 lg:min-w-0 lg:shrink-0">
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 lg:text-3xl">{title}</h1>
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {loading ? (
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              </span>
            ) : null}
            {allowEdit ? (
              <button
                type="button"
                onClick={openAdd}
                className={sizeChartToolbarAddButtonClass}
                aria-label="Add size chart"
                title="Add"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
          <ShipmentsSearchField
            onNeedleChange={handleSearchNeedleChange}
            placeholder="Search article code or Brand…"
            aria-label="Search by article code or Brand"
            className={`${sizeChartToolbarSearchClass} min-w-0 flex-1 !w-auto !max-w-none lg:!max-w-[280px] lg:flex-none`}
          />
          <select
            className={`${sizeChartToolbarStatusClass} w-auto shrink-0 sm:min-w-[140px]`}
            value={
              brandOptions.find((brand) => normalizeBrandKey(brand) === normalizeBrandKey(brandFilter)) ??
              brandFilter
            }
            onChange={(e) => setBrandFilter(e.target.value)}
            aria-label="Filter by Brand"
          >
            <option value="">All brands</option>
            {brandOptions.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>
          <select
            className={`${sizeChartToolbarStatusClass} w-auto shrink-0 sm:min-w-[160px]`}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SizeChartListStatusFilter)}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            <option value={SIZE_CHART_STATUS.updated}>{SIZE_CHART_STATUS.updated}</option>
            <option value={SIZE_CHART_STATUS.pending}>Not Updated</option>
          </select>
          <div className="hidden items-center gap-2 lg:flex">
            {loading ? (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary-50 px-2.5 text-sm font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Loading…
              </span>
            ) : null}
            {allowEdit ? (
              <button
                type="button"
                onClick={openAdd}
                className={sizeChartToolbarAddButtonClass}
                aria-label="Add size chart"
                title="Add"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                <span>Add</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {loadError}
          <button
            type="button"
            onClick={reload}
            className="ml-3 font-medium text-red-800 underline hover:no-underline dark:text-red-200"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div
        className={`space-y-3 lg:hidden ${loading && charts.length > 0 ? 'pointer-events-none opacity-70' : ''}`}
        aria-busy={loading}
      >
        {loading && charts.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
            Loading size charts…
          </div>
        ) : totalItems === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            {searchNeedle.trim() || brandFilter || statusFilter !== 'all'
              ? 'No size charts match your filters.'
              : 'No size charts yet.'}
            {allowEdit && !searchNeedle.trim() && !brandFilter && statusFilter === 'all' ? (
              <button
                type="button"
                onClick={openAdd}
                className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Add your first size chart
              </button>
            ) : null}
          </div>
        ) : (
          tableRows.map((chart) => (
            <article key={chart.id} className={sizeChartMobileCardClass}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className={sizeChartMobileFieldLabelClass}>Article Code</p>
                  <button
                    type="button"
                    onClick={() => setDetailChart(chart)}
                    className="mt-0.5 block max-w-full truncate rounded text-left text-sm font-semibold text-primary-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-400"
                  >
                    {chart.article_code}
                  </button>
                  <p className={`${sizeChartMobileFieldLabelClass} mt-2`}>Brand</p>
                  <p className="mt-0.5 truncate text-sm text-gray-700 dark:text-gray-300">{chart.brand || '—'}</p>
                </div>
                {showActionColumn ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <span className={sizeChartStatusBadgeClass(chart.status)}>{chart.status}</span>
                    <button
                      type="button"
                      onClick={(e) => openActionMenu(chart, e)}
                      className="rounded p-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-700"
                      aria-label={`Actions for ${chart.article_code}`}
                    >
                      <MoreVertical className="h-5 w-5 text-gray-600 dark:text-gray-400" />
                    </button>
                  </div>
                ) : (
                  <span className={sizeChartStatusBadgeClass(chart.status)}>{chart.status}</span>
                )}
              </div>
              <div className="mb-3 min-w-0">
                <p className={sizeChartMobileFieldLabelClass}>Garments</p>
                <p
                  className="mt-0.5 line-clamp-2 text-sm text-gray-700 dark:text-gray-300"
                  title={formatGarmentTypesLabel(chart.garment_types, garmentTypeRows)}
                >
                  {formatGarmentTypesLabel(chart.garment_types, garmentTypeRows)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <p className={sizeChartMobileFieldLabelClass}>Sizes</p>
                  <p
                    className="mt-0.5 truncate text-sm text-gray-700 dark:text-gray-300"
                    title={allSizesInChart(chart).join(', ') || undefined}
                  >
                    {allSizesInChart(chart).join(', ') || '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className={sizeChartMobileFieldLabelClass}>Updated</p>
                  <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-400">
                    {formatDisplayDate(chart.updated_at)}
                  </p>
                </div>
              </div>
            </article>
          ))
        )}
        {listPaginationBar}
      </div>

      <div className={`hidden lg:block ${sizeChartListTableWrapperClass}`}>
        <div className={loading && charts.length > 0 ? 'opacity-70 pointer-events-none' : ''}>
          <div className={`${sizeChartListTableScrollClass} relative`}>
            <table className="min-w-full border-separate border-spacing-0 divide-y divide-gray-200 dark:divide-gray-600 [&_td:not([class*='sticky'])]:relative [&_td:not([class*='sticky'])]:z-0 [&_th:not([class*='sticky'])]:relative [&_th:not([class*='sticky'])]:z-0" aria-busy={loading}>
              <thead className="sticky top-0 z-[20] bg-gradient-to-r from-primary-700 to-primary-600 text-white">
                <tr>
                  <th
                    className="sticky left-0 z-[30] isolate overflow-hidden bg-primary-700 px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider truncate shadow-[1px_0_0_rgba(255,255,255,0.18)]"
                    style={{
                      left: 0,
                      minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                    }}
                  >
                    Article Code
                  </th>
                  <th className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Brand
                  </th>
                  <th className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Garments
                  </th>
                  <th className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Sizes
                  </th>
                  <th className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Updated
                  </th>
                  <th className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Status
                  </th>
                  {showActionColumn ? (
                    <th
                      className="sticky right-0 z-[30] isolate overflow-hidden bg-primary-600 px-4 py-4 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap shadow-[-1px_0_0_rgba(255,255,255,0.18)]"
                      style={{
                        minWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                        width: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                        maxWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                      }}
                    >
                      Action
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white dark:divide-gray-600 dark:bg-gray-800">
                {loading && charts.length === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                        Loading size charts…
                      </span>
                    </td>
                  </tr>
                ) : totalItems === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      {searchNeedle.trim() || brandFilter || statusFilter !== 'all'
                        ? 'No size charts match your filters.'
                        : 'No size charts yet.'}
                      {allowEdit && !searchNeedle.trim() && !brandFilter && statusFilter === 'all' ? (
                        <button
                          type="button"
                          onClick={openAdd}
                          className="mt-3 flex w-full items-center justify-center gap-2 text-sm font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
                        >
                          <Plus className="h-4 w-4" aria-hidden />
                          Add your first size chart
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ) : (
                  tableRows.map((chart) => (
                    <tr key={chart.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td
                        className="sticky left-0 z-[10] isolate overflow-hidden truncate bg-white px-4 py-3 text-sm font-medium text-gray-900 shadow-[1px_0_0_rgba(229,231,235,0.9)] dark:bg-gray-800 dark:text-gray-100 dark:shadow-[1px_0_0_rgba(75,85,99,0.85)]"
                        style={{
                          left: 0,
                          minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                        }}
                        title={chart.article_code}
                      >
                        <button
                          type="button"
                          onClick={() => setDetailChart(chart)}
                          className="block max-w-full truncate rounded text-left font-medium text-primary-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-400"
                        >
                          {chart.article_code}
                        </button>
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-3 text-sm text-gray-600 dark:text-gray-300"
                        title={chart.brand || undefined}
                      >
                        {chart.brand || '—'}
                      </td>
                      <td
                        className="max-w-[240px] truncate px-4 py-3 text-sm text-gray-600 dark:text-gray-300"
                        title={formatGarmentTypesLabel(chart.garment_types, garmentTypeRows)}
                      >
                        {formatGarmentTypesLabel(chart.garment_types, garmentTypeRows)}
                      </td>
                      <td
                        className="max-w-[200px] truncate px-4 py-3 text-sm text-gray-600 dark:text-gray-300"
                        title={allSizesInChart(chart).join(', ') || undefined}
                      >
                        {allSizesInChart(chart).join(', ') || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-600 dark:text-gray-300">
                        {formatDisplayDate(chart.updated_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-sm">
                        <span className={sizeChartStatusBadgeClass(chart.status)}>{chart.status}</span>
                      </td>
                      {showActionColumn ? (
                        <td
                          className="sticky right-0 z-[10] isolate overflow-hidden whitespace-nowrap bg-white px-4 py-3 text-right shadow-[-1px_0_0_rgba(229,231,235,0.9)] dark:bg-gray-800 dark:shadow-[-1px_0_0_rgba(75,85,99,0.85)]"
                          style={{
                            minWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                            width: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                            maxWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                          }}
                        >
                          <button
                            type="button"
                            onClick={(e) => openActionMenu(chart, e)}
                            className="rounded p-1.5 hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-600"
                            aria-label={`Actions for ${chart.article_code}`}
                          >
                            <MoreVertical className="h-5 w-5 text-gray-600 dark:text-gray-400" />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {listPaginationBar}
      </div>

      <SizeChartDetailModal
        open={detailChart !== null}
        chart={detailChart}
        sizeLabels={sizeLabels}
        garmentTypeOptions={garmentTypeRows}
        onClose={() => setDetailChart(null)}
        onApplyWaistDefaults={allowEdit && category === 'women' ? handleApplyWaistDefaults : undefined}
        applyingWaistDefaults={applyingWaistDefaults}
        onUpdateAtShopify={
          allowEdit
            ? (chart) => {
                setDetailChart(null)
                setShopifyUpdateTarget(chart)
              }
            : undefined
        }
      />

      <SizeChartEntryForm
        open={formOpen}
        editing={editing}
        duplicateFrom={duplicateFrom}
        category={category}
        sizeLabels={sizeLabels}
        autoSelectSizes={autoSelectSizes}
        garmentTypeOptions={garmentTypeRows}
        onClose={() => {
          if (!submitting) {
            setFormOpen(false)
            setEditing(null)
            setDuplicateFrom(null)
          }
        }}
        onSubmit={handleSubmit}
        submitting={submitting}
      />

      {typeof document !== 'undefined' &&
        actionRowId &&
        actionDropdownPos &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[100]" onClick={closeActionDropdown} aria-hidden />
            <div
              className="fixed z-[101] min-w-[120px] rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              style={{ left: actionDropdownPos.left, top: actionDropdownPos.top }}
            >
              {(() => {
                const chart = charts.find((x) => x.id === actionRowId)
                if (!chart) return null
                return (
                  <>
                    <button
                      type="button"
                      disabled={exportingChartId === chart.id}
                      onClick={() => void handleExportSizeChart(chart)}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      {exportingChartId === chart.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <ImageDown className="h-4 w-4" aria-hidden />
                      )}
                      Size Chart
                    </button>
                    {allowEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          openEdit(chart)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                        Edit
                      </button>
                    ) : null}
                    {allowEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          openDuplicate(chart)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <Copy className="h-4 w-4" aria-hidden />
                        Duplicate
                      </button>
                    ) : null}
                    {allowEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          setShopifyUpdateTarget(chart)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <Store className="h-4 w-4" aria-hidden />
                        Update at Shopify
                      </button>
                    ) : null}
                    {allowEdit && chart.status === SIZE_CHART_STATUS.pending ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          setStatusTarget(chart)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <CheckCircle className="h-4 w-4" aria-hidden />
                        Status
                      </button>
                    ) : null}
                    {allowDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          setDeleteTarget(chart)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                        Delete
                      </button>
                    ) : null}
                  </>
                )
              })()}
            </div>
          </>,
          document.body
        )}

      <UpdateSizeChartOnShopifyModal
        open={!!shopifyUpdateTarget}
        chart={shopifyUpdateTarget}
        category={category}
        exportTitle={exportTitle}
        exportLayout={exportLayout}
        sizeLabels={sizeLabels}
        garmentTypeOptions={garmentTypeRows}
        catalog={measurementCatalog}
        onClose={() => setShopifyUpdateTarget(null)}
        onSuccess={() => reload()}
      />

      {statusTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Update status?"
              subtitle={statusTarget.article_code}
              onClose={() => !statusUpdating && setStatusTarget(null)}
              closeDisabled={statusUpdating}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Mark size chart for article{' '}
                <strong className="text-gray-900 dark:text-white">{statusTarget.article_code}</strong> as{' '}
                <strong className="text-gray-900 dark:text-white">{SIZE_CHART_STATUS.updated}</strong>? Current
                status is <strong className="text-gray-900 dark:text-white">{statusTarget.status}</strong>.
              </p>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => setStatusTarget(null)}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={() => void confirmStatusUpdate()}
                className={formModalPrimaryButtonClass}
              >
                {statusUpdating ? 'Updating…' : `Mark as ${SIZE_CHART_STATUS.updated}`}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete size chart?"
              subtitle={deleteTarget.article_code}
              onClose={() => !deleting && setDeleteTarget(null)}
              closeDisabled={deleting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                This will permanently remove the size chart for article{' '}
                <strong className="text-gray-900 dark:text-white">{deleteTarget.article_code}</strong>.
              </p>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button type="button" disabled={deleting} onClick={confirmDelete} className={formModalDangerButtonClass}>
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}
    </div>
  )
}
