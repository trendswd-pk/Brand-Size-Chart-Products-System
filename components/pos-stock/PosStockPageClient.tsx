'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Loader2, MoreVertical, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { ShipmentsSearchField } from '@/components/ShipmentsSearchField'
import PosStockEntryForm from '@/components/pos-stock/PosStockEntryForm'
import PosStockImportModal from '@/components/pos-stock/PosStockImportModal'
import { useAuth } from '@/context/AuthContext'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalDangerButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import {
  createPosStockItem,
  createPosStockItems,
  deletePosStockItem,
  deletePosStockItems,
  fetchPosStockItems,
  formatPosStockDiscount,
  formatPosStockPrice,
  updatePosStockItem,
  type PosStockInput,
  type PosStockItem,
} from '@/lib/posStock'
import { readPosStockImportSheet, type PosStockImportSheet } from '@/lib/posStockImport'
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
} from '@/components/size-chart/sizeChartStyles'

const PAGE_KEY = 'pos-stock'

const posStockToolbarIconButtonClass =
  'inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600'

const posStockToolbarDangerIconButtonClass =
  'inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-red-300 bg-white text-red-600 shadow-sm transition-colors hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-800 dark:bg-gray-700 dark:text-red-400 dark:hover:bg-red-950/40'

const mobileCardClass =
  'rounded-xl border border-gray-200 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800'

const mobileFieldLabelClass =
  'text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400'

function itemMatchesSearch(item: PosStockItem, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const fields = [
    item.name,
    item.sku,
    item.barcode,
    item.category,
    item.product_type,
    item.size,
    item.color,
    item.stuff,
    String(item.quantity),
  ]
  return fields.some((field) => field.trim().toLowerCase().includes(q))
}

export default function PosStockPageClient() {
  const { canEdit, canDelete } = useAuth()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)

  const [items, setItems] = useState<PosStockItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<PosStockItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PosStockItem | null>(null)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importSheet, setImportSheet] = useState<PosStockImportSheet | null>(null)
  const [importFileName, setImportFileName] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null)

  const importFileInputRef = useRef<HTMLInputElement>(null)

  const [searchNeedle, setSearchNeedle] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [listPageSize, setListPageSize] = useState(DEFAULT_SIZE_CHART_PAGE_SIZE)

  const [actionRowId, setActionRowId] = useState<string | null>(null)
  const [actionDropdownPos, setActionDropdownPos] = useState<{ top: number; left: number } | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await fetchPosStockItems()
      setItems(rows)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load POS stock.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const handleSearchNeedleChange = useCallback((needle: string) => {
    setSearchNeedle(needle)
    setCurrentPage(1)
  }, [])

  const filteredItems = useMemo(() => {
    const q = searchNeedle.trim()
    if (!q) return items
    return items.filter((row) => itemMatchesSearch(row, q))
  }, [items, searchNeedle])

  const totalItems = filteredItems.length
  const totalPages = Math.max(1, Math.ceil(totalItems / listPageSize) || 1)
  const page = Math.min(Math.max(1, currentPage), totalPages)

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  const setPage = useCallback(
    (p: number) => setCurrentPage(Math.max(1, Math.min(p, totalPages))),
    [totalPages]
  )

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * listPageSize
    return filteredItems.slice(start, start + listPageSize)
  }, [filteredItems, page, listPageSize])

  const closeActionDropdown = useCallback(() => {
    setActionRowId(null)
    setActionDropdownPos(null)
  }, [])

  const openActionMenu = useCallback(
    (row: PosStockItem, e: React.MouseEvent<HTMLButtonElement>) => {
      if (actionRowId === row.id) {
        closeActionDropdown()
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      let menuItems = 0
      if (allowEdit) menuItems += 1
      if (allowDelete) menuItems += 1
      const dropdownH = menuItems * 40 + 12
      const above = spaceBelow < dropdownH + 16
      setActionDropdownPos({
        left: Math.min(rect.right - 120, window.innerWidth - 130),
        top: above ? rect.top - dropdownH - 4 : rect.bottom + 4,
      })
      setActionRowId(row.id)
    },
    [actionRowId, allowEdit, allowDelete, closeActionDropdown]
  )

  const openAdd = () => {
    setEditing(null)
    setFormOpen(true)
    setFormError(null)
  }

  const openEdit = (row: PosStockItem) => {
    setEditing(row)
    setFormOpen(true)
    setFormError(null)
  }

  const closeForm = () => {
    if (!submitting) {
      setFormOpen(false)
      setEditing(null)
    }
  }

  const handleSubmit = async (values: PosStockInput) => {
    setSubmitting(true)
    setFormError(null)
    try {
      if (editing) {
        await updatePosStockItem(editing.id, values)
      } else {
        await createPosStockItem(values)
      }
      setFormOpen(false)
      setEditing(null)
      await reload()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save stock item.')
    } finally {
      setSubmitting(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setSubmitting(true)
    setFormError(null)
    try {
      await deletePosStockItem(deleteTarget.id)
      setDeleteTarget(null)
      await reload()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete stock item.')
    } finally {
      setSubmitting(false)
    }
  }

  const confirmBulkDelete = async () => {
    const ids = filteredItems.map((row) => row.id)
    if (ids.length === 0) {
      setBulkDeleteOpen(false)
      return
    }
    setSubmitting(true)
    setFormError(null)
    try {
      await deletePosStockItems(ids)
      setBulkDeleteOpen(false)
      setCurrentPage(1)
      await reload()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete stock items.')
    } finally {
      setSubmitting(false)
    }
  }

  const openImportPicker = () => {
    if (loading || submitting) return
    importFileInputRef.current?.click()
  }

  const resetImportPicker = () => {
    if (importFileInputRef.current) importFileInputRef.current.value = ''
  }

  const closeImport = () => {
    setImportOpen(false)
    setImportSheet(null)
    setImportFileName('')
    setImportError(null)
    setImportProgress(null)
  }

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    resetImportPicker()
    if (!file) return

    setFormError(null)
    try {
      const result = await readPosStockImportSheet(file)
      if (result.errors.length > 0) {
        setFormError(result.errors.slice(0, 5).join(' '))
        return
      }
      if (!result.sheet) {
        setFormError('Could not read CSV file.')
        return
      }
      setImportSheet(result.sheet)
      setImportFileName(file.name)
      setImportOpen(true)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to read CSV file.')
    }
  }

  const confirmImport = async (rows: PosStockInput[]) => {
    if (rows.length === 0) return
    setSubmitting(true)
    setImportError(null)
    setImportProgress({ done: 0, total: rows.length })
    setFormError(null)
    await new Promise((resolve) => setTimeout(resolve, 0))
    try {
      const result = await createPosStockItems(rows, (done, total) => {
        setImportProgress({ done, total })
      })
      closeImport()
      setCurrentPage(1)
      await reload()
      if (result.skipped > 0) {
        setFormError(
          `Imported ${result.inserted.toLocaleString()} items. ${result.skipped.toLocaleString()} row(s) were skipped.`
        )
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import stock items.')
    } finally {
      setSubmitting(false)
      setImportProgress(null)
    }
  }

  const showActions = allowEdit || allowDelete
  const tableColSpan = showActions ? 13 : 12
  const needle = searchNeedle.trim()
  const hasActiveSearch = Boolean(needle)
  const bulkDeleteCount = filteredItems.length

  const toolbarImportDeleteButtons = (
    <>
      {allowEdit ? (
        <button
          type="button"
          onClick={openImportPicker}
          disabled={loading || submitting}
          className={posStockToolbarIconButtonClass}
          aria-label="Import stock data"
          title="Import CSV"
        >
          <Upload className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
      {allowDelete ? (
        <button
          type="button"
          onClick={() => setBulkDeleteOpen(true)}
          disabled={loading || bulkDeleteCount === 0}
          className={posStockToolbarDangerIconButtonClass}
          aria-label="Delete filtered stock items"
          title="Delete"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </>
  )

  const stickyNameHeaderClass =
    'sticky left-0 z-[30] bg-primary-700 px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider truncate shadow-[1px_0_0_rgba(255,255,255,0.18)]'
  const stickyActionHeaderClass =
    'sticky right-0 z-[30] bg-primary-600 px-4 py-4 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap shadow-[-1px_0_0_rgba(255,255,255,0.18)]'
  const stickyNameCellClass =
    'sticky left-0 z-[2] truncate bg-white px-4 py-3 text-sm font-medium text-gray-900 shadow-[1px_0_0_rgba(229,231,235,0.9)] group-hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:shadow-[1px_0_0_rgba(75,85,99,0.85)] dark:group-hover:bg-gray-700/40'
  const stickyActionCellClass =
    'sticky right-0 z-[2] whitespace-nowrap bg-white px-4 py-3 text-right shadow-[-1px_0_0_rgba(229,231,235,0.9)] group-hover:bg-gray-50 dark:bg-gray-800 dark:shadow-[-1px_0_0_rgba(75,85,99,0.85)] dark:group-hover:bg-gray-700/40'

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
      <input
        ref={importFileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => void handleImportFileChange(e)}
      />
      <div className="mb-4 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-3 lg:min-w-0 lg:shrink-0">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">POS Stock</h1>
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {loading ? (
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              </span>
            ) : null}
            {allowEdit ? (
              <button type="button" onClick={openAdd} className={sizeChartToolbarAddButtonClass} aria-label="Add stock item" title="Add">
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex w-full items-center gap-2 lg:w-auto lg:justify-end">
          {toolbarImportDeleteButtons}
          <ShipmentsSearchField
            onNeedleChange={handleSearchNeedleChange}
            placeholder="Search name, SKU, barcode…"
            aria-label="Search POS stock"
            className={`${sizeChartToolbarSearchClass} min-w-0 flex-1 !w-auto !max-w-none lg:!max-w-[280px] lg:flex-none`}
          />
          <div className="hidden items-center gap-2 lg:flex">
            {loading ? (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary-50 px-2.5 text-sm font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Loading…
              </span>
            ) : null}
            {allowEdit ? (
              <button type="button" onClick={openAdd} className={sizeChartToolbarAddButtonClass} aria-label="Add stock item" title="Add">
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                <span>Add</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {formError && !formOpen && !deleteTarget && !bulkDeleteOpen && !importOpen ? (
        <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {formError}
        </div>
      ) : null}

      {loadError ? (
        <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {loadError}
          <button
            type="button"
            onClick={() => void reload()}
            className="ml-3 font-medium text-red-800 underline hover:no-underline dark:text-red-200"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div
        className={`space-y-3 lg:hidden ${loading && items.length > 0 ? 'pointer-events-none opacity-70' : ''}`}
        aria-busy={loading}
      >
        {loading && items.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
            Loading stock…
          </div>
        ) : totalItems === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            {needle ? 'No stock items match your search.' : `No stock items yet.${allowEdit ? ' Tap Add to create one.' : ''}`}
          </div>
        ) : (
          paginatedItems.map((row) => (
            <article key={row.id} className={mobileCardClass}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className={mobileFieldLabelClass}>Name</p>
                  <p className="mt-0.5 break-words text-sm font-semibold text-gray-900 dark:text-gray-100">{row.name}</p>
                </div>
                {showActions ? (
                  <button
                    type="button"
                    onClick={(e) => openActionMenu(row, e)}
                    className="rounded p-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-700"
                    aria-label={`Actions for ${row.name}`}
                  >
                    <MoreVertical className="h-5 w-5 text-gray-600 dark:text-gray-400" />
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <p className={mobileFieldLabelClass}>SKU</p>
                  <p className="mt-0.5 truncate text-sm text-gray-700 dark:text-gray-300">{row.sku || '—'}</p>
                </div>
                <div className="min-w-0">
                  <p className={mobileFieldLabelClass}>Quantity</p>
                  <p className="mt-0.5 text-sm text-gray-700 dark:text-gray-300">{row.quantity}</p>
                </div>
                <div className="min-w-0">
                  <p className={mobileFieldLabelClass}>Sale Price</p>
                  <p className="mt-0.5 text-sm text-gray-700 dark:text-gray-300">{formatPosStockPrice(row.sale_price)}</p>
                </div>
                <div className="min-w-0">
                  <p className={mobileFieldLabelClass}>Category</p>
                  <p className="mt-0.5 truncate text-sm text-gray-700 dark:text-gray-300">{row.category || '—'}</p>
                </div>
              </div>
            </article>
          ))
        )}
        {listPaginationBar}
      </div>

      <div className={`hidden lg:block ${sizeChartListTableWrapperClass}`}>
        <div className={loading && items.length > 0 ? 'pointer-events-none opacity-70' : ''}>
          <div className={`${sizeChartListTableScrollClass} relative`}>
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600" aria-busy={loading}>
              <thead className="sticky top-0 z-[20] bg-gradient-to-r from-primary-700 to-primary-600 text-white">
                <tr>
                  <th
                    className={stickyNameHeaderClass}
                    style={{
                      left: 0,
                      minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                    }}
                  >
                    Name
                  </th>
                  <th className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">SKU</th>
                  <th className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Barcode</th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Category</th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Type</th>
                  <th className="min-w-[6rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Size</th>
                  <th className="min-w-[6rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Color</th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Stuff</th>
                  <th className="min-w-[6rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Quantity</th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Base Price</th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Discount %</th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">Sale Price</th>
                  {showActions ? (
                    <th
                      className={stickyActionHeaderClass}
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
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
                      Loading stock…
                    </td>
                  </tr>
                ) : totalItems === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      {needle ? 'No stock items match your search.' : `No stock items yet.${allowEdit ? ' Click Add to create one.' : ''}`}
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((row) => (
                    <tr key={row.id} className="group hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      <td
                        className={stickyNameCellClass}
                        style={{
                          left: 0,
                          minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                        }}
                        title={row.name}
                      >
                        <span className="block max-w-full truncate font-medium text-gray-900 dark:text-gray-100">{row.name}</span>
                      </td>
                      <td className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.sku || '—'}</td>
                      <td className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.barcode || '—'}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.category || '—'}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.product_type || '—'}</td>
                      <td className="min-w-[6rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.size || '—'}</td>
                      <td className="min-w-[6rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.color || '—'}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.stuff || '—'}</td>
                      <td className="min-w-[6rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.quantity}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{formatPosStockPrice(row.base_price)}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{formatPosStockDiscount(row.discount_percent)}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{formatPosStockPrice(row.sale_price)}</td>
                      {showActions ? (
                        <td
                          className={stickyActionCellClass}
                          style={{
                            minWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                            width: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                            maxWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                          }}
                        >
                          <button
                            type="button"
                            onClick={(e) => openActionMenu(row, e)}
                            className="rounded p-1.5 hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-600"
                            aria-label={`Actions for ${row.name}`}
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

      <PosStockEntryForm open={formOpen} editing={editing} submitting={submitting} onClose={closeForm} onSubmit={handleSubmit} />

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
                const row = items.find((x) => x.id === actionRowId)
                if (!row) return null
                return (
                  <>
                    {allowEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          openEdit(row)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                        Edit
                      </button>
                    ) : null}
                    {allowDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          setDeleteTarget(row)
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

      <PosStockImportModal
        open={importOpen}
        fileName={importFileName}
        sheet={importSheet}
        submitting={submitting}
        importError={importError}
        importProgress={importProgress}
        onClose={closeImport}
        onConfirm={(rows) => void confirmImport(rows)}
      />

      {bulkDeleteOpen ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete stock items?"
              onClose={() => !submitting && setBulkDeleteOpen(false)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {hasActiveSearch ? (
                  <>
                    This will permanently delete <strong className="text-gray-900 dark:text-white">{bulkDeleteCount}</strong>{' '}
                    stock {bulkDeleteCount === 1 ? 'item' : 'items'} matching your current search.
                  </>
                ) : (
                  <>
                    This will permanently delete <strong className="text-gray-900 dark:text-white">{bulkDeleteCount}</strong>{' '}
                    stock {bulkDeleteCount === 1 ? 'item' : 'items'}.
                  </>
                )}
              </p>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setBulkDeleteOpen(false)}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void confirmBulkDelete()}
                className={formModalDangerButtonClass}
              >
                {submitting ? 'Deleting…' : `Delete ${bulkDeleteCount}`}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete stock item?"
              subtitle={deleteTarget.name}
              onClose={() => !submitting && setDeleteTarget(null)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                This will permanently remove <strong className="text-gray-900 dark:text-white">{deleteTarget.name}</strong> from POS stock.
              </p>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button type="button" disabled={submitting} onClick={() => void confirmDelete()} className={formModalDangerButtonClass}>
                {submitting ? 'Deleting…' : 'Delete'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}
    </div>
  )
}
