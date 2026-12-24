'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, CheckCircle2, Copy, Eye, Filter, FileSpreadsheet, ListChecks, Loader2, MoreVertical, Pencil, Plus, ShoppingBag, Store, Tag, Trash2, Download } from 'lucide-react'
import { ShipmentsSearchField } from '@/components/ShipmentsSearchField'
import { useAuth } from '@/context/AuthContext'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import ProductEntryForm, {
  type ProductDuplicatePrefill,
} from '@/components/products-details/ProductEntryForm'
import ProductDetailModal from '@/components/products-details/ProductDetailModal'
import ProductStatusModal from '@/components/products-details/ProductStatusModal'
import { formatDisplayDate } from '@/lib/dateFormat'
import ProductExportModal from '@/components/products-details/ProductExportModal'
import LaamExportModal from '@/components/products-details/LaamExportModal'
import {
  createProductDetail,
  deleteProductDetail,
  fetchProductDetails,
  formatProductPrice,
  PRODUCT_STATUS,
  normalizeProductStatus,
  productStatusBadgeClass,
  updateProductDetail,
  updateProductDetailStatus,
  type ProductDetail,
  type ProductDetailInput,
  type ProductStatus,
} from '@/lib/productDetails'
import { downloadProductsShopifyCsv } from '@/lib/productShopifyExport'
import { createProductOnShopify, type CreateProductOnShopifyResult } from '@/lib/productShopify'
import { invalidatePosStockCache } from '@/lib/posStock'
import {
  fetchProductPosBrandsByItemCode,
  productPosBrandForItemCode,
} from '@/lib/productPosBrands'
import { normalizeBrandKey } from '@/lib/shopifyBrandMatch'
import { fetchSizeChartBrandCatalog } from '@/lib/sizeChartBrandOptions'
import { fetchSizeChartById } from '@/lib/sizeCharts'
import { buildSizeChartPngPayload } from '@/lib/sizeChartExport'
import { useMeasurementFields } from '@/context/MeasurementFieldsContext'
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
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalDangerButtonClass,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'

const PAGE_KEY = 'products-details'

type ProductListFilters = {
  status: string
  brand: string
  category: string
  stuff: string
  productType: string
  discountPercent: string
}

const EMPTY_PRODUCT_FILTERS: ProductListFilters = {
  status: '',
  brand: '',
  category: '',
  stuff: '',
  productType: '',
  discountPercent: '',
}

const productFilterSelectClass =
  'box-border h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const productFilterButtonClass =
  'relative inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600'

function countActiveFilters(filters: ProductListFilters): number {
  return Object.values(filters).filter(Boolean).length
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

function uniqueSortedBrands(values: string[]): string[] {
  const seen = new Map<string, string>()
  for (const value of values) {
    const trimmed = value.trim()
    const key = normalizeBrandKey(trimmed)
    if (!trimmed || !key || seen.has(key)) continue
    seen.set(key, trimmed)
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}

function productMatchesFilters(
  product: ProductDetail,
  filters: ProductListFilters,
  brandsByItemCode: Record<string, string>
): boolean {
  if (filters.status && product.status !== filters.status) return false
  if (filters.brand) {
    const brand = productPosBrandForItemCode(product.item_code, brandsByItemCode)
    if (normalizeBrandKey(brand) !== normalizeBrandKey(filters.brand)) return false
  }
  if (filters.category && product.category !== filters.category) return false
  if (filters.stuff && product.stuff !== filters.stuff) return false
  if (filters.productType && product.product_type !== filters.productType) return false
  if (filters.discountPercent) {
    if (product.discount_percent === null || !Number.isFinite(product.discount_percent)) return false
    if (String(product.discount_percent) !== filters.discountPercent) return false
  }
  return true
}

function formatDiscountPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${formatProductPrice(value)}%`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function highlightMatch(text: string, query: string): ReactNode {
  const raw = String(text ?? '')
  const q = query.trim()
  if (!raw || !q) return raw
  const re = new RegExp(`(${escapeRegExp(q)})`, 'ig')
  const parts = raw.split(re)
  if (parts.length <= 1) return raw
  return (
    <>
      {parts.map((part, idx) => {
        const isHit = idx % 2 === 1
        return isHit ? (
          <mark
            key={`${part}-${idx}`}
            className="rounded bg-yellow-200 px-0.5 text-gray-900 dark:bg-yellow-600/60 dark:text-white"
          >
            {part}
          </mark>
        ) : (
          <span key={`${part}-${idx}`}>{part}</span>
        )
      })}
    </>
  )
}

const productMobileCardClass =
  'rounded-xl border border-gray-200 bg-white p-4 shadow-md dark:border-gray-700 dark:bg-gray-800'

const productMobileFieldLabelClass =
  'text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400'

type ProductFilterOptions = {
  brand: string[]
  stuff: string[]
  category: string[]
  productType: string[]
  discountPercent: string[]
}

type ProductFilterFieldsProps = {
  filters: ProductListFilters
  setFilters: React.Dispatch<React.SetStateAction<ProductListFilters>>
  filterOptions: ProductFilterOptions
  idSuffix?: string
}

function ProductFilterFields({ filters, setFilters, filterOptions, idSuffix = '' }: ProductFilterFieldsProps) {
  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor={`product-filter-status${idSuffix}`}
          className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
        >
          Status
        </label>
        <select
          id={`product-filter-status${idSuffix}`}
          value={filters.status}
          onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
          className={productFilterSelectClass}
        >
          <option value="">All statuses</option>
          <option value={PRODUCT_STATUS.pending}>{PRODUCT_STATUS.pending}</option>
          <option value={PRODUCT_STATUS.processing}>{PRODUCT_STATUS.processing}</option>
          <option value={PRODUCT_STATUS.updated}>{PRODUCT_STATUS.updated}</option>
        </select>
      </div>
      <div>
        <label
          htmlFor={`product-filter-brand${idSuffix}`}
          className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
        >
          Brand
        </label>
        <select
          id={`product-filter-brand${idSuffix}`}
          value={filters.brand}
          onChange={(e) => setFilters((prev) => ({ ...prev, brand: e.target.value }))}
          className={productFilterSelectClass}
        >
          <option value="">All brands</option>
          {filterOptions.brand.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={`product-filter-category${idSuffix}`}
          className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
        >
          Category
        </label>
        <select
          id={`product-filter-category${idSuffix}`}
          value={filters.category}
          onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
          className={productFilterSelectClass}
        >
          <option value="">All categories</option>
          {filterOptions.category.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={`product-filter-stuff${idSuffix}`}
          className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
        >
          Stuff
        </label>
        <select
          id={`product-filter-stuff${idSuffix}`}
          value={filters.stuff}
          onChange={(e) => setFilters((prev) => ({ ...prev, stuff: e.target.value }))}
          className={productFilterSelectClass}
        >
          <option value="">All stuff</option>
          {filterOptions.stuff.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={`product-filter-type${idSuffix}`}
          className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
        >
          Type
        </label>
        <select
          id={`product-filter-type${idSuffix}`}
          value={filters.productType}
          onChange={(e) => setFilters((prev) => ({ ...prev, productType: e.target.value }))}
          className={productFilterSelectClass}
        >
          <option value="">All types</option>
          {filterOptions.productType.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label
          htmlFor={`product-filter-discount${idSuffix}`}
          className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
        >
          Discount %
        </label>
        <select
          id={`product-filter-discount${idSuffix}`}
          value={filters.discountPercent}
          onChange={(e) => setFilters((prev) => ({ ...prev, discountPercent: e.target.value }))}
          className={productFilterSelectClass}
        >
          <option value="">All discounts</option>
          {filterOptions.discountPercent.map((value) => (
            <option key={value} value={value}>
              {formatDiscountPercent(Number(value))}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

function productMatchesSearch(product: ProductDetail, query: string, brand = ''): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  const fields = [
    product.item_code,
    product.title,
    product.stuff,
    product.category,
    product.product_type,
    product.status,
    brand,
  ]
  return fields.some((field) => field.trim().toLowerCase().includes(q))
}

type ShopifyCreateModalState =
  | { phase: 'creating'; product: ProductDetail }
  | { phase: 'success'; product: ProductDetail; result: CreateProductOnShopifyResult }
  | { phase: 'error'; product: ProductDetail; message: string }

type BulkShopifyCreateFailure = {
  product: ProductDetail
  message: string
}

type BulkShopifyCreateModalState =
  | { phase: 'confirm'; products: ProductDetail[] }
  | {
      phase: 'running'
      products: ProductDetail[]
      index: number
      succeeded: ProductDetail[]
      failed: BulkShopifyCreateFailure[]
    }
  | {
      phase: 'done'
      succeeded: ProductDetail[]
      failed: BulkShopifyCreateFailure[]
    }

export default function ProductsDetailsPageClient() {
  const { canEdit, canDelete } = useAuth()
  const { garmentTypeRows, sizesForCategory, loading: variantsLoading } = useSizeVariants()
  const { catalog: measurementCatalog } = useMeasurementFields()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)

  const [products, setProducts] = useState<ProductDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [formInstanceKey, setFormInstanceKey] = useState(0)
  const [editing, setEditing] = useState<ProductDetail | null>(null)
  const [duplicateFrom, setDuplicateFrom] = useState<ProductDuplicatePrefill | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProductDetail | null>(null)
  const [statusTargets, setStatusTargets] = useState<ProductDetail[] | null>(null)
  const [detailProduct, setDetailProduct] = useState<ProductDetail | null>(null)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [laamExportOpen, setLaamExportOpen] = useState(false)
  const [exportProduct, setExportProduct] = useState<ProductDetail | null>(null)
  const [actionRowId, setActionRowId] = useState<string | null>(null)
  const [actionDropdownPos, setActionDropdownPos] = useState<{ top: number; left: number } | null>(null)
  const [creatingOnShopifyRowId, setCreatingOnShopifyRowId] = useState<string | null>(null)
  const [shopifyCreateModal, setShopifyCreateModal] = useState<ShopifyCreateModalState | null>(null)
  const [bulkShopifyCreateModal, setBulkShopifyCreateModal] = useState<BulkShopifyCreateModalState | null>(
    null
  )
  const [searchNeedle, setSearchNeedle] = useState('')
  const [filters, setFilters] = useState<ProductListFilters>(EMPTY_PRODUCT_FILTERS)
  const [productBrandsByItemCode, setProductBrandsByItemCode] = useState<Record<string, string>>({})
  const [catalogBrands, setCatalogBrands] = useState<string[]>([])
  const [filterOpen, setFilterOpen] = useState(false)
  const [filterPos, setFilterPos] = useState<{ top: number; left: number } | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [listPageSize, setListPageSize] = useState(DEFAULT_SIZE_CHART_PAGE_SIZE)

  const handleSearchNeedleChange = useCallback((needle: string) => {
    setSearchNeedle(needle)
    setCurrentPage(1)
  }, [])

  useEffect(() => {
    const statusParam = new URLSearchParams(window.location.search).get('status')
    const allowed = new Set(Object.values(PRODUCT_STATUS))
    if (statusParam && allowed.has(statusParam as ProductStatus)) {
      setFilters((prev) => ({ ...prev, status: statusParam }))
      return
    }
    setFilters((prev) => ({ ...prev, status: '' }))
  }, [])

  const closeFilterPanel = useCallback(() => {
    setFilterOpen(false)
    setFilterPos(null)
  }, [])

  const openFilterPanel = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    if (filterOpen) {
      closeFilterPanel()
      return
    }
    if (window.matchMedia('(min-width: 1024px)').matches) {
      const rect = e.currentTarget.getBoundingClientRect()
      const panelWidth = 288
      setFilterPos({
        left: Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8)),
        top: rect.bottom + 4,
      })
    } else {
      setFilterPos(null)
    }
    setFilterOpen(true)
  }, [closeFilterPanel, filterOpen])

  const filterOptions = useMemo(() => {
    const brand: string[] = []
    const stuff: string[] = []
    const category: string[] = []
    const productType: string[] = []
    const discountPercent: string[] = []
    for (const product of products) {
      const productBrand = productPosBrandForItemCode(product.item_code, productBrandsByItemCode)
      if (productBrand) brand.push(productBrand)
      if (product.stuff.trim()) stuff.push(product.stuff.trim())
      if (product.category.trim()) category.push(product.category.trim())
      if (product.product_type.trim()) productType.push(product.product_type.trim())
      if (product.discount_percent !== null && Number.isFinite(product.discount_percent)) {
        discountPercent.push(String(product.discount_percent))
      }
    }
    return {
      brand: uniqueSortedBrands([...catalogBrands, ...brand]),
      stuff: uniqueSorted(stuff),
      category: uniqueSorted(category),
      productType: uniqueSorted(productType),
      discountPercent: uniqueSorted(discountPercent).sort((a, b) => Number(a) - Number(b)),
    }
  }, [products, productBrandsByItemCode, catalogBrands])

  const activeFilterCount = countActiveFilters(filters)

  const filteredProducts = useMemo(() => {
    let rows = products.filter((row) => productMatchesFilters(row, filters, productBrandsByItemCode))
    const q = searchNeedle.trim()
    if (q) {
      rows = rows.filter((row) =>
        productMatchesSearch(row, q, productPosBrandForItemCode(row.item_code, productBrandsByItemCode))
      )
    }
    return rows
  }, [products, searchNeedle, filters, productBrandsByItemCode])

  const selectedProductsForShopify = useMemo(
    () =>
      products.filter(
        (row) =>
          selectedIds.has(row.id) &&
          normalizeProductStatus(row.status) !== PRODUCT_STATUS.updated
      ),
    [products, selectedIds]
  )

  const bulkShopifyBusy = bulkShopifyCreateModal?.phase === 'running'
  const allFilteredSelected =
    filteredProducts.length > 0 && filteredProducts.every((row) => selectedIds.has(row.id))
  const totalItems = filteredProducts.length
  const totalPages = Math.max(1, Math.ceil(totalItems / listPageSize) || 1)
  const page = Math.min(Math.max(1, currentPage), totalPages)

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages)
  }, [currentPage, totalPages])

  useEffect(() => {
    setCurrentPage(1)
  }, [filters])

  const setPage = useCallback(
    (p: number) => setCurrentPage(Math.max(1, Math.min(p, totalPages))),
    [totalPages]
  )

  const paginatedProducts = useMemo(() => {
    const start = (page - 1) * listPageSize
    return filteredProducts.slice(start, start + listPageSize)
  }, [filteredProducts, page, listPageSize])

  const needle = searchNeedle.trim()
  const hasActiveFiltersOrSearch = Boolean(needle) || activeFilterCount > 0

  useEffect(() => {
    if (!filterOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeFilterPanel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [closeFilterPanel, filterOpen])

  const closeActionDropdown = useCallback(() => {
    setActionRowId(null)
    setActionDropdownPos(null)
  }, [])

  const openActionMenu = useCallback(
    (row: ProductDetail, e: React.MouseEvent<HTMLButtonElement>) => {
      if (actionRowId === row.id) {
        closeActionDropdown()
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      const canCreateOnShopify =
        allowEdit && normalizeProductStatus(row.status) !== PRODUCT_STATUS.updated
      let menuItems = 2
      // Edit + Status + Duplicate
      if (allowEdit) menuItems += 3
      if (canCreateOnShopify) menuItems += 1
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

  const pushProductToShopify = useCallback(
    async (row: ProductDetail): Promise<CreateProductOnShopifyResult> => {
      let sizeChartImageBase64: string | undefined
      let sizeChartImageFilename: string | undefined

      if (row.size_chart_id) {
        const chart = await fetchSizeChartById(row.size_chart_id)
        if (!chart) {
          throw new Error('Linked size chart was not found. Re-link the chart and try again.')
        }
        const png = await buildSizeChartPngPayload({
          chart,
          garmentTypeOptions: garmentTypeRows,
          catalog: measurementCatalog,
          sizeLabels: sizesForCategory(chart.category),
          title: chart.category === 'kids' ? 'Kids Dress Size Chart' : "Women's Dress Size Chart",
          layout: chart.category === 'kids' ? 'kids' : 'women',
        })
        sizeChartImageBase64 = png.base64
        sizeChartImageFilename = png.filename
      }

      return createProductOnShopify({
        id: row.id,
        sizeChartImageBase64,
        sizeChartImageFilename,
      })
    },
    [garmentTypeRows, measurementCatalog, sizesForCategory]
  )

  const openCreateOnShopify = (row: ProductDetail) => {
    if (bulkShopifyCreateModal?.phase === 'running') return
    void createOnShopify(row)
  }

  const createOnShopify = async (row: ProductDetail) => {
    if (bulkShopifyCreateModal?.phase === 'running') return
    setCreatingOnShopifyRowId(row.id)
    setShopifyCreateModal({ phase: 'creating', product: row })
    setFormError(null)
    try {
      const result = await pushProductToShopify(row)
      await reload()
      setShopifyCreateModal({
        phase: 'success',
        product: { ...row, status: PRODUCT_STATUS.updated },
        result,
      })
    } catch (err) {
      setShopifyCreateModal({
        phase: 'error',
        product: row,
        message: err instanceof Error ? err.message : 'Failed to create product on Shopify.',
      })
    } finally {
      setCreatingOnShopifyRowId(null)
    }
  }

  const closeShopifyCreateModal = () => {
    if (shopifyCreateModal?.phase === 'creating') return
    setShopifyCreateModal(null)
  }

  const openBulkCreateOnShopify = () => {
    if (!allowEdit || creatingOnShopifyRowId || shopifyCreateModal || bulkShopifyBusy) return
    if (selectedIds.size === 0 || selectedProductsForShopify.length === 0) return
    setFormError(null)
    setBulkShopifyCreateModal({ phase: 'confirm', products: selectedProductsForShopify })
  }

  const closeBulkShopifyCreateModal = () => {
    if (bulkShopifyCreateModal?.phase === 'running') return
    setBulkShopifyCreateModal(null)
  }

  const runBulkCreateOnShopify = async (queue: ProductDetail[]) => {
    if (queue.length === 0) return
    const succeeded: ProductDetail[] = []
    const failed: BulkShopifyCreateFailure[] = []

    setBulkShopifyCreateModal({
      phase: 'running',
      products: queue,
      index: 0,
      succeeded: [],
      failed: [],
    })

    for (let index = 0; index < queue.length; index += 1) {
      const row = queue[index]
      setBulkShopifyCreateModal({
        phase: 'running',
        products: queue,
        index,
        succeeded: [...succeeded],
        failed: [...failed],
      })
      try {
        await pushProductToShopify(row)
        succeeded.push({ ...row, status: PRODUCT_STATUS.updated })
      } catch (err) {
        failed.push({
          product: row,
          message: err instanceof Error ? err.message : 'Failed to create product on Shopify.',
        })
      }
    }

    await reload()
    setBulkShopifyCreateModal({
      phase: 'done',
      succeeded,
      failed,
    })
  }

  const reload = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await fetchProductDetails(garmentTypeRows)
      setProducts(rows)
      try {
        const brands = await fetchProductPosBrandsByItemCode(rows.map((row) => row.item_code))
        setProductBrandsByItemCode(brands)
      } catch {
        setProductBrandsByItemCode({})
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load products.')
    } finally {
      setLoading(false)
    }
  }, [garmentTypeRows])

  useEffect(() => {
    // Wait for Settings → Variants so saved Description garment types are not
    // stripped against the default Shirt / Trouser / Shalwar list.
    if (variantsLoading) return
    void reload()
  }, [reload, variantsLoading])

  useEffect(() => {
    let cancelled = false
    void fetchSizeChartBrandCatalog()
      .then((catalog) => {
        if (!cancelled) setCatalogBrands(catalog.brands)
      })
      .catch(() => {
        if (!cancelled) setCatalogBrands([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const openAdd = () => {
    setFormError(null)
    setEditing(null)
    setDuplicateFrom(null)
    // Remount the form and drop in-memory POS Stock cache so the next item code
    // lookup does not reuse the previously added product's details.
    setFormInstanceKey((key) => key + 1)
    invalidatePosStockCache()
    setFormOpen(true)
  }

  const openEdit = (row: ProductDetail) => {
    setFormError(null)
    setDuplicateFrom(null)
    setEditing(row)
    setFormInstanceKey((key) => key + 1)
    setFormOpen(true)
  }

  const openDuplicate = (row: ProductDetail) => {
    setFormError(null)
    setEditing(null)
    setDuplicateFrom({
      sourceId: row.id,
      description_data: structuredClone(row.description_data),
      collection_handles: row.collection_handles ?? '',
    })
    setFormInstanceKey((key) => key + 1)
    invalidatePosStockCache()
    setFormOpen(true)
  }

  const closeForm = () => {
    if (submitting) return
    setFormOpen(false)
    setEditing(null)
    setDuplicateFrom(null)
  }

  const handleSubmit = async (values: ProductDetailInput) => {
    setSubmitting(true)
    try {
      if (editing) {
        const updated = await updateProductDetail(editing.id, values, garmentTypeRows)
        setEditing(updated)
      } else {
        const created = await createProductDetail(values, garmentTypeRows)
        // Stay on the created record so Save can continue editing (variants, etc.).
        setDuplicateFrom(null)
        setEditing(created)
      }
      await reload()
    } finally {
      setSubmitting(false)
    }
  }

  const handleStatusSave = async (status: ProductStatus) => {
    if (!statusTargets || statusTargets.length === 0 || !allowEdit) return
    setSubmitting(true)
    setFormError(null)
    try {
      for (const row of statusTargets) {
        await updateProductDetailStatus(row.id, status, garmentTypeRows)
      }
      await reload()
      setStatusTargets(null)
      setSelectedIds(new Set())
      setSelectionMode(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update status.')
      throw err
    } finally {
      setSubmitting(false)
    }
  }

  const toggleSelectionMode = () => {
    setSelectionMode((prev) => {
      if (prev) {
        setSelectedIds(new Set())
        return false
      }
      return true
    })
  }

  const toggleProductSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const filteredIds = filteredProducts.map((row) => row.id)
      const allSelected =
        filteredIds.length > 0 && filteredIds.every((id) => prev.has(id))
      if (allSelected) return new Set()
      return new Set(filteredIds)
    })
  }

  const openBulkStatusForSelection = () => {
    if (!allowEdit || selectedIds.size === 0) return
    const rows = products.filter((row) => selectedIds.has(row.id))
    if (rows.length === 0) return
    setStatusTargets(rows)
  }

  const productsForToolbarExport = useMemo(() => {
    if (selectedIds.size === 0) return filteredProducts
    return products.filter((row) => selectedIds.has(row.id))
  }, [filteredProducts, products, selectedIds])

  const handleToolbarExport = () => {
    if (productsForToolbarExport.length === 0) return
    downloadProductsShopifyCsv(productsForToolbarExport)
  }

  const confirmDelete = async () => {
    if (!deleteTarget || !allowDelete) return
    setSubmitting(true)
    setFormError(null)
    try {
      await deleteProductDetail(deleteTarget.id)
      await reload()
      setDeleteTarget(null)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete product.')
    } finally {
      setSubmitting(false)
    }
  }

  const showActions = true
  const tableColSpan = showActions ? 11 : 10

  const stickyItemCodeHeaderClass =
    'sticky left-0 z-[30] isolate overflow-hidden bg-primary-700 px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider truncate shadow-[1px_0_0_rgba(255,255,255,0.18)]'
  const stickyActionHeaderClass =
    'sticky right-0 z-[30] isolate overflow-hidden bg-primary-600 px-4 py-4 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap shadow-[-1px_0_0_rgba(255,255,255,0.18)]'
  const stickyItemCodeCellClass =
    'sticky left-0 z-[10] isolate overflow-hidden truncate bg-white px-4 py-3 text-sm font-medium text-gray-900 shadow-[1px_0_0_rgba(229,231,235,0.9)] group-hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:shadow-[1px_0_0_rgba(75,85,99,0.85)] dark:group-hover:bg-gray-700'
  const stickyActionCellClass =
    'sticky right-0 z-[10] isolate overflow-hidden whitespace-nowrap bg-white px-4 py-3 text-right shadow-[-1px_0_0_rgba(229,231,235,0.9)] group-hover:bg-gray-50 dark:bg-gray-800 dark:shadow-[-1px_0_0_rgba(75,85,99,0.85)] dark:group-hover:bg-gray-700'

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
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">Products Details</h1>
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {allowEdit && selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={openBulkStatusForSelection}
                disabled={loading || submitting}
                className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-primary-500 bg-primary-50 text-primary-700 shadow-sm transition-colors hover:bg-primary-100 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-primary-400 dark:bg-primary-900/30 dark:text-primary-300"
                aria-label={`Update status for ${selectedIds.size} selected products`}
                title={`Update status (${selectedIds.size})`}
              >
                <Tag className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
            {allowEdit && selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={openBulkCreateOnShopify}
                disabled={
                  loading ||
                  bulkShopifyBusy ||
                  Boolean(creatingOnShopifyRowId) ||
                  selectedProductsForShopify.length === 0
                }
                className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
                aria-label={`Create ${selectedProductsForShopify.length} selected products on Shopify`}
                title={
                  selectedProductsForShopify.length === 0
                    ? 'No selected products eligible to create on Shopify'
                    : `Create ${selectedProductsForShopify.length} selected product${
                        selectedProductsForShopify.length === 1 ? '' : 's'
                      } on Shopify`
                }
              >
                {bulkShopifyBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Store className="h-4 w-4" aria-hidden />
                )}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleToolbarExport}
              disabled={loading || productsForToolbarExport.length === 0}
              className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
              aria-label={
                selectedIds.size > 0
                  ? `Export ${selectedIds.size} selected products to Shopify CSV`
                  : 'Export all listed products to Shopify CSV'
              }
              title={
                selectedIds.size > 0
                  ? `Export ${selectedIds.size} selected`
                  : 'Export all (current list)'
              }
            >
              <Download className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setLaamExportOpen(true)}
              disabled={loading || productsForToolbarExport.length === 0}
              className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
              aria-label={
                selectedIds.size > 0
                  ? `Download Laam file for ${selectedIds.size} selected products`
                  : 'Download Laam file for the current list'
              }
              title="Download Laam file"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
            </button>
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
                aria-label="Add product"
                title="Add"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex w-full items-center gap-2 lg:w-auto lg:justify-end">
          <ShipmentsSearchField
            onNeedleChange={handleSearchNeedleChange}
            placeholder="Search item code, title, stuff…"
            aria-label="Search products by item code, title, stuff, category, type, or status"
            className={`${sizeChartToolbarSearchClass} min-w-0 flex-1 !w-auto !max-w-none lg:!max-w-[280px] lg:flex-none`}
          />
          <button
            type="button"
            onClick={openFilterPanel}
            className={`${productFilterButtonClass}${activeFilterCount > 0 ? ' border-primary-500 text-primary-700 dark:border-primary-400 dark:text-primary-300' : ''}`}
            aria-label="Filter products"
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
            {allowEdit && selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={openBulkStatusForSelection}
                disabled={loading || submitting}
                className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-primary-500 bg-primary-50 text-primary-800 shadow-sm transition-colors hover:bg-primary-100 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-primary-400 dark:bg-primary-900/30 dark:text-primary-200 dark:hover:bg-primary-900/50"
                aria-label={`Update status for ${selectedIds.size} selected products`}
                title={`Update status for ${selectedIds.size} selected`}
              >
                <Tag className="h-4 w-4" aria-hidden />
              </button>
            ) : null}
            {allowEdit && selectedIds.size > 0 ? (
              <button
                type="button"
                onClick={openBulkCreateOnShopify}
                disabled={
                  loading ||
                  bulkShopifyBusy ||
                  Boolean(creatingOnShopifyRowId) ||
                  selectedProductsForShopify.length === 0
                }
                className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
                aria-label={`Create ${selectedProductsForShopify.length} selected products on Shopify`}
                title={
                  selectedProductsForShopify.length === 0
                    ? 'No selected products eligible to create on Shopify'
                    : `Create ${selectedProductsForShopify.length} selected product${
                        selectedProductsForShopify.length === 1 ? '' : 's'
                      } on Shopify`
                }
              >
                {bulkShopifyBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Store className="h-4 w-4" aria-hidden />
                )}
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleToolbarExport}
              disabled={loading || productsForToolbarExport.length === 0}
              className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
              aria-label={
                selectedIds.size > 0
                  ? `Export ${selectedIds.size} selected products to Shopify CSV`
                  : 'Export all listed products to Shopify CSV'
              }
              title={
                selectedIds.size > 0
                  ? `Export ${selectedIds.size} selected`
                  : 'Export all (current list)'
              }
            >
              <Download className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setLaamExportOpen(true)}
              disabled={loading || productsForToolbarExport.length === 0}
              className="inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
              aria-label={
                selectedIds.size > 0
                  ? `Download Laam file for ${selectedIds.size} selected products`
                  : 'Download Laam file for the current list'
              }
              title="Download Laam file"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden />
            </button>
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
                aria-label="Add product"
                title="Add"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                <span>Add</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {formError && !formOpen && !deleteTarget ? (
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
        className={`space-y-3 lg:hidden ${loading && filteredProducts.length > 0 ? 'pointer-events-none opacity-70' : ''}`}
        aria-busy={loading}
      >
        {loading && products.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
            Loading products…
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500 shadow-md dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
            {hasActiveFiltersOrSearch
              ? 'No products match your search or filters.'
              : `No products yet.${allowEdit ? ' Tap Add to create one.' : ''}`}
          </div>
        ) : (
          paginatedProducts.map((row) => (
            <article key={row.id} className={productMobileCardClass}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  {allowEdit && selectionMode ? (
                    <input
                      type="checkbox"
                      checked={selectedIds.has(row.id)}
                      onChange={() => toggleProductSelected(row.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-700"
                      aria-label={`Select ${row.item_code || row.title || 'product'}`}
                    />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className={productMobileFieldLabelClass}>Item Code</p>
                    <button
                      type="button"
                      onClick={() => setDetailProduct(row)}
                      className="mt-0.5 block max-w-full truncate rounded text-left text-sm font-semibold text-primary-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-400"
                    >
                      {row.item_code ? highlightMatch(row.item_code, needle) : '—'}
                    </button>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={productStatusBadgeClass(normalizeProductStatus(row.status))}>
                    {highlightMatch(normalizeProductStatus(row.status), needle)}
                  </span>
                  {showActions ? (
                    <button
                      type="button"
                      onClick={(e) => openActionMenu(row, e)}
                      className="rounded p-1.5 hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-700"
                      aria-label={`Actions for ${row.title}`}
                    >
                      <MoreVertical className="h-5 w-5 text-gray-600 dark:text-gray-400" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="mb-3 min-w-0">
                <p className={productMobileFieldLabelClass}>Title</p>
                <p className="mt-0.5 break-words text-sm font-medium text-gray-900 dark:text-gray-100">
                  {highlightMatch(row.title, needle)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <p className={productMobileFieldLabelClass}>Category</p>
                  <p className="mt-0.5 truncate text-sm text-gray-700 dark:text-gray-300">
                    {row.category ? highlightMatch(row.category, needle) : '—'}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className={productMobileFieldLabelClass}>Updated</p>
                  <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-400">
                    {formatDisplayDate(row.updated_at)}
                  </p>
                </div>
              </div>
            </article>
          ))
        )}
        {listPaginationBar}
      </div>

      <div className={`hidden lg:block ${sizeChartListTableWrapperClass}`}>
        <div className={loading && filteredProducts.length > 0 ? 'pointer-events-none opacity-70' : ''}>
          <div className={`${sizeChartListTableScrollClass} relative`}>
            <table className="min-w-full border-separate border-spacing-0 divide-y divide-gray-200 dark:divide-gray-600 [&_td:not([class*='sticky'])]:relative [&_td:not([class*='sticky'])]:z-0 [&_th:not([class*='sticky'])]:relative [&_th:not([class*='sticky'])]:z-0" aria-busy={loading}>
              <thead className="sticky top-0 z-[20] bg-gradient-to-r from-primary-700 to-primary-600 text-white">
                <tr>
                  <th
                    className={stickyItemCodeHeaderClass}
                    style={{
                      left: 0,
                      minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      {allowEdit ? (
                        <button
                          type="button"
                          onClick={toggleSelectionMode}
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors focus:outline-none focus:ring-2 focus:ring-white/70 ${
                            selectionMode
                              ? 'bg-white/20 text-white'
                              : 'text-white/80 hover:bg-white/15 hover:text-white'
                          }`}
                          aria-label={
                            selectionMode
                              ? 'Exit product selection'
                              : 'Select products from the list'
                          }
                          title={
                            selectionMode
                              ? 'Exit selection'
                              : 'Select products (use search to find, then check rows)'
                          }
                        >
                          <ListChecks className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      ) : null}
                      {allowEdit && selectionMode ? (
                        <input
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={toggleSelectAllFiltered}
                          className="h-3.5 w-3.5 shrink-0 rounded border-white/40 bg-primary-800 text-primary-600 focus:ring-white/70"
                          title="Select all in current list"
                          aria-label="Select all products in current list"
                        />
                      ) : null}
                      <span className="truncate">Item Code</span>
                    </div>
                  </th>
                  <th className="min-w-[12rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider">
                    Title
                  </th>
                  <th className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Stuff
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Category
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Type
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Retail Price
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Discount %
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Sale Price
                  </th>
                  <th className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Updated
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Status
                  </th>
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
                {loading && products.length === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
                      Loading products…
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      {hasActiveFiltersOrSearch
                        ? 'No products match your search or filters.'
                        : `No products yet.${allowEdit ? ' Click Add to create one.' : ''}`}
                    </td>
                  </tr>
                ) : (
                  paginatedProducts.map((row) => (
                    <tr key={row.id} className="group hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      <td
                        className={stickyItemCodeCellClass}
                        style={{
                          left: 0,
                          minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                        }}
                        title={row.item_code || undefined}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          {allowEdit && selectionMode ? (
                            <input
                              type="checkbox"
                              checked={selectedIds.has(row.id)}
                              onChange={() => toggleProductSelected(row.id)}
                              className="h-3.5 w-3.5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-700"
                              aria-label={`Select ${row.item_code || row.title || 'product'}`}
                            />
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setDetailProduct(row)}
                            className="block min-w-0 flex-1 truncate rounded text-left font-medium text-primary-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-400"
                          >
                            {row.item_code ? highlightMatch(row.item_code, needle) : '—'}
                          </button>
                        </div>
                      </td>
                      <td
                        className="min-w-[12rem] max-w-[20rem] truncate px-4 py-3 text-sm font-medium text-gray-900 dark:text-gray-100"
                        title={row.title}
                      >
                        {highlightMatch(row.title, needle)}
                      </td>
                      <td className="min-w-[8rem] px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.stuff ? highlightMatch(row.stuff, needle) : '—'}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.category ? highlightMatch(row.category, needle) : '—'}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.product_type ? highlightMatch(row.product_type, needle) : '—'}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {formatProductPrice(row.retail_price)}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {formatDiscountPercent(row.discount_percent)}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {formatProductPrice(row.sale_price)}
                      </td>
                      <td className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                        {formatDisplayDate(row.updated_at)}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm">
                        <span className={productStatusBadgeClass(normalizeProductStatus(row.status))}>
                          {highlightMatch(normalizeProductStatus(row.status), needle)}
                        </span>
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
                            aria-label={`Actions for ${row.title}`}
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

      <ProductEntryForm
        key={
          duplicateFrom
            ? `dup-${duplicateFrom.sourceId}-${formInstanceKey}`
            : `form-${formInstanceKey}`
        }
        open={formOpen}
        editing={editing}
        duplicateFrom={duplicateFrom}
        submitting={submitting}
        productCollectionSources={products.map((row) => ({
          id: row.id,
          title: row.title,
          item_code: row.item_code,
          collection_handles: row.collection_handles ?? '',
          updated_at: row.updated_at,
        }))}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />

      <ProductDetailModal
        open={detailProduct !== null}
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
      />

      <ProductStatusModal
        open={Boolean(statusTargets && statusTargets.length > 0)}
        products={statusTargets ?? []}
        submitting={submitting}
        onClose={() => !submitting && setStatusTargets(null)}
        onSave={handleStatusSave}
      />

      {typeof document !== 'undefined' &&
        filterOpen &&
        createPortal(
          <>
            <div
              className={`${formModalOverlayClass} lg:hidden`}
              onClick={closeFilterPanel}
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-filter-mobile-title"
            >
              <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
                <FormModalHeader
                  title="Filters"
                  titleId="product-filter-mobile-title"
                  onClose={closeFilterPanel}
                  closeAriaLabel="Close filters"
                />
                <FormModalBody>
                  {activeFilterCount > 0 ? (
                    <div className="mb-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setFilters(EMPTY_PRODUCT_FILTERS)}
                        className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
                      >
                        Clear all
                      </button>
                    </div>
                  ) : null}
                  <ProductFilterFields
                    filters={filters}
                    setFilters={setFilters}
                    filterOptions={filterOptions}
                    idSuffix="-mobile"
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
                  aria-label="Product filters"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Filters</p>
                    {activeFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setFilters(EMPTY_PRODUCT_FILTERS)}
                        className="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
                      >
                        Clear all
                      </button>
                    ) : null}
                  </div>
                  <ProductFilterFields
                    filters={filters}
                    setFilters={setFilters}
                    filterOptions={filterOptions}
                    idSuffix="-desktop"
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
              className="fixed z-[101] min-w-[120px] rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              style={{ left: actionDropdownPos.left, top: actionDropdownPos.top }}
            >
              {(() => {
                const row = products.find((x) => x.id === actionRowId)
                if (!row) return null
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        closeActionDropdown()
                        setDetailProduct(row)
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      <Eye className="h-4 w-4" aria-hidden />
                      View
                    </button>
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
                        onClick={() => {
                          closeActionDropdown()
                          openDuplicate(row)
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
                          setStatusTargets([row])
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <Tag className="h-4 w-4" aria-hidden />
                        Status
                      </button>
                    ) : null}
                    {allowEdit && normalizeProductStatus(row.status) !== PRODUCT_STATUS.updated ? (
                      <button
                        type="button"
                        disabled={creatingOnShopifyRowId === row.id}
                        onClick={() => {
                          closeActionDropdown()
                          openCreateOnShopify(row)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        {creatingOnShopifyRowId === row.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <ShoppingBag className="h-4 w-4" aria-hidden />
                        )}
                        Create on Shopify
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        closeActionDropdown()
                        setExportProduct(row)
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      <Download className="h-4 w-4" aria-hidden />
                      Export
                    </button>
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

      {shopifyCreateModal ? (
        <div
          className={formModalOverlayClass}
          role="dialog"
          aria-modal="true"
          aria-labelledby="shopify-create-modal-title"
          onClick={closeShopifyCreateModal}
        >
          <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
            {shopifyCreateModal.phase === 'creating' ? (
              <>
                <FormModalHeader
                  title="Creating on Shopify"
                  titleId="shopify-create-modal-title"
                  subtitle={shopifyCreateModal.product.title}
                  onClose={closeShopifyCreateModal}
                  closeDisabled
                />
                <FormModalBody>
                  <div className="flex flex-col items-center gap-3 py-6 text-center">
                    <Loader2 className="h-10 w-10 animate-spin text-primary-600 dark:text-primary-400" aria-hidden />
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      Matching this product’s POS Brand to the connected Shopify store and creating it as Draft…
                    </p>
                  </div>
                </FormModalBody>
              </>
            ) : null}

            {shopifyCreateModal.phase === 'success' ? (
              <>
                <FormModalHeader
                  title="Created on Shopify"
                  titleId="shopify-create-modal-title"
                  subtitle={shopifyCreateModal.product.title}
                  onClose={closeShopifyCreateModal}
                />
                <FormModalBody>
                  <div className="space-y-4">
                    <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                      <div className="min-w-0 text-sm text-emerald-900 dark:text-emerald-100">
                        <p className="font-medium">Product created successfully.</p>
                        <p className="mt-1 text-emerald-800 dark:text-emerald-200">
                          Created as <strong>Draft</strong> with sales channels enabled. Set status to Active in Shopify
                          Admin when ready to go live.
                        </p>
                      </div>
                    </div>
                    <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                      Product status set to <strong>Updated</strong>
                      {shopifyCreateModal.product.size_chart_id
                        ? '; linked size chart status set to Updated.'
                        : '.'}
                    </p>
                    {shopifyCreateModal.result.publicationsEnabled &&
                    shopifyCreateModal.result.publicationsEnabled.length > 0 ? (
                      <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                        Sales channels enabled:{' '}
                        <span className="font-mono">
                          {shopifyCreateModal.result.publicationsEnabled.join(', ')}
                        </span>
                      </p>
                    ) : null}
                    {shopifyCreateModal.result.publicationsWarning ? (
                      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        {shopifyCreateModal.result.publicationsWarning}
                      </p>
                    ) : null}
                    {shopifyCreateModal.result.collectionsJoined &&
                    shopifyCreateModal.result.collectionsJoined.length > 0 ? (
                      <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                        Added to collections:{' '}
                        <span className="font-mono">{shopifyCreateModal.result.collectionsJoined.join(', ')}</span>
                      </p>
                    ) : null}
                    {shopifyCreateModal.result.collectionsWarning ? (
                      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        {shopifyCreateModal.result.collectionsWarning}
                      </p>
                    ) : null}
                    {shopifyCreateModal.result.sizeChartMetafield === 'set' ? (
                      <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                        Size chart image saved to Shopify metafield <span className="font-mono">custom.products_size_chart</span>.
                      </p>
                    ) : null}
                    {shopifyCreateModal.result.sizeChartMetafield === 'failed' &&
                    shopifyCreateModal.result.sizeChartWarning ? (
                      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        Product created, but size chart metafield failed: {shopifyCreateModal.result.sizeChartWarning}
                      </p>
                    ) : null}
                    <dl className="space-y-2 text-sm">
                      {shopifyCreateModal.result.brand ? (
                        <div>
                          <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Brand
                          </dt>
                          <dd className="mt-0.5 text-gray-900 dark:text-gray-100">{shopifyCreateModal.result.brand}</dd>
                        </div>
                      ) : null}
                      {shopifyCreateModal.result.storeName ? (
                        <div>
                          <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                            Store
                          </dt>
                          <dd className="mt-0.5 text-gray-900 dark:text-gray-100">{shopifyCreateModal.result.storeName}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Shopify title
                        </dt>
                        <dd className="mt-0.5 text-gray-900 dark:text-gray-100">{shopifyCreateModal.result.title}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          Handle
                        </dt>
                        <dd className="mt-0.5 font-mono text-gray-900 dark:text-gray-100">{shopifyCreateModal.result.handle}</dd>
                      </div>
                    </dl>
                  </div>
                </FormModalBody>
                <FormModalFooter className="justify-end">
                  <button type="button" onClick={closeShopifyCreateModal} className={formModalSecondaryButtonClass}>
                    Close
                  </button>
                  <a
                    href={shopifyCreateModal.result.adminUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={formModalPrimaryButtonClass}
                  >
                    Open in Shopify
                  </a>
                </FormModalFooter>
              </>
            ) : null}

            {shopifyCreateModal.phase === 'error' ? (
              <>
                <FormModalHeader
                  title="Shopify create failed"
                  titleId="shopify-create-modal-title"
                  subtitle={shopifyCreateModal.product.title}
                  onClose={closeShopifyCreateModal}
                />
                <FormModalBody>
                  <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                    {shopifyCreateModal.message}
                  </p>
                </FormModalBody>
                <FormModalFooter className="justify-end">
                  <button type="button" onClick={closeShopifyCreateModal} className={formModalSecondaryButtonClass}>
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => openCreateOnShopify(shopifyCreateModal.product)}
                    className={formModalPrimaryButtonClass}
                  >
                    Try again
                  </button>
                </FormModalFooter>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {bulkShopifyCreateModal ? (
        <div
          className={formModalOverlayClass}
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-shopify-create-modal-title"
          onClick={closeBulkShopifyCreateModal}
        >
          <div className={`${formModalPanelClass} max-w-lg`} onClick={(e) => e.stopPropagation()}>
            {bulkShopifyCreateModal.phase === 'confirm' ? (
              <>
                <FormModalHeader
                  title="Create on Shopify"
                  titleId="bulk-shopify-create-modal-title"
                  subtitle={`${bulkShopifyCreateModal.products.length} selected product${
                    bulkShopifyCreateModal.products.length === 1 ? '' : 's'
                  }`}
                  onClose={closeBulkShopifyCreateModal}
                />
                <FormModalBody>
                  <div className="space-y-3 text-sm text-gray-700 dark:text-gray-200">
                    <p>
                      Each selected product is created as <strong>Draft</strong> on the Shopify store that matches its
                      POS Brand, with sales channels enabled. Mixed Brands go to their matching stores. Product and
                      linked size chart status become <strong>Updated</strong> after a successful create. Already{' '}
                      <strong>Updated</strong> products in the selection are skipped.
                    </p>
                    <p className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-600 dark:border-gray-600 dark:bg-gray-700/40 dark:text-gray-300">
                      Queue: {bulkShopifyCreateModal.products.length} selected product
                      {bulkShopifyCreateModal.products.length === 1 ? '' : 's'}.
                    </p>
                  </div>
                </FormModalBody>
                <FormModalFooter className="justify-end">
                  <button
                    type="button"
                    onClick={closeBulkShopifyCreateModal}
                    className={formModalSecondaryButtonClass}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void runBulkCreateOnShopify(bulkShopifyCreateModal.products)}
                    className={formModalPrimaryButtonClass}
                  >
                    Create on Shopify
                  </button>
                </FormModalFooter>
              </>
            ) : null}

            {bulkShopifyCreateModal.phase === 'running' ? (
              <>
                <FormModalHeader
                  title="Creating on Shopify"
                  titleId="bulk-shopify-create-modal-title"
                  subtitle={`${bulkShopifyCreateModal.index + 1} of ${bulkShopifyCreateModal.products.length}`}
                  onClose={closeBulkShopifyCreateModal}
                  closeDisabled
                />
                <FormModalBody>
                  <div className="flex flex-col items-center gap-3 py-4 text-center">
                    <Loader2 className="h-10 w-10 animate-spin text-primary-600 dark:text-primary-400" aria-hidden />
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                      {bulkShopifyCreateModal.products[bulkShopifyCreateModal.index]?.title ||
                        bulkShopifyCreateModal.products[bulkShopifyCreateModal.index]?.item_code ||
                        'Creating…'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Created {bulkShopifyCreateModal.succeeded.length} · Failed{' '}
                      {bulkShopifyCreateModal.failed.length}
                    </p>
                  </div>
                </FormModalBody>
              </>
            ) : null}

            {bulkShopifyCreateModal.phase === 'done' ? (
              <>
                <FormModalHeader
                  title="Bulk create finished"
                  titleId="bulk-shopify-create-modal-title"
                  subtitle={`${bulkShopifyCreateModal.succeeded.length} created · ${bulkShopifyCreateModal.failed.length} failed`}
                  onClose={closeBulkShopifyCreateModal}
                />
                <FormModalBody>
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
                      <CheckCircle2
                        className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden
                      />
                      <p className="text-sm text-emerald-900 dark:text-emerald-100">
                        <strong>{bulkShopifyCreateModal.succeeded.length}</strong> product
                        {bulkShopifyCreateModal.succeeded.length === 1 ? '' : 's'} created on Shopify. Status set to{' '}
                        <strong>Updated</strong> (linked size charts too when present).
                      </p>
                    </div>
                    {bulkShopifyCreateModal.failed.length > 0 ? (
                      <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
                        <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                          {bulkShopifyCreateModal.failed.length} failed
                        </p>
                        <ul className="space-y-2 text-xs text-amber-800 dark:text-amber-200">
                          {bulkShopifyCreateModal.failed.map((entry) => (
                            <li key={entry.product.id}>
                              <span className="font-medium">
                                {entry.product.title || entry.product.item_code || entry.product.id}
                              </span>
                              <span className="block text-amber-700 dark:text-amber-300">{entry.message}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                </FormModalBody>
                <FormModalFooter className="justify-end">
                  <button
                    type="button"
                    onClick={closeBulkShopifyCreateModal}
                    className={formModalPrimaryButtonClass}
                  >
                    Close
                  </button>
                </FormModalFooter>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <LaamExportModal
        open={laamExportOpen}
        productIds={productsForToolbarExport.map((row) => row.id)}
        selectedCount={selectedIds.size}
        onClose={() => setLaamExportOpen(false)}
      />

      <ProductExportModal product={exportProduct} onClose={() => setExportProduct(null)} />

      {deleteTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete product?"
              subtitle={deleteTarget.title}
              onClose={() => !submitting && setDeleteTarget(null)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Remove <strong className="text-gray-900 dark:text-white">{deleteTarget.title}</strong>? This cannot be
                undone.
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
