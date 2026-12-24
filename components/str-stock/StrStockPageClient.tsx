'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  Loader2,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react'
import StrStockEntryForm from '@/components/str-stock/StrStockEntryForm'
import { ShipmentsSearchField } from '@/components/ShipmentsSearchField'
import {
  formModalDangerButtonClass,
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import { useAuth } from '@/context/AuthContext'
import { ShopifyStatusBadge } from '@/components/shopifyStatusBadge'
import {
  createStrStockItem,
  deleteStrStockItem,
  deleteStrStockItems,
  fetchStrStockList,
  fetchStrStockMatchingIds,
  importStrStockCsv,
  pushStrStockToShopify,
  updateStrStockItem,
  verifyStrStockWithShopify,
  type StrStockInput,
  type StrStockItem,
} from '@/lib/strStock'
import PosBrandPickModal from '@/components/pos-stock/PosBrandPickModal'
import { fetchSizeChartBrandCatalog } from '@/lib/sizeChartBrandOptions'
import {
  DEFAULT_SIZE_CHART_PAGE_SIZE,
  SIZE_CHART_STICKY_ACTION_WIDTH_PX,
  SIZE_CHART_TABLE_PAGE_SIZE_OPTIONS,
  sizeChartListPaginationBarClass,
  sizeChartListTableScrollClass,
  sizeChartListTableWrapperClass,
  sizeChartToolbarAddButtonClass,
  sizeChartToolbarSearchClass,
} from '@/components/size-chart/sizeChartStyles'

const PAGE_KEY = 'str-stock'
/** Sticky first column — wide enough for STR SKUs like CK2P16459-IG-KD-FTF-GRY-20 */
const STR_STOCK_STICKY_SKU_WIDTH_PX = 300
const STR_STOCK_BARCODE_WIDTH_PX = 112

const actionsMenuItemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-200 dark:hover:bg-gray-700/50'

const actionsMenuDangerItemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40'

const filterButtonClass =
  'relative inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600'

const filterSelectClass =
  'box-border h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const mobileCardClass =
  'rounded-xl border border-gray-200 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800'

const mobileFieldLabelClass =
  'text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400'

type ShopifyStatusFilter = 'all' | 'on_shopify' | 'not_on_shopify' | 'brand_mismatch' | 'no_sku' | 'unchecked'

type ListFilters = {
  shopifyStatus: ShopifyStatusFilter
  brand: string
}

const EMPTY_FILTERS: ListFilters = { shopifyStatus: 'all', brand: '' }

export default function StrStockPageClient() {
  const { canEdit, canDelete } = useAuth()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)
  const showActions = allowEdit || allowDelete

  const [items, setItems] = useState<StrStockItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [filters, setFilters] = useState<ListFilters>(EMPTY_FILTERS)
  const [brandOptions, setBrandOptions] = useState<string[]>([])
  const [filterOpen, setFilterOpen] = useState(false)
  const [filterPos, setFilterPos] = useState<{ top: number; left: number } | null>(null)
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)

  const [currentPage, setCurrentPage] = useState(1)
  const [listPageSize, setListPageSize] = useState(DEFAULT_SIZE_CHART_PAGE_SIZE)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<StrStockItem | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<StrStockItem | null>(null)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const [verifyingShopify, setVerifyingShopify] = useState(false)
  const [pushingStock, setPushingStock] = useState(false)
  /** Enables Push Stock after Verify Shopify succeeds (also inferred from synced rows). */
  const [shopifyVerified, setShopifyVerified] = useState(false)
  const [pushBrandPickOpen, setPushBrandPickOpen] = useState(false)
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null)

  const [actionRowId, setActionRowId] = useState<string | null>(null)
  const [actionDropdownPos, setActionDropdownPos] = useState<{ left: number; top: number } | null>(null)

  const importFileInputRef = useRef<HTMLInputElement>(null)
  const actionsButtonRef = useRef<HTMLButtonElement>(null)
  const actionsMenuRef = useRef<HTMLDivElement>(null)
  const filterButtonRef = useRef<HTMLButtonElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, filters.shopifyStatus, filters.brand, listPageSize])

  useEffect(() => {
    let cancelled = false
    void fetchSizeChartBrandCatalog()
      .then((catalog) => {
        if (!cancelled) setBrandOptions(catalog.brands)
      })
      .catch(() => {
        if (!cancelled) setBrandOptions([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 6000)
    return () => window.clearTimeout(timer)
  }, [message])

  const reload = useCallback(
    async (options?: { silent?: boolean; page?: number }) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const page = options?.page ?? currentPage
      if (options?.silent) setRefreshing(true)
      else setLoading(true)
      setLoadError(null)
      try {
        const result = await fetchStrStockList({
          page,
          pageSize: listPageSize,
          search: debouncedSearch,
          shopifyStatus: filters.shopifyStatus,
          brand: filters.brand,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setItems(result.rows)
        setTotalCount(result.totalCount)
        if (result.rows.some((row) => Boolean(row.shopify_checked_at))) {
          setShopifyVerified(true)
        }
      } catch (err) {
        if (controller.signal.aborted) return
        setLoadError(err instanceof Error ? err.message : 'Failed to load STR stock.')
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [currentPage, debouncedSearch, filters.shopifyStatus, filters.brand, listPageSize]
  )

  useEffect(() => {
    void reload()
    return () => abortRef.current?.abort()
  }, [reload])

  const handleSearchNeedleChange = useCallback((needle: string) => {
    setDebouncedSearch(needle.trim())
  }, [])

  const closeFilterPanel = useCallback(() => {
    setFilterOpen(false)
    setFilterPos(null)
  }, [])

  const closeActionsMenu = useCallback(() => {
    setActionsMenuOpen(false)
  }, [])

  const openFilterPanel = useCallback(() => {
    if (filterOpen) {
      closeFilterPanel()
      return
    }
    closeActionsMenu()
    const anchor = filterButtonRef.current
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    setFilterPos({
      top: rect.bottom + 8,
      left: Math.min(rect.right - 260, window.innerWidth - 280),
    })
    setFilterOpen(true)
  }, [closeActionsMenu, closeFilterPanel, filterOpen])

  const toggleActionsMenu = useCallback(() => {
    setActionsMenuOpen((prev) => {
      if (!prev) closeFilterPanel()
      return !prev
    })
  }, [closeFilterPanel])

  useEffect(() => {
    if (!actionsMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (actionsMenuRef.current?.contains(target) || actionsButtonRef.current?.contains(target)) return
      closeActionsMenu()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeActionsMenu()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [actionsMenuOpen, closeActionsMenu])

  useEffect(() => {
    if (!filterOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (target.closest('[data-str-stock-filter-panel]') || filterButtonRef.current?.contains(target)) return
      closeFilterPanel()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeFilterPanel()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [filterOpen, closeFilterPanel])

  const activeFilterCount = (filters.shopifyStatus !== 'all' ? 1 : 0) + (filters.brand ? 1 : 0)
  const hasListNarrowing = Boolean(debouncedSearch.trim()) || activeFilterCount > 0
  const totalPages = Math.max(1, Math.ceil(totalCount / listPageSize) || 1)
  const page = Math.min(Math.max(1, currentPage), totalPages)

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  const setPage = useCallback(
    (p: number) => setCurrentPage(Math.max(1, Math.min(p, totalPages))),
    [totalPages]
  )

  const closeActionDropdown = useCallback(() => {
    setActionRowId(null)
    setActionDropdownPos(null)
  }, [])

  const openActionMenu = useCallback(
    (row: StrStockItem, e: React.MouseEvent<HTMLButtonElement>) => {
      if (actionRowId === row.id) {
        closeActionDropdown()
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      let menuItems = 0
      if (allowEdit) menuItems += 3
      if (allowDelete) menuItems += 1
      const dropdownH = menuItems * 40 + 12
      const above = window.innerHeight - rect.bottom < dropdownH + 16
      setActionDropdownPos({
        left: Math.min(rect.right - 176, window.innerWidth - 190),
        top: above ? rect.top - dropdownH - 4 : rect.bottom + 4,
      })
      setActionRowId(row.id)
    },
    [actionRowId, allowEdit, allowDelete, closeActionDropdown]
  )

  useEffect(() => {
    if (!actionRowId) return
    const onPointerDown = () => closeActionDropdown()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeActionDropdown()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [actionRowId, closeActionDropdown])

  const openAdd = () => {
    setEditing(null)
    setFormOpen(true)
    setFormError(null)
  }

  const openEdit = (row: StrStockItem) => {
    setEditing(row)
    setFormOpen(true)
    setFormError(null)
    closeActionDropdown()
  }

  const closeForm = () => {
    if (!submitting) {
      setFormOpen(false)
      setEditing(null)
    }
  }

  const handleSubmit = async (values: StrStockInput) => {
    setSubmitting(true)
    setFormError(null)
    try {
      if (editing) {
        const saved = await updateStrStockItem(editing.id, values)
        setItems((prev) => prev.map((row) => (row.id === saved.id ? saved : row)))
      } else {
        await createStrStockItem(values)
        setCurrentPage(1)
        await reload({ silent: true, page: 1 })
      }
      setFormOpen(false)
      setEditing(null)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save STR stock item.')
    } finally {
      setSubmitting(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setSubmitting(true)
    setFormError(null)
    try {
      await deleteStrStockItem(deleteTarget.id)
      setDeleteTarget(null)
      await reload({ silent: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete STR stock item.')
    } finally {
      setSubmitting(false)
    }
  }

  const confirmBulkDelete = async () => {
    setSubmitting(true)
    setFormError(null)
    try {
      const ids = await fetchStrStockMatchingIds({
        search: debouncedSearch,
        shopifyStatus: filters.shopifyStatus,
        brand: filters.brand,
      })
      if (ids.length === 0) {
        setBulkDeleteOpen(false)
        return
      }
      await deleteStrStockItems(ids)
      setBulkDeleteOpen(false)
      setCurrentPage(1)
      setMessage(`Deleted ${ids.length} STR stock ${ids.length === 1 ? 'item' : 'items'}.`)
      await reload({ silent: true, page: 1 })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete STR stock items.')
    } finally {
      setSubmitting(false)
    }
  }

  const verifyShopify = async (ids?: string[]) => {
    setVerifyingShopify(true)
    setMessage(null)
    setFormError(null)
    try {
      const result = await verifyStrStockWithShopify({ ...(ids ? { ids } : {}) })
      setShopifyVerified(true)
      const extra = [
        result.brandMismatch > 0 ? `Brand mismatch ${result.brandMismatch}` : '',
        result.skippedUnmatchedBrand > 0 ? `Skipped unmatched Brand ${result.skippedUnmatchedBrand}` : '',
      ].filter(Boolean)
      setMessage(
        `Verified ${result.checked} by Brand: On Shopify ${result.onShopify}, Draft ${result.draftOnShopify}, Archived ${result.archivedOnShopify}, Not on Shopify ${result.notOnShopify}, No SKU ${result.noSku}${
          extra.length ? `, ${extra.join(', ')}` : ''
        }.`
      )
      await reload({ silent: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Shopify verification failed.')
    } finally {
      setVerifyingShopify(false)
    }
  }

  const pushStock = async (brand: string, ids?: string[]) => {
    if (!shopifyVerified) {
      setFormError('Run Verify Shopify first, then Push Stock.')
      return
    }
    setPushingStock(true)
    setMessage(null)
    setFormError(null)
    try {
      const result = await pushStrStockToShopify({ brand, ...(ids ? { ids } : {}) })
      const skips = [
        result.skippedNotVerified ? `${result.skippedNotVerified} not verified` : null,
        result.skippedNotOnShopify ? `${result.skippedNotOnShopify} not on Shopify` : null,
        result.skippedZeroQty ? `${result.skippedZeroQty} zero qty` : null,
        result.skippedNoSku ? `${result.skippedNoSku} no SKU` : null,
        result.skippedUnmatchedBrand ? `${result.skippedUnmatchedBrand} unmatched Brand` : null,
      ].filter(Boolean)
      setMessage(
        `Pushed ${brand} stock for ${result.skusPushed} SKU(s) (${result.updated} row(s)): Received Quantity added onto Shopify Available.${
          skips.length ? ` Skipped: ${skips.join(', ')}.` : ''
        }`
      )
      await reload({ silent: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to push STR stock to Shopify.')
    } finally {
      setPushingStock(false)
    }
  }

  const openImportPicker = () => {
    importFileInputRef.current?.click()
  }

  const shopifyToolbarBusy = verifyingShopify || pushingStock || Boolean(importProgress)
  const pushStockDisabled =
    loading || submitting || shopifyToolbarBusy || totalCount === 0 || !shopifyVerified

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFormError(null)
    setMessage(null)
    setImportProgress({ done: 0, total: 1 })
    setSubmitting(true)
    try {
      const result = await importStrStockCsv(file, (done, total) => setImportProgress({ done, total }))
      const parts = [
        result.inserted ? `${result.inserted} created` : null,
        result.updated ? `${result.updated} updated` : null,
        result.skipped ? `${result.skipped} skipped` : null,
      ].filter(Boolean)
      setShopifyVerified(false)
      setMessage(`Import complete: ${parts.join(', ') || 'no changes'}. Run Verify Shopify before Push Stock.`)
      if (result.errors.length > 0) {
        setFormError(result.errors.slice(0, 3).join(' '))
      }
      setCurrentPage(1)
      await reload({ silent: true, page: 1 })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to import stock file.')
    } finally {
      setSubmitting(false)
      setImportProgress(null)
    }
  }

  const runToolbarAction = (action: () => void) => {
    closeActionsMenu()
    action()
  }

  const actionRow = actionRowId ? items.find((row) => row.id === actionRowId) ?? null : null
  const tableColSpan = showActions ? 7 : 6

  const stickySkuHeaderClass =
    'sticky left-0 z-[30] bg-primary-700 px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider truncate shadow-[2px_0_6px_-2px_rgba(0,0,0,0.2)]'
  const stickyActionHeaderClass =
    'sticky right-0 z-[30] bg-primary-600 px-4 py-4 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.2)]'
  const stickySkuCellClass =
    'sticky left-0 z-[10] isolate truncate bg-white px-4 py-3 text-sm font-medium text-gray-900 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] group-hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:shadow-[2px_0_6px_-2px_rgba(0,0,0,0.35)] dark:group-hover:bg-gray-700'
  const stickyActionCellClass =
    'sticky right-0 z-[10] isolate whitespace-nowrap bg-white px-4 py-3 text-right shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.08)] group-hover:bg-gray-50 dark:bg-gray-800 dark:shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.35)] dark:group-hover:bg-gray-700'

  const listPaginationBar =
    totalCount > 0 ? (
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
            {(page - 1) * listPageSize + 1}–{Math.min(page * listPageSize, totalCount)} of {totalCount}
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
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">STR Stock</h1>
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {loading ? (
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              </span>
            ) : null}
            {allowEdit ? (
              <button type="button" onClick={openAdd} className={sizeChartToolbarAddButtonClass} aria-label="Add STR stock item" title="Add">
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex w-full items-center gap-2 lg:w-auto lg:justify-end">
          <ShipmentsSearchField
            onNeedleChange={handleSearchNeedleChange}
            placeholder="Search SKU, barcode…"
            aria-label="Search STR stock"
            className={`${sizeChartToolbarSearchClass} min-w-0 flex-1 !w-auto !max-w-none lg:!max-w-[280px] lg:flex-none`}
          />
          <div className="relative shrink-0">
            <button
              ref={actionsButtonRef}
              type="button"
              onClick={toggleActionsMenu}
              className={`${filterButtonClass}${
                actionsMenuOpen ? ' border-primary-500 text-primary-700 dark:border-primary-400 dark:text-primary-300' : ''
              }`}
              aria-label="STR stock actions"
              aria-expanded={actionsMenuOpen}
              aria-haspopup="menu"
              title="Actions"
            >
              {shopifyToolbarBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <MoreHorizontal className="h-4 w-4" aria-hidden />
              )}
            </button>
            {actionsMenuOpen ? (
              <div
                ref={actionsMenuRef}
                role="menu"
                aria-label="STR stock actions"
                className="absolute right-0 z-[60] mt-2 w-56 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              >
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loading || submitting || shopifyToolbarBusy || totalCount === 0}
                    className={actionsMenuItemClass}
                    onClick={() => runToolbarAction(() => void verifyShopify())}
                  >
                    {verifyingShopify ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <RefreshCw className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span>Verify Shopify</span>
                  </button>
                ) : null}
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={pushStockDisabled}
                    className={actionsMenuItemClass}
                    onClick={() => runToolbarAction(() => setPushBrandPickOpen(true))}
                    title={
                      shopifyVerified
                        ? 'Adds Received Quantity onto current Shopify Available (Active / Draft / Archived)'
                        : 'Run Verify Shopify first'
                    }
                  >
                    {pushingStock ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <UploadCloud className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span>Push Stock</span>
                  </button>
                ) : null}
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loading || submitting || shopifyToolbarBusy}
                    className={actionsMenuItemClass}
                    onClick={() => runToolbarAction(openImportPicker)}
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden />
                    <span>Import CSV</span>
                  </button>
                ) : null}
                {allowDelete ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loading || submitting || totalCount === 0}
                    className={actionsMenuDangerItemClass}
                    onClick={() => runToolbarAction(() => setBulkDeleteOpen(true))}
                  >
                    <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
                    <span>Delete filtered</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          <button
            ref={filterButtonRef}
            type="button"
            onClick={openFilterPanel}
            className={`${filterButtonClass}${
              activeFilterCount > 0 ? ' border-primary-500 text-primary-700 dark:border-primary-400 dark:text-primary-300' : ''
            }`}
            aria-label="Filter STR stock"
            aria-expanded={filterOpen}
            title="Filter"
          >
            <Filter className="h-4 w-4" aria-hidden />
            {activeFilterCount > 0 ? (
              <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <div className="hidden items-center gap-2 lg:flex">
            {loading ? (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary-50 px-2.5 text-sm font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Loading…
              </span>
            ) : refreshing ? (
              <span className="inline-flex h-10 items-center gap-1.5 rounded-md bg-gray-100 px-2.5 text-sm font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Refreshing…
              </span>
            ) : null}
            {allowEdit ? (
              <button type="button" onClick={openAdd} className={sizeChartToolbarAddButtonClass} aria-label="Add STR stock item" title="Add">
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                <span>Add</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {importProgress ? (
        <div className="mb-4 flex items-center gap-2 rounded-md border border-sky-300 bg-sky-100 px-3 py-2 text-sm font-medium text-sky-950 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-700 dark:text-sky-200" aria-hidden />
          <span>
            Importing {importProgress.done.toLocaleString()} / {importProgress.total.toLocaleString()}…
          </span>
        </div>
      ) : null}

      {formError && !deleteTarget && !bulkDeleteOpen ? (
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

      <div className="space-y-3 lg:hidden" aria-busy={loading || refreshing}>
        {loading && items.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
            Loading stock…
          </div>
        ) : totalCount === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            {hasListNarrowing
              ? 'No STR stock items match your search or filters.'
              : `No STR stock items yet.${allowEdit ? ' Tap Add to create one.' : ''}`}
          </div>
        ) : (
          items.map((row) => (
            <article key={row.id} className={mobileCardClass}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className={mobileFieldLabelClass}>SKU</p>
                  <p className="mt-0.5 break-words text-sm font-semibold text-gray-900 dark:text-gray-100">
                    {row.shopify_admin_url ? (
                      <a
                        href={row.shopify_admin_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1 text-primary-700 underline-offset-2 hover:underline dark:text-primary-300"
                        title="Open variant in Shopify Admin"
                      >
                        <span className="min-w-0 break-words">{row.sku || '—'}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      </a>
                    ) : (
                      row.sku || '—'
                    )}
                  </p>
                </div>
                {showActions ? (
                  <button
                    type="button"
                    onClick={(e) => openActionMenu(row, e)}
                    className="rounded p-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-700"
                    aria-label={`Actions for ${row.sku || 'item'}`}
                  >
                    <MoreVertical className="h-5 w-5 text-gray-600 dark:text-gray-400" />
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div>
                  <p className={mobileFieldLabelClass}>Brand</p>
                  <p className="mt-0.5 text-sm text-gray-800 dark:text-gray-200">{row.brand || '—'}</p>
                </div>
                <div>
                  <p className={mobileFieldLabelClass}>Barcode</p>
                  <p className="mt-0.5 text-sm text-gray-800 dark:text-gray-200">{row.barcode || '—'}</p>
                </div>
                <div>
                  <p className={mobileFieldLabelClass}>Received Quantity</p>
                  <p className="mt-0.5 text-sm text-gray-800 dark:text-gray-200">{row.received_quantity}</p>
                </div>
                <div>
                  <p className={mobileFieldLabelClass}>Shopify Qty</p>
                  <p className="mt-0.5 text-sm text-gray-800 dark:text-gray-200">
                    {row.shopify_quantity === null || row.shopify_quantity === undefined
                      ? '—'
                      : row.shopify_quantity}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className={mobileFieldLabelClass}>Shopify</p>
                  <div className="mt-0.5">
                    <ShopifyStatusBadge status={row.shopify_status} />
                  </div>
                </div>
              </div>
            </article>
          ))
        )}
        {listPaginationBar}
      </div>

      <div className={`hidden lg:block ${sizeChartListTableWrapperClass}`}>
        <div>
          <div className={`${sizeChartListTableScrollClass} relative`}>
            <table
              className="min-w-full divide-y divide-gray-200 dark:divide-gray-600"
              aria-busy={loading || refreshing}
            >
              <thead className="sticky top-0 z-[20] bg-gradient-to-r from-primary-700 to-primary-600 text-white">
                <tr>
                  <th
                    scope="col"
                    className={stickySkuHeaderClass}
                    style={{
                      left: 0,
                      minWidth: STR_STOCK_STICKY_SKU_WIDTH_PX,
                      width: STR_STOCK_STICKY_SKU_WIDTH_PX,
                      maxWidth: STR_STOCK_STICKY_SKU_WIDTH_PX,
                    }}
                  >
                    SKU
                  </th>
                  <th
                    scope="col"
                    className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap"
                  >
                    Brand
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap"
                    style={{
                      minWidth: STR_STOCK_BARCODE_WIDTH_PX,
                      width: STR_STOCK_BARCODE_WIDTH_PX,
                      maxWidth: STR_STOCK_BARCODE_WIDTH_PX,
                    }}
                  >
                    Barcode
                  </th>
                  <th
                    scope="col"
                    className="min-w-[9rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap"
                  >
                    Received Quantity
                  </th>
                  <th
                    scope="col"
                    className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap"
                    title="Shopify Available quantity synced on Verify Shopify"
                  >
                    Shopify Qty
                  </th>
                  <th
                    scope="col"
                    className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap"
                  >
                    Shopify
                  </th>
                  {showActions ? (
                    <th
                      scope="col"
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
                ) : totalCount === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      {hasListNarrowing
                        ? 'No STR stock items match your search or filters.'
                        : `No STR stock items yet.${allowEdit ? ' Click Add to create one.' : ''}`}
                    </td>
                  </tr>
                ) : (
                  items.map((row) => (
                    <tr key={row.id} className="group hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      <td
                        className={stickySkuCellClass}
                        style={{
                          left: 0,
                          minWidth: STR_STOCK_STICKY_SKU_WIDTH_PX,
                          width: STR_STOCK_STICKY_SKU_WIDTH_PX,
                          maxWidth: STR_STOCK_STICKY_SKU_WIDTH_PX,
                        }}
                        title={row.sku || undefined}
                      >
                        {row.shopify_admin_url ? (
                          <a
                            href={row.shopify_admin_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="relative z-10 inline-flex max-w-full items-center gap-1 truncate bg-inherit font-medium text-primary-700 hover:underline dark:text-primary-300"
                            title={`Open ${row.sku} in Shopify Admin`}
                          >
                            <span className="min-w-0 truncate">{row.sku || '—'}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden />
                          </a>
                        ) : (
                          <span className="relative z-10 block max-w-full truncate bg-inherit font-medium text-gray-900 dark:text-gray-100">
                            {row.sku || '—'}
                          </span>
                        )}
                      </td>
                      <td className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.brand || '—'}
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300"
                        style={{
                          minWidth: STR_STOCK_BARCODE_WIDTH_PX,
                          width: STR_STOCK_BARCODE_WIDTH_PX,
                          maxWidth: STR_STOCK_BARCODE_WIDTH_PX,
                        }}
                      >
                        {row.barcode || '—'}
                      </td>
                      <td className="min-w-[9rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.received_quantity}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.shopify_quantity === null || row.shopify_quantity === undefined
                          ? '—'
                          : row.shopify_quantity}
                      </td>
                      <td className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm">
                        <ShopifyStatusBadge status={row.shopify_status} />
                      </td>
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
                            aria-label={`Actions for ${row.sku || 'item'}`}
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

      {filterOpen && filterPos && typeof document !== 'undefined'
        ? createPortal(
            <div
              data-str-stock-filter-panel
              className="fixed z-[70] w-[260px] rounded-lg border border-gray-200 bg-white p-3 shadow-xl dark:border-gray-600 dark:bg-gray-800"
              style={{ top: filterPos.top, left: Math.max(8, filterPos.left) }}
            >
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-gray-900 dark:text-white">Filters</p>
                <button
                  type="button"
                  className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-300"
                  onClick={() => {
                    setFilters(EMPTY_FILTERS)
                    closeFilterPanel()
                  }}
                >
                  Clear
                </button>
              </div>
              <label htmlFor="str-stock-shopify-status" className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
                Shopify status
              </label>
              <select
                id="str-stock-shopify-status"
                value={filters.shopifyStatus}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    shopifyStatus: e.target.value as ShopifyStatusFilter,
                  }))
                }
                className={filterSelectClass}
              >
                <option value="all">All</option>
                <option value="on_shopify">On Shopify</option>
                <option value="not_on_shopify">Not on Shopify</option>
                <option value="brand_mismatch">Brand mismatch</option>
                <option value="no_sku">No SKU</option>
                <option value="unchecked">Not checked</option>
              </select>
              <label
                htmlFor="str-stock-brand"
                className="mb-1 mt-3 block text-xs font-medium text-gray-600 dark:text-gray-400"
              >
                Brand
              </label>
              <select
                id="str-stock-brand"
                value={filters.brand}
                onChange={(e) => setFilters((prev) => ({ ...prev, brand: e.target.value }))}
                className={filterSelectClass}
              >
                <option value="">All brands</option>
                {(filters.brand && !brandOptions.includes(filters.brand)
                  ? [filters.brand, ...brandOptions]
                  : brandOptions
                ).map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>,
            document.body
          )
        : null}

      {actionRow && actionDropdownPos && typeof document !== 'undefined'
        ? createPortal(
            <div
              role="menu"
              className="fixed z-[80] w-44 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              style={{ left: actionDropdownPos.left, top: actionDropdownPos.top }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              {allowEdit ? (
                <button
                  type="button"
                  role="menuitem"
                  className={actionsMenuItemClass}
                  onClick={() => openEdit(actionRow)}
                >
                  <Pencil className="h-4 w-4 shrink-0" aria-hidden />
                  Edit
                </button>
              ) : null}
              {allowEdit ? (
                <button
                  type="button"
                  role="menuitem"
                  className={actionsMenuItemClass}
                  disabled={shopifyToolbarBusy}
                  onClick={() => {
                    closeActionDropdown()
                    void verifyShopify([actionRow.id])
                  }}
                >
                  <RefreshCw className="h-4 w-4 shrink-0" aria-hidden />
                  Verify
                </button>
              ) : null}
              {allowEdit ? (
                <button
                  type="button"
                  role="menuitem"
                  className={actionsMenuItemClass}
                  disabled={pushStockDisabled || !actionRow.shopify_checked_at}
                  title={
                    actionRow.shopify_checked_at
                      ? 'Adds Received Quantity onto Shopify Available'
                      : 'Verify this row first'
                  }
                  onClick={() => {
                    closeActionDropdown()
                    void pushStock(actionRow.brand, [actionRow.id])
                  }}
                >
                  <UploadCloud className="h-4 w-4 shrink-0" aria-hidden />
                  Push Stock
                </button>
              ) : null}
              {allowDelete ? (
                <button
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  onClick={() => {
                    closeActionDropdown()
                    setDeleteTarget(actionRow)
                  }}
                >
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
                  Delete
                </button>
              ) : null}
            </div>,
            document.body
          )
        : null}

      <StrStockEntryForm
        open={formOpen}
        editing={editing}
        submitting={submitting}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />

      {bulkDeleteOpen ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete STR stock items?"
              onClose={() => !submitting && setBulkDeleteOpen(false)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {hasListNarrowing ? (
                  <>
                    This will permanently delete{' '}
                    <strong className="text-gray-900 dark:text-white">{totalCount}</strong> STR stock{' '}
                    {totalCount === 1 ? 'item' : 'items'} matching your current search or filters.
                  </>
                ) : (
                  <>
                    This will permanently delete{' '}
                    <strong className="text-gray-900 dark:text-white">{totalCount}</strong> STR stock{' '}
                    {totalCount === 1 ? 'item' : 'items'}.
                  </>
                )}
              </p>
              {formError ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{formError}</p> : null}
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
                {submitting ? 'Deleting…' : `Delete ${totalCount}`}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete STR stock item?"
              subtitle={deleteTarget.sku}
              onClose={() => !submitting && setDeleteTarget(null)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                This will permanently remove{' '}
                <strong className="text-gray-900 dark:text-white">{deleteTarget.sku || 'this item'}</strong> from STR
                stock.
              </p>
              {formError ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{formError}</p> : null}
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
              <button
                type="button"
                disabled={submitting}
                onClick={() => void confirmDelete()}
                className={formModalDangerButtonClass}
              >
                {submitting ? 'Deleting…' : 'Delete'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}

      {typeof document !== 'undefined' && message
        ? createPortal(
            <div
              className="fixed bottom-4 left-4 z-[200] flex max-w-md items-start gap-3 rounded-lg border border-emerald-400 bg-emerald-100 px-4 py-3 text-sm font-medium leading-relaxed text-emerald-950 shadow-lg dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100"
              role="status"
              aria-live="polite"
            >
              <p className="min-w-0 flex-1">{message}</p>
              <button
                type="button"
                onClick={() => setMessage(null)}
                className="shrink-0 rounded p-0.5 text-emerald-800 hover:bg-emerald-200/80 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:text-emerald-200 dark:hover:bg-emerald-900"
                aria-label="Dismiss message"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>,
            document.body
          )
        : null}

      <PosBrandPickModal
        open={pushBrandPickOpen}
        title="Push Stock"
        description="Select the Brand to push. Only STR items with that Brand have Received Quantity added on the matching connected Shopify store."
        disabled={shopifyToolbarBusy}
        onClose={() => {
          if (!shopifyToolbarBusy) setPushBrandPickOpen(false)
        }}
        onPick={(brand) => {
          setPushBrandPickOpen(false)
          void pushStock(brand)
        }}
      />
    </div>
  )
}
