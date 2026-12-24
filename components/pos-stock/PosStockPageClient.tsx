'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Columns2, DollarSign, Download, Filter, Loader2, MoreHorizontal, MoreVertical, Pencil, Plus, RefreshCw, ScanBarcode, Trash2, Upload, UploadCloud } from 'lucide-react'
import { ShipmentsSearchField } from '@/components/ShipmentsSearchField'
import PosStockEntryForm from '@/components/pos-stock/PosStockEntryForm'
import PosStockImportModal from '@/components/pos-stock/PosStockImportModal'
import PosBrandPickModal from '@/components/pos-stock/PosBrandPickModal'
import PosStockNameVariantsModal from '@/components/pos-stock/PosStockNameVariantsModal'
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
  DEFAULT_POS_STOCK_LIST_PAGE_SIZE,
  deletePosStockItem,
  deletePosStockItems,
  fetchPosStockListPage,
  fetchPosStockMatchingIds,
  fetchPosStockMatchingRows,
  formatPosStockDiscount,
  formatPosStockPrice,
  POS_STOCK_SEARCH_DEBOUNCE_MS,
  updatePosStockItem,
  type PosStockInput,
  type PosStockItem,
} from '@/lib/posStock'
import { readPosStockImportSheet, type PosStockImportSheet } from '@/lib/posStockImport'
import { downloadPosStockCsv } from '@/lib/posStockExport'
import { fetchSizeChartBrandCatalog } from '@/lib/sizeChartBrandOptions'
import {
  formatPosStockShopifyStatus,
  pushBarcodeToShopify,
  pushNetQtyToShopify,
  pushPricesToShopify,
  verifyPosStockWithShopify,
  type PushVariantDetailsFields,
} from '@/lib/posStockShopify'
import { ShopifyStatusBadge } from '@/components/shopifyStatusBadge'
import PosStockColumnHeaderMenu from '@/components/pos-stock/PosStockColumnHeaderMenu'
import {
  countHiddenPosStockColumns,
  getDefaultVisiblePosStockColumns,
  getPosStockColumnPickerColumnCount,
  getPosStockNetQty,
  POS_STOCK_COLUMN_PICKER_ROWS_PER_COLUMN,
  POS_STOCK_TABLE_COLUMNS,
  type PosStockColumnFilters,
  type PosStockColumnKey,
  type PosStockColumnSort,
} from '@/lib/posStockTableColumns'
import {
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

const posStockActionsMenuItemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-200 dark:hover:bg-gray-700/50'

const posStockActionsMenuDangerItemClass =
  'flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40'

const mobileCardClass =
  'rounded-xl border border-gray-200 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800'

const mobileFieldLabelClass =
  'text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400'

type ShopifyStatusFilter = 'all' | 'on_shopify' | 'not_on_shopify' | 'brand_mismatch' | 'no_sku' | 'unchecked'

type PosStockListFilters = {
  shopifyStatus: ShopifyStatusFilter
  hideZeroQuantity: boolean
  hideZeroShopifyOnHand: boolean
  hideZeroShopifyAvailable: boolean
  hideZeroShopifyCommitted: boolean
  hideZeroNetQty: boolean
  notListedOnAnyWebsite: boolean
  stuff: string
  category: string
  brand: string
}

const EMPTY_POS_STOCK_FILTERS: PosStockListFilters = {
  shopifyStatus: 'all',
  hideZeroQuantity: false,
  hideZeroShopifyOnHand: false,
  hideZeroShopifyAvailable: false,
  hideZeroShopifyCommitted: false,
  hideZeroNetQty: false,
  notListedOnAnyWebsite: false,
  stuff: '',
  category: '',
  brand: '',
}

const POS_STOCK_ZERO_HIDE_FILTERS = [
  { key: 'hideZeroQuantity', label: 'Hide zero quantity' },
  { key: 'hideZeroShopifyOnHand', label: 'Hide zero Shopify on Hand' },
  { key: 'hideZeroShopifyAvailable', label: 'Hide zero Shopify Available' },
  { key: 'hideZeroShopifyCommitted', label: 'Hide zero Shopify Committed' },
  { key: 'hideZeroNetQty', label: 'Hide zero Net Qty' },
] as const satisfies ReadonlyArray<{ key: keyof PosStockListFilters; label: string }>

const posStockFilterSelectClass =
  'box-border h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const posStockFilterButtonClass =
  'relative inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600'

const POS_STOCK_SHOPIFY_STATUS_FILTERS = new Set<ShopifyStatusFilter>([
  'all',
  'on_shopify',
  'not_on_shopify',
  'brand_mismatch',
  'no_sku',
  'unchecked',
])

function posStockFiltersFromSearchParams(params: { get: (key: string) => string | null }): PosStockListFilters {
  const shopifyRaw = String(params.get('shopifyStatus') ?? 'all') as ShopifyStatusFilter
  return {
    ...EMPTY_POS_STOCK_FILTERS,
    shopifyStatus: POS_STOCK_SHOPIFY_STATUS_FILTERS.has(shopifyRaw) ? shopifyRaw : 'all',
    hideZeroQuantity: params.get('hideZeroQuantity') === '1',
    notListedOnAnyWebsite: params.get('notListedOnAnyWebsite') === '1',
    stuff: String(params.get('stuff') ?? '').trim(),
    category: String(params.get('category') ?? '').trim(),
    brand: String(params.get('brand') ?? '').trim(),
  }
}

function countActivePosStockFilters(filters: PosStockListFilters): number {
  let count = 0
  if (filters.shopifyStatus !== 'all') count += 1
  if (filters.notListedOnAnyWebsite) count += 1
  if (filters.stuff) count += 1
  if (filters.category) count += 1
  if (filters.brand) count += 1
  for (const option of POS_STOCK_ZERO_HIDE_FILTERS) {
    if (filters[option.key]) count += 1
  }
  return count
}

type PosStockFilterFieldsProps = {
  filters: PosStockListFilters
  setFilters: React.Dispatch<React.SetStateAction<PosStockListFilters>>
  brandOptions: string[]
  idSuffix?: string
  onFilterChange?: () => void
}

function PosStockFilterFields({
  filters,
  setFilters,
  brandOptions,
  idSuffix = '',
  onFilterChange,
}: PosStockFilterFieldsProps) {
  const brands =
    filters.brand && !brandOptions.includes(filters.brand) ? [filters.brand, ...brandOptions] : brandOptions
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`pos-stock-shopify-status${idSuffix}`} className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
          Shopify status
        </label>
        <select
          id={`pos-stock-shopify-status${idSuffix}`}
          value={filters.shopifyStatus}
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, shopifyStatus: e.target.value as ShopifyStatusFilter }))
            onFilterChange?.()
          }}
          className={posStockFilterSelectClass}
        >
          <option value="all">All</option>
          <option value="on_shopify">On Shopify</option>
          <option value="not_on_shopify">Not on Shopify</option>
          <option value="brand_mismatch">Brand mismatch</option>
          <option value="no_sku">No SKU</option>
          <option value="unchecked">Not checked</option>
        </select>
      </div>
      <div>
        <label htmlFor={`pos-stock-brand${idSuffix}`} className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
          Brand
        </label>
        <select
          id={`pos-stock-brand${idSuffix}`}
          value={filters.brand}
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, brand: e.target.value }))
            onFilterChange?.()
          }}
          className={posStockFilterSelectClass}
        >
          <option value="">All brands</option>
          {brands.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`pos-stock-stuff${idSuffix}`} className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
          Stuff
        </label>
        <input
          id={`pos-stock-stuff${idSuffix}`}
          type="text"
          value={filters.stuff === '__empty__' ? '' : filters.stuff}
          placeholder={filters.stuff === '__empty__' ? 'Unassigned' : 'Any stuff'}
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, stuff: e.target.value }))
            onFilterChange?.()
          }}
          className={posStockFilterSelectClass}
        />
      </div>
      <div>
        <label htmlFor={`pos-stock-category${idSuffix}`} className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
          Category
        </label>
        <input
          id={`pos-stock-category${idSuffix}`}
          type="text"
          value={filters.category === '__empty__' ? '' : filters.category}
          placeholder={filters.category === '__empty__' ? 'Unassigned' : 'Any category'}
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, category: e.target.value }))
            onFilterChange?.()
          }}
          className={posStockFilterSelectClass}
        />
      </div>
      <div className="space-y-2">
        <label
          htmlFor={`pos-stock-not-listed${idSuffix}`}
          className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/50"
        >
          <input
            id={`pos-stock-not-listed${idSuffix}`}
            type="checkbox"
            checked={filters.notListedOnAnyWebsite}
            onChange={(e) => {
              setFilters((prev) => ({ ...prev, notListedOnAnyWebsite: e.target.checked }))
              onFilterChange?.()
            }}
            className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-700"
          />
          <span>Not listed on any website</span>
        </label>
        {POS_STOCK_ZERO_HIDE_FILTERS.map((option) => {
          const inputId = `pos-stock-${option.key}${idSuffix}`
          return (
            <label
              key={option.key}
              htmlFor={inputId}
              className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/50"
            >
              <input
                id={inputId}
                type="checkbox"
                checked={filters[option.key]}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, [option.key]: e.target.checked }))
                  onFilterChange?.()
                }}
                className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-700"
              />
              <span>{option.label}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

type PosStockColumnPickerProps = {
  visibleColumns: Set<PosStockColumnKey>
  onToggle: (key: PosStockColumnKey) => void
  onReset: () => void
  idSuffix?: string
}

function PosStockColumnPicker({ visibleColumns, onToggle, onReset, idSuffix = '' }: PosStockColumnPickerProps) {
  const hiddenCount = countHiddenPosStockColumns(visibleColumns)
  return (
    <div className="space-y-3">
      {hiddenCount > 0 ? (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
          >
            Reset to default
          </button>
        </div>
      ) : null}
      <div
        className="grid grid-flow-col gap-x-5 gap-y-1"
        style={{ gridTemplateRows: `repeat(${POS_STOCK_COLUMN_PICKER_ROWS_PER_COLUMN}, auto)` }}
      >
        {POS_STOCK_TABLE_COLUMNS.map((column) => {
          const inputId = `pos-stock-column-${column.key}${idSuffix}`
          return (
            <label
              key={column.key}
              htmlFor={inputId}
              className={`flex items-center gap-2 whitespace-nowrap rounded-md px-1 py-1 text-sm ${
                column.key === 'name' ? 'cursor-default text-gray-500 dark:text-gray-400' : 'cursor-pointer text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/50'
              }`}
            >
              <input
                id={inputId}
                type="checkbox"
                checked={visibleColumns.has(column.key)}
                disabled={column.key === 'name'}
                onChange={() => onToggle(column.key)}
                className="h-4 w-4 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-500 dark:bg-gray-700"
              />
              <span>{column.label}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

export default function PosStockPageClient() {
  const { canEdit, canDelete } = useAuth()
  const searchParams = useSearchParams()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)

  const [items, setItems] = useState<PosStockItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [listRefreshKey, setListRefreshKey] = useState(0)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<PosStockItem | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PosStockItem | null>(null)
  const [nameVariantsTarget, setNameVariantsTarget] = useState<string | null>(null)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importSheet, setImportSheet] = useState<PosStockImportSheet | null>(null)
  const [importFileName, setImportFileName] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null)

  const importFileInputRef = useRef<HTMLInputElement>(null)
  const actionsButtonRef = useRef<HTMLButtonElement>(null)
  const actionsMenuRef = useRef<HTMLDivElement>(null)

  const [searchNeedle, setSearchNeedle] = useState('')
  const [filters, setFilters] = useState<PosStockListFilters>(() => posStockFiltersFromSearchParams(searchParams))
  const [brandOptions, setBrandOptions] = useState<string[]>([])
  const searchParamKey = searchParams.toString()

  useEffect(() => {
    setFilters(posStockFiltersFromSearchParams(searchParams))
  }, [searchParamKey, searchParams])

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
  const [filterOpen, setFilterOpen] = useState(false)
  const [filterPos, setFilterPos] = useState<{ top: number; left: number } | null>(null)
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [columnsPos, setColumnsPos] = useState<{ top: number; left: number } | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportPos, setExportPos] = useState<{ top: number; left: number } | null>(null)
  const [visibleColumns, setVisibleColumns] = useState<Set<PosStockColumnKey>>(getDefaultVisiblePosStockColumns)
  const [columnFilters, setColumnFilters] = useState<PosStockColumnFilters>({})
  const [columnSort, setColumnSort] = useState<PosStockColumnSort | null>(null)
  const [openColumnMenuKey, setOpenColumnMenuKey] = useState<PosStockColumnKey | null>(null)
  const [columnMenuPos, setColumnMenuPos] = useState<{ top: number; left: number } | null>(null)
  const [verifyingShopify, setVerifyingShopify] = useState(false)
  const [pushingNetQty, setPushingNetQty] = useState(false)
  const [pushingBarcode, setPushingBarcode] = useState(false)
  const [pushingPrices, setPushingPrices] = useState(false)
  const [syncingShopifyRowId, setSyncingShopifyRowId] = useState<string | null>(null)
  const [pushingNetQtyRowId, setPushingNetQtyRowId] = useState<string | null>(null)
  const [pushingVariantRow, setPushingVariantRow] = useState<{
    id: string
    fields: Exclude<PushVariantDetailsFields, 'all'>
  } | null>(null)
  const [shopifyVerifyMessage, setShopifyVerifyMessage] = useState<string | null>(null)
  const [pushBrandAction, setPushBrandAction] = useState<'net-qty' | 'barcode' | 'prices' | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [listPageSize, setListPageSize] = useState(DEFAULT_POS_STOCK_LIST_PAGE_SIZE)

  const [actionRowId, setActionRowId] = useState<string | null>(null)
  const [actionDropdownPos, setActionDropdownPos] = useState<{ top: number; left: number } | null>(null)

  const reload = useCallback((options?: { silent?: boolean }) => {
    if (options?.silent && items.length > 0) setRefreshing(true)
    setListRefreshKey((n) => n + 1)
  }, [items.length])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchNeedle.trim())
    }, POS_STOCK_SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchNeedle])

  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearch, filters, columnFilters, columnSort, listPageSize])

  useEffect(() => {
    const ac = new AbortController()
    const hasRows = items.length > 0
    if (!hasRows) setLoading(true)
    else setRefreshing(true)
    setLoadError(null)

    ;(async () => {
      try {
        const result = await fetchPosStockListPage({
          page: currentPage,
          pageSize: listPageSize,
          search: debouncedSearch,
          filters: {
            shopifyStatus: filters.shopifyStatus,
            hideZeroQuantity: filters.hideZeroQuantity,
            hideZeroShopifyOnHand: filters.hideZeroShopifyOnHand,
            hideZeroShopifyAvailable: filters.hideZeroShopifyAvailable,
            hideZeroShopifyCommitted: filters.hideZeroShopifyCommitted,
            hideZeroNetQty: filters.hideZeroNetQty,
            notListedOnAnyWebsite: filters.notListedOnAnyWebsite,
            stuff: filters.stuff,
            category: filters.category,
            brand: filters.brand,
          },
          columnFilters: columnFilters as Record<string, string>,
          sort: columnSort,
          signal: ac.signal,
        })
        if (ac.signal.aborted) return
        setItems(result.rows)
        setTotalCount(result.totalCount)
      } catch (err) {
        if (ac.signal.aborted) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof Error && err.name === 'AbortError') return
        setLoadError(err instanceof Error ? err.message : 'Failed to load POS stock.')
      } finally {
        if (!ac.signal.aborted) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    })()

    return () => ac.abort()
    // items.length intentionally omitted — only gate spinner, not refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentPage,
    listPageSize,
    debouncedSearch,
    filters,
    columnFilters,
    columnSort,
    listRefreshKey,
  ])

  const listQueryBase = useMemo(
    () => ({
      search: debouncedSearch,
      filters: {
        shopifyStatus: filters.shopifyStatus,
        hideZeroQuantity: filters.hideZeroQuantity,
        hideZeroShopifyOnHand: filters.hideZeroShopifyOnHand,
        hideZeroShopifyAvailable: filters.hideZeroShopifyAvailable,
        hideZeroShopifyCommitted: filters.hideZeroShopifyCommitted,
        hideZeroNetQty: filters.hideZeroNetQty,
        notListedOnAnyWebsite: filters.notListedOnAnyWebsite,
        stuff: filters.stuff,
        category: filters.category,
        brand: filters.brand,
      },
      columnFilters: columnFilters as Record<string, string>,
      sort: columnSort,
    }),
    [debouncedSearch, filters, columnFilters, columnSort]
  )

  const applyShopifyStatusUpdates = useCallback(
    (updates: Array<{
      id: string
      shopify_status: string
      shopify_quantity: number | null
      shopify_available_quantity: number | null
      shopify_committed_quantity: number | null
      shopify_checked_at: string
    }>) => {
      if (updates.length === 0) return
      const byId = new Map(updates.map((update) => [update.id, update]))
      setItems((prev) =>
        prev.map((item) => {
          const patch = byId.get(item.id)
          if (!patch) return item
          return {
            ...item,
            shopify_status: patch.shopify_status,
            shopify_quantity: patch.shopify_quantity,
            shopify_available_quantity: patch.shopify_available_quantity,
            shopify_committed_quantity: patch.shopify_committed_quantity,
            shopify_checked_at: patch.shopify_checked_at,
          }
        })
      )
    },
    []
  )

  const applyShopifyAvailableUpdates = useCallback(
    (updates: Array<{ id: string; shopify_available_quantity: number; shopify_checked_at: string }>) => {
      if (updates.length === 0) return
      const byId = new Map(updates.map((update) => [update.id, update]))
      setItems((prev) =>
        prev.map((item) => {
          const patch = byId.get(item.id)
          if (!patch) return item
          return {
            ...item,
            shopify_available_quantity: patch.shopify_available_quantity,
            shopify_checked_at: patch.shopify_checked_at,
          }
        })
      )
    },
    []
  )

  const handleSearchNeedleChange = useCallback((needle: string) => {
    setSearchNeedle(needle)
    setCurrentPage(1)
  }, [])

  const handleFilterChange = useCallback(() => {
    setCurrentPage(1)
  }, [])

  const closeFilterPanel = useCallback(() => {
    setFilterOpen(false)
    setFilterPos(null)
  }, [])

  const closeActionsMenu = useCallback(() => {
    setActionsMenuOpen(false)
  }, [])

  const closeColumnsPanel = useCallback(() => {
    setColumnsOpen(false)
    setColumnsPos(null)
  }, [])

  const closeExportPanel = useCallback(() => {
    setExportOpen(false)
    setExportPos(null)
  }, [])

  const openFilterPanel = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (filterOpen) {
        closeFilterPanel()
        return
      }
      closeActionsMenu()
      closeColumnsPanel()
      closeExportPanel()
      const rect = e.currentTarget.getBoundingClientRect()
      const panelWidth = 288
      const left = Math.max(8, Math.min(rect.right - panelWidth, window.innerWidth - panelWidth - 8))
      setFilterPos({
        top: rect.bottom + 8,
        left,
      })
      setFilterOpen(true)
    },
    [closeActionsMenu, closeColumnsPanel, closeExportPanel, closeFilterPanel, filterOpen]
  )

  const toggleActionsMenu = useCallback(() => {
    setActionsMenuOpen((prev) => {
      const next = !prev
      if (next) {
        closeFilterPanel()
        closeColumnsPanel()
        closeExportPanel()
      }
      return next
    })
  }, [closeColumnsPanel, closeExportPanel, closeFilterPanel])

  const openColumnsPanelFromAnchor = useCallback(
    (anchor: HTMLElement) => {
      if (columnsOpen) {
        closeColumnsPanel()
        return
      }
      closeActionsMenu()
      closeFilterPanel()
      closeExportPanel()
      const rect = anchor.getBoundingClientRect()
      const columnCount = getPosStockColumnPickerColumnCount()
      const panelWidth = Math.min(columnCount * 168 + 32, window.innerWidth - 16)
      const panelHeight = POS_STOCK_COLUMN_PICKER_ROWS_PER_COLUMN * 32 + 72
      const left = Math.max(8, Math.min(rect.right - panelWidth, window.innerWidth - panelWidth - 8))
      let top = rect.bottom + 8
      if (top + panelHeight > window.innerHeight - 8) {
        top = Math.max(8, rect.top - panelHeight - 8)
      }
      setColumnsPos({
        top,
        left,
      })
      setColumnsOpen(true)
    },
    [closeActionsMenu, closeColumnsPanel, closeExportPanel, closeFilterPanel, columnsOpen]
  )

  const openExportPanelFromAnchor = useCallback(
    (anchor: HTMLElement) => {
      if (exportOpen) {
        closeExportPanel()
        return
      }
      closeActionsMenu()
      closeFilterPanel()
      closeColumnsPanel()
      setOpenColumnMenuKey(null)
      setColumnMenuPos(null)
      const rect = anchor.getBoundingClientRect()
      const panelWidth = 256
      const left = Math.max(8, Math.min(rect.right - panelWidth, window.innerWidth - panelWidth - 8))
      setExportPos({
        top: rect.bottom + 8,
        left,
      })
      setExportOpen(true)
    },
    [closeActionsMenu, closeColumnsPanel, closeExportPanel, closeFilterPanel, exportOpen]
  )

  const toggleVisibleColumn = useCallback((key: PosStockColumnKey) => {
    if (key === 'name') return
    setVisibleColumns((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }, [])

  const resetVisibleColumns = useCallback(() => {
    setVisibleColumns(getDefaultVisiblePosStockColumns())
  }, [])

  const closeColumnMenu = useCallback(() => {
    setOpenColumnMenuKey(null)
    setColumnMenuPos(null)
  }, [])

  const openColumnMenu = useCallback(
    (key: PosStockColumnKey, event: React.MouseEvent<HTMLButtonElement>) => {
      if (openColumnMenuKey === key) {
        closeColumnMenu()
        return
      }
      closeActionsMenu()
      closeFilterPanel()
      closeColumnsPanel()
      closeExportPanel()
      const rect = event.currentTarget.getBoundingClientRect()
      const panelWidth = 240
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8))
      setColumnMenuPos({ top: rect.bottom + 4, left })
      setOpenColumnMenuKey(key)
    },
    [closeActionsMenu, closeColumnMenu, closeColumnsPanel, closeExportPanel, closeFilterPanel, openColumnMenuKey]
  )

  const handleColumnFilterChange = useCallback(
    (key: PosStockColumnKey, value: string) => {
      setColumnFilters((prev) => ({ ...prev, [key]: value }))
      setCurrentPage(1)
    },
    []
  )

  const handleColumnSort = useCallback((key: PosStockColumnKey, direction: 'asc' | 'desc') => {
    setColumnSort({ key, direction })
    setCurrentPage(1)
    setOpenColumnMenuKey(null)
    setColumnMenuPos(null)
  }, [])

  const clearColumnFilter = useCallback((key: PosStockColumnKey) => {
    setColumnFilters((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
    setColumnSort((prev) => (prev?.key === key ? null : prev))
    setCurrentPage(1)
    setOpenColumnMenuKey(null)
    setColumnMenuPos(null)
  }, [])

  const visibleColumnList = useMemo(
    () => POS_STOCK_TABLE_COLUMNS.filter((column) => visibleColumns.has(column.key)),
    [visibleColumns]
  )

  const hiddenColumnCount = countHiddenPosStockColumns(visibleColumns)

  // Server already applied search / filters / sort — `items` is the current page only.
  const filteredItems = items
  const paginatedItems = items

  const handleExportFiltered = useCallback(async () => {
    closeExportPanel()
    setRefreshing(true)
    setFormError(null)
    try {
      const rows = await fetchPosStockMatchingRows(listQueryBase)
      downloadPosStockCsv(rows, 'pos-stock-filtered.csv')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to export filtered stock.')
    } finally {
      setRefreshing(false)
    }
  }, [closeExportPanel, listQueryBase])

  const handleExportAll = useCallback(async () => {
    closeExportPanel()
    setRefreshing(true)
    setFormError(null)
    try {
      const rows = await fetchPosStockMatchingRows({ search: '', filters: {}, columnFilters: {}, sort: null })
      downloadPosStockCsv(rows, 'pos-stock-all.csv')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to export stock.')
    } finally {
      setRefreshing(false)
    }
  }, [closeExportPanel])

  const activeFilterCount = countActivePosStockFilters(filters)
  const hasActiveSearch = Boolean(debouncedSearch.trim())
  const hasActiveColumnFilters = Object.values(columnFilters).some((value) => String(value ?? '').trim())
  const hasListNarrowing = hasActiveSearch || activeFilterCount > 0 || hasActiveColumnFilters || Boolean(columnSort)

  const totalItems = totalCount
  const totalPages = Math.max(1, Math.ceil(totalItems / listPageSize) || 1)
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
    (row: PosStockItem, e: React.MouseEvent<HTMLButtonElement>) => {
      if (actionRowId === row.id) {
        closeActionDropdown()
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      let menuItems = 0
      if (allowEdit) menuItems += 2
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
        const saved = await updatePosStockItem(editing.id, values)
        setItems((prev) => prev.map((row) => (row.id === saved.id ? saved : row)))
      } else {
        await createPosStockItem(values)
        setCurrentPage(1)
        reload({ silent: true })
      }
      setFormOpen(false)
      setEditing(null)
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
      reload({ silent: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete stock item.')
    } finally {
      setSubmitting(false)
    }
  }

  const confirmBulkDelete = async () => {
    setSubmitting(true)
    setFormError(null)
    try {
      const ids = await fetchPosStockMatchingIds(listQueryBase)
      if (ids.length === 0) {
        setBulkDeleteOpen(false)
        return
      }
      await deletePosStockItems(ids)
      setBulkDeleteOpen(false)
      setCurrentPage(1)
      reload({ silent: true })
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
      reload({ silent: true })
      const parts = [
        `${result.inserted.toLocaleString()} created`,
        `${result.updated.toLocaleString()} updated`,
      ]
      if (result.skipped > 0) {
        parts.push(`${result.skipped.toLocaleString()} skipped`)
      }
      setShopifyVerifyMessage(`Import complete: ${parts.join(', ')}.`)
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import stock items.')
    } finally {
      setSubmitting(false)
      setImportProgress(null)
    }
  }

  const unmatchedBrandMessage = (row: PosStockItem) =>
    `Brand "${row.brand || '—'}" does not uniquely match a connected Shopify store.`

  const syncShopifyRow = async (row: PosStockItem) => {
    setSyncingShopifyRowId(row.id)
    setShopifyVerifyMessage(null)
    setFormError(null)
    try {
      const result = await verifyPosStockWithShopify({ ids: [row.id] })
      applyShopifyStatusUpdates(result.updates ?? [])
      const update = result.updates?.find((entry) => entry.id === row.id)
      if (!update) {
        setFormError(`Could not sync ${row.name}: ${unmatchedBrandMessage(row)}`)
        return
      }
      const statusLabel = formatPosStockShopifyStatus(update?.shopify_status).label
      const onHand =
        update?.shopify_quantity === null || update?.shopify_quantity === undefined
          ? '—'
          : update.shopify_quantity.toLocaleString()
      const available =
        update?.shopify_available_quantity === null || update?.shopify_available_quantity === undefined
          ? '—'
          : update.shopify_available_quantity.toLocaleString()
      const committed =
        update?.shopify_committed_quantity === null || update?.shopify_committed_quantity === undefined
          ? '—'
          : update.shopify_committed_quantity.toLocaleString()
      setShopifyVerifyMessage(
        `Synced ${row.name} — On Hand: ${onHand}, Available: ${available}, Committed: ${committed}, Status: ${statusLabel}.`
      )
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Shopify sync failed.')
    } finally {
      setSyncingShopifyRowId(null)
    }
  }

  const pushNetQtyRow = async (row: PosStockItem) => {
    setPushingNetQtyRowId(row.id)
    setShopifyVerifyMessage(null)
    setFormError(null)
    try {
      const result = await pushNetQtyToShopify({ ids: [row.id] })
      applyShopifyAvailableUpdates(result.updates ?? [])
      const update = result.updates?.find((entry) => entry.id === row.id)
      if (result.updated > 0 && update) {
        setShopifyVerifyMessage(
          `Set Shopify Available for ${row.name} to ${update.shopify_available_quantity.toLocaleString()} (Net Qty).`
        )
      } else {
        const reasons = [
          result.skippedNoSku > 0 ? 'no SKU' : '',
          result.skippedNotOnShopify > 0 ? 'not on Shopify' : '',
          (result.skippedUnmatchedBrand ?? 0) > 0 ? unmatchedBrandMessage(row) : '',
        ].filter(Boolean)
        setFormError(`Could not push Net Qty for ${row.name}${reasons.length > 0 ? `: ${reasons.join(', ')}` : '.'}`)
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to push Net Qty to Shopify.')
    } finally {
      setPushingNetQtyRowId(null)
    }
  }

  const pushVariantFieldsRow = async (row: PosStockItem, fields: Exclude<PushVariantDetailsFields, 'all'>) => {
    setPushingVariantRow({ id: row.id, fields })
    setShopifyVerifyMessage(null)
    setFormError(null)
    try {
      const result =
        fields === 'barcode' ? await pushBarcodeToShopify({ ids: [row.id] }) : await pushPricesToShopify({ ids: [row.id] })
      if (result.updated > 0) {
        setShopifyVerifyMessage(
          fields === 'barcode'
            ? `Pushed barcode for ${row.name} — ${row.barcode || '—'}.`
            : `Pushed prices for ${row.name} — Compare at: ${formatPosStockPrice(row.base_price)}, Price: ${formatPosStockPrice(row.sale_price)}.`
        )
      } else {
        const reasons = [
          result.skippedNoSku > 0 ? 'no SKU' : '',
          result.skippedNoData > 0 ? (fields === 'barcode' ? 'no barcode' : 'no price data') : '',
          result.skippedNotOnShopify > 0 ? 'not on Shopify' : '',
          (result.skippedUnmatchedBrand ?? 0) > 0 ? unmatchedBrandMessage(row) : '',
        ].filter(Boolean)
        setFormError(
          `Could not push ${fields === 'barcode' ? 'barcode' : 'prices'} for ${row.name}${
            reasons.length > 0 ? `: ${reasons.join(', ')}` : '.'
          }`
        )
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : fields === 'barcode'
            ? 'Failed to push barcode to Shopify.'
            : 'Failed to push prices to Shopify.'
      )
    } finally {
      setPushingVariantRow(null)
    }
  }

  const resolveBulkTargetIds = async (): Promise<{ ids?: string[]; empty: boolean }> => {
    if (totalCount === 0) return { empty: true }
    if (!hasListNarrowing) return { empty: false }
    const ids = await fetchPosStockMatchingIds(listQueryBase)
    return { ids, empty: ids.length === 0 }
  }

  const verifyShopify = async () => {
    setVerifyingShopify(true)
    setShopifyVerifyMessage(null)
    setFormError(null)
    try {
      const target = await resolveBulkTargetIds()
      if (target.empty) return
      const result = await verifyPosStockWithShopify({ ...(target.ids ? { ids: target.ids } : {}) })
      applyShopifyStatusUpdates(result.updates ?? [])
      reload({ silent: true })
      const statusParts = [
        `On Shopify: ${result.onShopify.toLocaleString()}`,
        result.draftOnShopify > 0 ? `Draft: ${result.draftOnShopify.toLocaleString()}` : '',
        result.archivedOnShopify > 0 ? `Archived: ${result.archivedOnShopify.toLocaleString()}` : '',
        `Not on Shopify: ${result.notOnShopify.toLocaleString()}`,
        result.brandMismatch > 0 ? `Brand mismatch: ${result.brandMismatch.toLocaleString()}` : '',
        `No SKU: ${result.noSku.toLocaleString()}`,
        result.skippedUnmatchedBrand > 0
          ? `Skipped unmatched Brand: ${result.skippedUnmatchedBrand.toLocaleString()}`
          : '',
      ].filter(Boolean)
      const storeNote = result.storeName ? ` on ${result.storeName}` : ''
      setShopifyVerifyMessage(
        `Verified ${result.checked.toLocaleString()} item(s) by Brand${storeNote} against ${result.shopifySkuCount.toLocaleString()} Shopify SKUs (Active + Draft + Archived) — ${statusParts.join(', ')}.`
      )
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Shopify verification failed.')
    } finally {
      setVerifyingShopify(false)
    }
  }

  const pushNetQtyToShopifyBulk = async (brand: string) => {
    setPushingNetQty(true)
    setShopifyVerifyMessage(null)
    setFormError(null)
    try {
      const target = await resolveBulkTargetIds()
      if (target.empty) return
      const result = await pushNetQtyToShopify({ brand, ...(target.ids ? { ids: target.ids } : {}) })
      applyShopifyAvailableUpdates(result.updates ?? [])
      reload({ silent: true })
      const skippedParts = [
        result.skippedNoSku > 0 ? `${result.skippedNoSku.toLocaleString()} no SKU` : '',
        result.skippedNotOnShopify > 0 ? `${result.skippedNotOnShopify.toLocaleString()} not on Shopify` : '',
        (result.skippedUnmatchedBrand ?? 0) > 0
          ? `${result.skippedUnmatchedBrand?.toLocaleString()} unmatched Brand`
          : '',
      ].filter(Boolean)
      setShopifyVerifyMessage(
        `Set Shopify Available = Net Qty for ${result.updated.toLocaleString()} ${brand} SKU(s) (Active, Draft, and Archived).${
          skippedParts.length > 0 ? ` Skipped: ${skippedParts.join(', ')}.` : ''
        }`
      )
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to push Net Qty to Shopify.')
    } finally {
      setPushingNetQty(false)
    }
  }

  const pushVariantFieldsBulk = async (fields: Exclude<PushVariantDetailsFields, 'all'>, brand: string) => {
    if (fields === 'barcode') setPushingBarcode(true)
    else setPushingPrices(true)
    setShopifyVerifyMessage(null)
    setFormError(null)
    try {
      const target = await resolveBulkTargetIds()
      if (target.empty) return
      const result =
        fields === 'barcode'
          ? await pushBarcodeToShopify({ brand, ...(target.ids ? { ids: target.ids } : {}) })
          : await pushPricesToShopify({ brand, ...(target.ids ? { ids: target.ids } : {}) })
      const skippedParts = [
        result.skippedNoSku > 0 ? `${result.skippedNoSku.toLocaleString()} no SKU` : '',
        result.skippedNoData > 0
          ? `${result.skippedNoData.toLocaleString()} ${fields === 'barcode' ? 'no barcode' : 'no price data'}`
          : '',
        result.skippedNotOnShopify > 0 ? `${result.skippedNotOnShopify.toLocaleString()} not on Shopify` : '',
        (result.skippedUnmatchedBrand ?? 0) > 0
          ? `${result.skippedUnmatchedBrand?.toLocaleString()} unmatched Brand`
          : '',
      ].filter(Boolean)
      setShopifyVerifyMessage(
        fields === 'barcode'
          ? `Pushed barcode to Shopify for ${result.updated.toLocaleString()} ${brand} SKU(s).${
              skippedParts.length > 0 ? ` Skipped: ${skippedParts.join(', ')}.` : ''
            }`
          : `Pushed Compare at Price and Price to Shopify for ${result.updated.toLocaleString()} ${brand} SKU(s).${
              skippedParts.length > 0 ? ` Skipped: ${skippedParts.join(', ')}.` : ''
            }`
      )
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : fields === 'barcode'
            ? 'Failed to push barcode to Shopify.'
            : 'Failed to push prices to Shopify.'
      )
    } finally {
      if (fields === 'barcode') setPushingBarcode(false)
      else setPushingPrices(false)
    }
  }

  const handlePushBrandPick = (brand: string) => {
    const action = pushBrandAction
    setPushBrandAction(null)
    if (action === 'net-qty') void pushNetQtyToShopifyBulk(brand)
    else if (action === 'barcode') void pushVariantFieldsBulk('barcode', brand)
    else if (action === 'prices') void pushVariantFieldsBulk('prices', brand)
  }

  useEffect(() => {
    if (!shopifyVerifyMessage) return
    const timer = window.setTimeout(() => setShopifyVerifyMessage(null), 8000)
    return () => window.clearTimeout(timer)
  }, [shopifyVerifyMessage])

  useEffect(() => {
    if (!actionsMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (actionsButtonRef.current?.contains(target)) return
      if (actionsMenuRef.current?.contains(target)) return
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

  const showActions = allowEdit || allowDelete
  const tableColSpan = visibleColumnList.length + (showActions ? 1 : 0)
  const bulkDeleteCount = totalCount
  const shopifyToolbarBusy =
    verifyingShopify ||
    pushingNetQty ||
    pushingBarcode ||
    pushingPrices ||
    pushingNetQtyRowId !== null ||
    pushingVariantRow !== null
  const shopifyBulkDisabled =
    loading || submitting || shopifyToolbarBusy || bulkDeleteCount === 0

  const runToolbarAction = (action: () => void) => {
    closeActionsMenu()
    action()
  }

  const stickyNameHeaderClass =
    'sticky left-0 z-[30] bg-primary-700 px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider truncate shadow-[2px_0_6px_-2px_rgba(0,0,0,0.2)]'
  const stickyActionHeaderClass =
    'sticky right-0 z-[30] bg-primary-600 px-4 py-4 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.2)]'
  const stickyNameCellClass =
    'sticky left-0 z-[10] isolate truncate bg-white px-4 py-3 text-sm font-medium text-gray-900 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] group-hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:shadow-[2px_0_6px_-2px_rgba(0,0,0,0.35)] dark:group-hover:bg-gray-700'
  const stickyActionCellClass =
    'sticky right-0 z-[10] isolate whitespace-nowrap bg-white px-4 py-3 text-right shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.08)] group-hover:bg-gray-50 dark:bg-gray-800 dark:shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.35)] dark:group-hover:bg-gray-700'

  const columnWidthClass = (key: PosStockColumnKey): string => {
    switch (key) {
      case 'sku':
      case 'barcode':
      case 'brand':
      case 'shopify':
      case 'shopify_qnt':
      case 'shopify_available':
      case 'shopify_committed':
      case 'net_qty':
        return 'min-w-[8rem]'
      case 'category':
      case 'product_type':
      case 'stuff':
      case 'base_price':
      case 'discount_percent':
      case 'sale_price':
        return 'min-w-[7rem]'
      default:
        return 'min-w-[6rem]'
    }
  }

  const renderColumnHeader = (column: (typeof POS_STOCK_TABLE_COLUMNS)[number]) => {
    const isNameColumn = column.key === 'name'
    const headerClassName = isNameColumn
      ? stickyNameHeaderClass
      : `${columnWidthClass(column.key)} px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap`
    const headerStyle = isNameColumn
      ? {
          left: 0,
          minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
          width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
          maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
        }
      : undefined

    return (
      <PosStockColumnHeaderMenu
        key={column.key}
        columnKey={column.key}
        columnLabel={column.label}
        headerClassName={headerClassName}
        headerStyle={headerStyle}
        filterValue={columnFilters[column.key] ?? ''}
        sortDirection={columnSort?.key === column.key ? columnSort.direction : null}
        isOpen={openColumnMenuKey === column.key}
        menuPos={openColumnMenuKey === column.key ? columnMenuPos : null}
        onOpen={(event) => openColumnMenu(column.key, event)}
        onClose={closeColumnMenu}
        onFilterChange={(value) => handleColumnFilterChange(column.key, value)}
        onSort={(direction) => handleColumnSort(column.key, direction)}
        onClear={() => clearColumnFilter(column.key)}
      />
    )
  }

  const renderColumnCell = (row: PosStockItem, key: PosStockColumnKey) => {
    switch (key) {
      case 'name':
        return (
          <td
            key={key}
            className={stickyNameCellClass}
            style={{
              left: 0,
              minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
              width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
              maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
            }}
            title={row.name}
          >
            <button
              type="button"
              onClick={() => setNameVariantsTarget(row.name)}
              className="relative z-10 block max-w-full truncate bg-inherit text-left font-medium text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-300"
              aria-label={`View colors and SKUs for ${row.name}`}
            >
              {row.name}
            </button>
          </td>
        )
      case 'sku':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.sku || '—'}
          </td>
        )
      case 'barcode':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.barcode || '—'}
          </td>
        )
      case 'brand':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.brand || '—'}
          </td>
        )
      case 'category':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.category || '—'}
          </td>
        )
      case 'product_type':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.product_type || '—'}
          </td>
        )
      case 'size':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.size || '—'}
          </td>
        )
      case 'color':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.color || '—'}
          </td>
        )
      case 'stuff':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.stuff || '—'}
          </td>
        )
      case 'quantity':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.quantity}
          </td>
        )
      case 'shopify_qnt':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.shopify_quantity === null || row.shopify_quantity === undefined ? '—' : row.shopify_quantity}
          </td>
        )
      case 'shopify_available':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.shopify_available_quantity === null || row.shopify_available_quantity === undefined
              ? '—'
              : row.shopify_available_quantity}
          </td>
        )
      case 'shopify_committed':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {row.shopify_committed_quantity === null || row.shopify_committed_quantity === undefined
              ? '—'
              : row.shopify_committed_quantity}
          </td>
        )
      case 'net_qty': {
        const netQty = getPosStockNetQty(row)
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {netQty === null ? '—' : netQty}
          </td>
        )
      }
      case 'base_price':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {formatPosStockPrice(row.base_price)}
          </td>
        )
      case 'discount_percent':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {formatPosStockDiscount(row.discount_percent)}
          </td>
        )
      case 'sale_price':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300`}>
            {formatPosStockPrice(row.sale_price)}
          </td>
        )
      case 'shopify':
        return (
          <td key={key} className={`${columnWidthClass(key)} whitespace-nowrap px-4 py-3 text-sm`}>
            <ShopifyStatusBadge status={row.shopify_status} />
          </td>
        )
      default:
        return null
    }
  }

  const renderMobileColumnValue = (row: PosStockItem, key: PosStockColumnKey) => {
    switch (key) {
      case 'name':
        return row.name
      case 'sku':
        return row.sku || '—'
      case 'barcode':
        return row.barcode || '—'
      case 'brand':
        return row.brand || '—'
      case 'category':
        return row.category || '—'
      case 'product_type':
        return row.product_type || '—'
      case 'size':
        return row.size || '—'
      case 'color':
        return row.color || '—'
      case 'stuff':
        return row.stuff || '—'
      case 'quantity':
        return row.quantity
      case 'shopify_qnt':
        return row.shopify_quantity === null || row.shopify_quantity === undefined ? '—' : row.shopify_quantity
      case 'shopify_available':
        return row.shopify_available_quantity === null || row.shopify_available_quantity === undefined
          ? '—'
          : row.shopify_available_quantity
      case 'shopify_committed':
        return row.shopify_committed_quantity === null || row.shopify_committed_quantity === undefined
          ? '—'
          : row.shopify_committed_quantity
      case 'net_qty': {
        const netQty = getPosStockNetQty(row)
        return netQty === null ? '—' : netQty
      }
      case 'base_price':
        return formatPosStockPrice(row.base_price)
      case 'discount_percent':
        return formatPosStockDiscount(row.discount_percent)
      case 'sale_price':
        return formatPosStockPrice(row.sale_price)
      case 'shopify':
        return <ShopifyStatusBadge status={row.shopify_status} />
      default:
        return '—'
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
          <ShipmentsSearchField
            onNeedleChange={handleSearchNeedleChange}
            placeholder="Search name, SKU, barcode, brand…"
            aria-label="Search POS stock"
            className={`${sizeChartToolbarSearchClass} min-w-0 flex-1 !w-auto !max-w-none lg:!max-w-[280px] lg:flex-none`}
          />
          <div className="relative shrink-0">
            <button
              ref={actionsButtonRef}
              type="button"
              onClick={toggleActionsMenu}
              className={`${posStockFilterButtonClass}${
                actionsMenuOpen || hiddenColumnCount > 0
                  ? ' border-primary-500 text-primary-700 dark:border-primary-400 dark:text-primary-300'
                  : ''
              }`}
              aria-label="POS stock actions"
              aria-expanded={actionsMenuOpen}
              aria-haspopup="menu"
              title="Actions"
            >
              {shopifyToolbarBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <MoreHorizontal className="h-4 w-4" aria-hidden />
              )}
              {hiddenColumnCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                  {hiddenColumnCount}
                </span>
              ) : null}
            </button>
            {actionsMenuOpen ? (
              <div
                ref={actionsMenuRef}
                role="menu"
                aria-label="POS stock actions"
                className="absolute right-0 z-[60] mt-2 w-56 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              >
                <button
                  type="button"
                  role="menuitem"
                  className={posStockActionsMenuItemClass}
                  onClick={() => {
                    const anchor = actionsButtonRef.current
                    if (!anchor) return
                    openColumnsPanelFromAnchor(anchor)
                  }}
                >
                  <Columns2 className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">Columns</span>
                  {hiddenColumnCount > 0 ? (
                    <span className="rounded-full bg-primary-100 px-1.5 text-[10px] font-semibold text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
                      {hiddenColumnCount}
                    </span>
                  ) : null}
                </button>
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={shopifyBulkDisabled}
                    className={posStockActionsMenuItemClass}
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
                    disabled={shopifyBulkDisabled}
                    className={posStockActionsMenuItemClass}
                    onClick={() => runToolbarAction(() => setPushBrandAction('net-qty'))}
                  >
                    {pushingNetQty ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <UploadCloud className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span>Push Net Qty</span>
                  </button>
                ) : null}
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={shopifyBulkDisabled}
                    className={posStockActionsMenuItemClass}
                    onClick={() => runToolbarAction(() => setPushBrandAction('barcode'))}
                  >
                    {pushingBarcode ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <ScanBarcode className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span>Push Barcode</span>
                  </button>
                ) : null}
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={shopifyBulkDisabled}
                    className={posStockActionsMenuItemClass}
                    onClick={() => runToolbarAction(() => setPushBrandAction('prices'))}
                  >
                    {pushingPrices ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    ) : (
                      <DollarSign className="h-4 w-4 shrink-0" aria-hidden />
                    )}
                    <span>Push Prices</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  role="menuitem"
                  disabled={loading || totalCount === 0}
                  className={posStockActionsMenuItemClass}
                  onClick={() => {
                    const anchor = actionsButtonRef.current
                    if (!anchor) return
                    openExportPanelFromAnchor(anchor)
                  }}
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden />
                  <span>Export CSV</span>
                </button>
                {allowEdit ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={loading || submitting}
                    className={posStockActionsMenuItemClass}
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
                    disabled={loading || bulkDeleteCount === 0}
                    className={posStockActionsMenuDangerItemClass}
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
            type="button"
            onClick={openFilterPanel}
            className={`${posStockFilterButtonClass}${activeFilterCount > 0 ? ' border-primary-500 text-primary-700 dark:border-primary-400 dark:text-primary-300' : ''}`}
            aria-label="Filter POS stock"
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

      <div className="space-y-3 lg:hidden" aria-busy={loading || refreshing}>
        {loading && items.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
            Loading stock…
          </div>
        ) : totalItems === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            {hasListNarrowing ? 'No stock items match your search or filters.' : `No stock items yet.${allowEdit ? ' Tap Add to create one.' : ''}`}
          </div>
        ) : (
          paginatedItems.map((row) => (
            <article key={row.id} className={mobileCardClass}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className={mobileFieldLabelClass}>Name</p>
                  <button
                    type="button"
                    onClick={() => setNameVariantsTarget(row.name)}
                    className="mt-0.5 break-words text-left text-sm font-semibold text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-300"
                    aria-label={`View colors and SKUs for ${row.name}`}
                  >
                    {row.name}
                  </button>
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
                {visibleColumnList
                  .filter((column) => column.key !== 'name')
                  .map((column) => (
                    <div key={column.key} className="min-w-0">
                      <p className={mobileFieldLabelClass}>{column.label}</p>
                      <div className="mt-0.5 truncate text-sm text-gray-700 dark:text-gray-300">
                        {renderMobileColumnValue(row, column.key)}
                      </div>
                    </div>
                  ))}
              </div>
            </article>
          ))
        )}
        {listPaginationBar}
      </div>

      <div className={`hidden lg:block ${sizeChartListTableWrapperClass}`}>
        <div>
          <div className={`${sizeChartListTableScrollClass} relative`}>
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600" aria-busy={loading || refreshing}>
              <thead className="sticky top-0 z-[20] bg-gradient-to-r from-primary-700 to-primary-600 text-white">
                <tr>
                  {visibleColumnList.map((column) => renderColumnHeader(column))}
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
                      {hasListNarrowing ? 'No stock items match your search or filters.' : `No stock items yet.${allowEdit ? ' Click Add to create one.' : ''}`}
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((row) => (
                    <tr key={row.id} className="group hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      {visibleColumnList.map((column) => renderColumnCell(row, column.key))}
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
        columnsOpen &&
        createPortal(
          <>
            <div
              className={`${formModalOverlayClass} lg:hidden`}
              onClick={closeColumnsPanel}
              role="dialog"
              aria-modal="true"
              aria-labelledby="pos-stock-columns-mobile-title"
            >
              <div className={`${formModalPanelClass} max-w-xl`} onClick={(e) => e.stopPropagation()}>
                <FormModalHeader
                  title="Table columns"
                  titleId="pos-stock-columns-mobile-title"
                  onClose={closeColumnsPanel}
                  closeAriaLabel="Close columns"
                />
                <FormModalBody>
                  <PosStockColumnPicker
                    visibleColumns={visibleColumns}
                    onToggle={toggleVisibleColumn}
                    onReset={resetVisibleColumns}
                    idSuffix="-mobile"
                  />
                </FormModalBody>
              </div>
            </div>
            {columnsPos ? (
              <>
                <div className="fixed inset-0 z-[100] hidden lg:block" onClick={closeColumnsPanel} aria-hidden />
                <div
                  className="fixed z-[101] hidden rounded-lg border border-gray-200 bg-white p-4 shadow-lg dark:border-gray-600 dark:bg-gray-800 lg:block"
                  style={{
                    left: columnsPos.left,
                    top: columnsPos.top,
                    width: Math.min(getPosStockColumnPickerColumnCount() * 168 + 32, typeof window !== 'undefined' ? window.innerWidth - 16 : 520),
                  }}
                  role="dialog"
                  aria-label="POS stock table columns"
                >
                  <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">Table columns</p>
                  <PosStockColumnPicker
                    visibleColumns={visibleColumns}
                    onToggle={toggleVisibleColumn}
                    onReset={resetVisibleColumns}
                    idSuffix="-desktop"
                  />
                </div>
              </>
            ) : null}
          </>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        exportOpen &&
        createPortal(
          <>
            <div
              className={`${formModalOverlayClass} lg:hidden`}
              onClick={closeExportPanel}
              role="dialog"
              aria-modal="true"
              aria-labelledby="pos-stock-export-mobile-title"
            >
              <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
                <FormModalHeader
                  title="Export CSV"
                  titleId="pos-stock-export-mobile-title"
                  onClose={closeExportPanel}
                  closeAriaLabel="Close export"
                />
                <FormModalBody>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void handleExportFiltered()}
                      disabled={totalCount === 0}
                      className="flex w-full items-center justify-between rounded-md border border-gray-300 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/50"
                    >
                      <span>Export filtered view</span>
                      <span className="tabular-nums text-gray-500 dark:text-gray-400">{totalCount.toLocaleString()}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportAll()}
                      disabled={loading}
                      className="flex w-full items-center justify-between rounded-md border border-gray-300 px-3 py-2.5 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/50"
                    >
                      <span>Export all stock</span>
                      <span className="tabular-nums text-gray-500 dark:text-gray-400">all</span>
                    </button>
                  </div>
                </FormModalBody>
              </div>
            </div>
            {exportPos ? (
              <>
                <div className="fixed inset-0 z-[100] hidden lg:block" onClick={closeExportPanel} aria-hidden />
                <div
                  className="fixed z-[101] hidden w-64 rounded-lg border border-gray-200 bg-white p-4 shadow-lg dark:border-gray-600 dark:bg-gray-800 lg:block"
                  style={{ left: exportPos.left, top: exportPos.top }}
                  role="dialog"
                  aria-label="POS stock export"
                >
                  <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">Export CSV</p>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void handleExportFiltered()}
                      disabled={totalCount === 0}
                      className="flex w-full items-center justify-between rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/50"
                    >
                      <span>Filtered view</span>
                      <span className="tabular-nums text-gray-500 dark:text-gray-400">{totalCount.toLocaleString()}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportAll()}
                      disabled={loading}
                      className="flex w-full items-center justify-between rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/50"
                    >
                      <span>All stock</span>
                      <span className="tabular-nums text-gray-500 dark:text-gray-400">all</span>
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        filterOpen &&
        createPortal(
          <>
            <div
              className={`${formModalOverlayClass} lg:hidden`}
              onClick={closeFilterPanel}
              role="dialog"
              aria-modal="true"
              aria-labelledby="pos-stock-filter-mobile-title"
            >
              <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
                <FormModalHeader
                  title="Filters"
                  titleId="pos-stock-filter-mobile-title"
                  onClose={closeFilterPanel}
                  closeAriaLabel="Close filters"
                />
                <FormModalBody>
                  {activeFilterCount > 0 ? (
                    <div className="mb-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setFilters(EMPTY_POS_STOCK_FILTERS)
                          handleFilterChange()
                        }}
                        className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
                      >
                        Clear all
                      </button>
                    </div>
                  ) : null}
                  <PosStockFilterFields
                    filters={filters}
                    setFilters={setFilters}
                    brandOptions={brandOptions}
                    idSuffix="-mobile"
                    onFilterChange={handleFilterChange}
                  />
                </FormModalBody>
              </div>
            </div>
            {filterPos ? (
              <>
                <div className="fixed inset-0 z-[100] hidden lg:block" onClick={closeFilterPanel} aria-hidden />
                <div
                  className="fixed z-[101] hidden w-72 rounded-lg border border-gray-200 bg-white p-4 shadow-lg dark:border-gray-600 dark:bg-gray-800 lg:block"
                  style={{ left: filterPos.left, top: filterPos.top }}
                  role="dialog"
                  aria-label="POS stock filters"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Filters</p>
                    {activeFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFilters(EMPTY_POS_STOCK_FILTERS)
                          handleFilterChange()
                        }}
                        className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
                      >
                        Clear all
                      </button>
                    ) : null}
                  </div>
                  <PosStockFilterFields
                    filters={filters}
                    setFilters={setFilters}
                    brandOptions={brandOptions}
                    idSuffix="-desktop"
                    onFilterChange={handleFilterChange}
                  />
                </div>
              </>
            ) : null}
          </>,
          document.body
        )}

      {typeof document !== 'undefined' &&
        actionRowId &&
        actionDropdownPos &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[100]" onClick={closeActionDropdown} aria-hidden />
            <div
              className="fixed z-[101] min-w-[9.5rem] rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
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
                    {allowEdit ? (
                      <button
                        type="button"
                        disabled={syncingShopifyRowId === row.id || verifyingShopify || pushingNetQty || pushingBarcode || pushingPrices || pushingNetQtyRowId !== null || pushingVariantRow !== null}
                        onClick={() => {
                          closeActionDropdown()
                          void syncShopifyRow(row)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        {syncingShopifyRowId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <RefreshCw className="h-4 w-4" aria-hidden />
                        )}
                        Shopify Sync
                      </button>
                    ) : null}
                    {allowEdit ? (
                      <button
                        type="button"
                        disabled={pushingNetQtyRowId === row.id || pushingNetQty || pushingBarcode || pushingPrices || verifyingShopify || syncingShopifyRowId !== null || pushingVariantRow !== null}
                        onClick={() => {
                          closeActionDropdown()
                          void pushNetQtyRow(row)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        {pushingNetQtyRowId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <UploadCloud className="h-4 w-4" aria-hidden />
                        )}
                        Push Net Qty
                      </button>
                    ) : null}
                    {allowEdit ? (
                      <button
                        type="button"
                        disabled={
                          (pushingVariantRow?.id === row.id && pushingVariantRow.fields === 'barcode') ||
                          pushingBarcode ||
                          pushingPrices ||
                          pushingNetQty ||
                          verifyingShopify ||
                          syncingShopifyRowId !== null ||
                          pushingNetQtyRowId !== null
                        }
                        onClick={() => {
                          closeActionDropdown()
                          void pushVariantFieldsRow(row, 'barcode')
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        {pushingVariantRow?.id === row.id && pushingVariantRow.fields === 'barcode' ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <ScanBarcode className="h-4 w-4" aria-hidden />
                        )}
                        Push Barcode
                      </button>
                    ) : null}
                    {allowEdit ? (
                      <button
                        type="button"
                        disabled={
                          (pushingVariantRow?.id === row.id && pushingVariantRow.fields === 'prices') ||
                          pushingBarcode ||
                          pushingPrices ||
                          pushingNetQty ||
                          verifyingShopify ||
                          syncingShopifyRowId !== null ||
                          pushingNetQtyRowId !== null
                        }
                        onClick={() => {
                          closeActionDropdown()
                          void pushVariantFieldsRow(row, 'prices')
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        {pushingVariantRow?.id === row.id && pushingVariantRow.fields === 'prices' ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <DollarSign className="h-4 w-4" aria-hidden />
                        )}
                        Push Prices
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

      <PosBrandPickModal
        open={pushBrandAction !== null}
        title={
          pushBrandAction === 'net-qty'
            ? 'Push Net Qty'
            : pushBrandAction === 'barcode'
              ? 'Push Barcode'
              : 'Push Prices'
        }
        description="Select the Brand to push. Only items with that Brand are sent to the matching connected Shopify store."
        disabled={shopifyToolbarBusy}
        onClose={() => {
          if (!shopifyToolbarBusy) setPushBrandAction(null)
        }}
        onPick={handlePushBrandPick}
      />

      {nameVariantsTarget && typeof document !== 'undefined'
        ? createPortal(
            <PosStockNameVariantsModal name={nameVariantsTarget} onClose={() => setNameVariantsTarget(null)} />,
            document.body
          )
        : null}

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

      {typeof document !== 'undefined' &&
        shopifyVerifyMessage &&
        createPortal(
          <div
            className="fixed bottom-4 left-4 z-[200] max-w-md rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-800 shadow-lg dark:border-emerald-800 dark:bg-emerald-950/95 dark:text-emerald-200"
            role="status"
            aria-live="polite"
          >
            {shopifyVerifyMessage}
          </div>,
          document.body
        )}
    </div>
  )
}
