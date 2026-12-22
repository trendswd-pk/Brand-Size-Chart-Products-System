'use client'

import { useEffect, useMemo, useRef, useState, type SelectHTMLAttributes } from 'react'
import { ChevronDown, ExternalLink } from 'lucide-react'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import {
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalOverlayClass,
  formModalPanelClass,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import {
  sizeChartTabButtonClass,
  sizeChartTabListClass,
  sizeChartCheckboxClass,
} from '@/components/size-chart/sizeChartStyles'
import {
  buildShopifyBodyHtml,
  emptyDescriptionData,
  garmentLengthFieldLabel,
  getDescriptionGarmentTypeRows,
  withAutoDescriptionFields,
  type ProductDescriptionData,
} from '@/lib/productDescriptionHtml'
import {
  emptyProductVariantsData,
  normalizeProductCategory,
  PRODUCT_CATEGORY_OPTIONS,
  resolveSizeChartCategory,
  syncProductVariantRows,
  type ProductVariantsData,
} from '@/lib/productVariants'
import { lookupPosStockByItemCode, mapPosStockCategoryToProduct } from '@/lib/posStockProductLookup'
import ProductVariantsTab from '@/components/products-details/ProductVariantsTab'
import type { ProductDetail, ProductDetailInput, ProductStatus } from '@/lib/productDetails'
import {
  DEFAULT_NEW_PRODUCT_COLLECTION_HANDLE,
  ensureCollectionHandles,
  formatCollectionHandles,
  PRODUCT_STATUS,
} from '@/lib/productDetails'
import {
  fetchSizeChartById,
  fetchSizeCharts,
  updateSizeChart,
  type GarmentType,
  type SizeChart,
} from '@/lib/sizeCharts'
import { applyWaistDefaultsToMeasurements } from '@/lib/sizeChartWaistDefaults'
import {
  buildDescriptionPrefillFromSizeChart,
  findSizeChartForItemCode,
  itemCodeTrailingNumber,
  sizeChartMatchesBrand,
} from '@/lib/productSizeChartPrefill'
import { normalizeBrandKey } from '@/lib/shopifyBrandMatch'
import ShopifyCollectionMultiSelect, {
  type ProductCollectionSource,
} from '@/components/products-details/ShopifyCollectionMultiSelect'
import PosStockItemCodeSelect from '@/components/products-details/PosStockItemCodeSelect'
import SizeChartDetailModal from '@/components/size-chart/SizeChartDetailModal'
import {
  fetchSizeChartBrandCatalog,
  matchBrandToCatalogOption,
  type SizeChartBrandOption,
} from '@/lib/sizeChartBrandOptions'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const selectClass = `${inputClass} appearance-none pr-9 leading-5`

function FormSelect({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative min-w-0">
      <select {...props} className={className}>
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-400"
        aria-hidden
      />
    </div>
  )
}

const textareaClass =
  'box-border min-h-[88px] w-full resize-y px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const fieldLabelRowClass = 'mb-1 flex h-6 items-center gap-1.5'
const fieldLabelClass = 'text-sm font-medium leading-6 text-gray-700 dark:text-gray-300'

/** Single scroll on modal body — avoid nested overflow that squeezes form width. */
const productFormTabPanelClass = 'min-w-0 w-full pt-4 min-h-[26rem] sm:min-h-[30rem]'
const productFormBodyClass =
  'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-x-hidden [scrollbar-gutter:stable]'

const PRODUCT_FORM_TABS = [
  { id: 'details', label: 'Details' },
  { id: 'description', label: 'Description' },
  { id: 'variants', label: 'Variants' },
] as const

type ProductFormTabId = (typeof PRODUCT_FORM_TABS)[number]['id']

/** Prefill for Duplicate: only Description + Shopify Collections are copied. */
export type ProductDuplicatePrefill = {
  sourceId: string
  description_data: ProductDescriptionData
  collection_handles: string
}

export type ProductEntryFormProps = {
  open: boolean
  editing: ProductDetail | null
  duplicateFrom?: ProductDuplicatePrefill | null
  submitting?: boolean
  /** Current Products Details list — used to copy collections from another product. */
  productCollectionSources?: ProductCollectionSource[]
  onClose: () => void
  onSubmit: (values: ProductDetailInput) => Promise<void>
}

const EMPTY_VALUES: ProductDetailInput = {
  title: '',
  item_code: '',
  stuff: '',
  product_type: '',
  category: '',
  status: PRODUCT_STATUS.pending,
  discount_percent: '',
  sale_price: '',
  retail_price: '',
  variant_grams: '',
  size_chart_id: '',
  collection_handles: DEFAULT_NEW_PRODUCT_COLLECTION_HANDLE,
}

function valuesFromEditing(editing: ProductDetail): ProductDetailInput {
  return {
    title: editing.title,
    item_code: editing.item_code,
    stuff: editing.stuff,
    product_type: editing.product_type,
    category: editing.category,
    status: editing.status,
    discount_percent: priceInputValue(editing.discount_percent),
    sale_price: priceInputValue(editing.sale_price),
    retail_price: priceInputValue(editing.retail_price),
    variant_grams: priceInputValue(editing.variant_grams),
    size_chart_id: editing.size_chart_id ?? '',
    // Last saved collections only — never re-apply the new-product new-arrival default.
    collection_handles: formatCollectionHandles(editing.collection_handles ?? ''),
  }
}

function valuesFromDuplicate(duplicateFrom: ProductDuplicatePrefill): ProductDetailInput {
  return {
    ...EMPTY_VALUES,
    collection_handles: ensureCollectionHandles(duplicateFrom.collection_handles ?? '', [
      DEFAULT_NEW_PRODUCT_COLLECTION_HANDLE,
    ]),
  }
}

function initialFormValues(
  editing: ProductDetail | null,
  duplicateFrom: ProductDuplicatePrefill | null
): ProductDetailInput {
  if (editing) return valuesFromEditing(editing)
  if (duplicateFrom) return valuesFromDuplicate(duplicateFrom)
  return EMPTY_VALUES
}

function priceInputValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  return String(value)
}

function discountedSalePriceValue(retailRaw: string | number | null | undefined, discountRaw: string | number | null | undefined): string {
  const retail = Number(retailRaw ?? '')
  const discount = Number(discountRaw ?? '')
  if (!Number.isFinite(retail) || retail < 0) return ''
  const safeDiscount = Number.isFinite(discount) ? Math.min(Math.max(discount, 0), 100) : 0
  const sale = retail - (retail * safeDiscount) / 100
  const rounded = Math.round(sale * 100) / 100
  return rounded.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

/** Title Type: drop the first word (e.g. `Kids Wear` → `Wear`). Single-word types stay as-is. */
function typeForTitle(productType: string | null | undefined): string {
  const parts = String(productType ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return ''
  if (parts.length === 1) return parts[0]
  return parts.slice(1).join(' ')
}

function buildAutoProductTitle(
  productType: string | null | undefined,
  stuff: string | null | undefined,
  itemCode: string | null | undefined
): string {
  const type = typeForTitle(productType)
  const stuffText = String(stuff ?? '').trim()
  const code = itemCodeTrailingNumber(String(itemCode ?? ''))
  const left = [stuffText, type].filter(Boolean).join(' ')
  if (!left && !code) return ''
  if (!code) return left
  if (!left) return code
  return `${left} | ${code}`
}

export default function ProductEntryForm({
  open,
  editing,
  duplicateFrom = null,
  submitting = false,
  productCollectionSources = [],
  onClose,
  onSubmit,
}: ProductEntryFormProps) {
  const { garmentTypeRows, styleSetRows, sizesForCategory } = useSizeVariants()
  const [values, setValues] = useState<ProductDetailInput>(() =>
    initialFormValues(editing, duplicateFrom)
  )
  const [descriptionData, setDescriptionData] = useState<ProductDescriptionData>(() => {
    if (editing) return withAutoDescriptionFields(editing.description_data, garmentTypeRows)
    if (duplicateFrom) {
      return withAutoDescriptionFields(structuredClone(duplicateFrom.description_data), garmentTypeRows)
    }
    return emptyDescriptionData(garmentTypeRows)
  })
  const [variantsData, setVariantsData] = useState<ProductVariantsData>(() =>
    editing ? editing.variants_data : emptyProductVariantsData()
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [brand, setBrand] = useState('')
  const [posBrandFromItemCode, setPosBrandFromItemCode] = useState('')
  const [brandOptions, setBrandOptions] = useState<SizeChartBrandOption[]>([])
  const [brandOptionsLoading, setBrandOptionsLoading] = useState(false)
  const [brandOptionsError, setBrandOptionsError] = useState('')
  const [activeTab, setActiveTab] = useState<ProductFormTabId>('details')
  const [sizeChartOptions, setSizeChartOptions] = useState<SizeChart[]>([])
  const [sizeChartsLoading, setSizeChartsLoading] = useState(false)
  const [sizeChartPreview, setSizeChartPreview] = useState<SizeChart | null>(null)
  const [sizeChartPreviewLoading, setSizeChartPreviewLoading] = useState(false)
  const [applyingWaistDefaults, setApplyingWaistDefaults] = useState(false)
  /** When checked (default), Size Chart is required; uncheck to save without a chart. */
  const [sizeChartRequired, setSizeChartRequired] = useState(() =>
    editing ? editing.size_chart_required : true
  )
  const categorySeedRef = useRef('')
  const editingSeedRef = useRef<string | null>(null)
  const posStockDetailsSeedRef = useRef('')
  const sizeChartItemCodeMatchRef = useRef('')
  /** Auto item-code→chart prefill runs at most once per form open (edit never auto-rewrites description). */
  const autoDescriptionPrefillDoneRef = useRef(Boolean(editing))
  const itemCodeRef = useRef('')
  const titleManuallyEditedRef = useRef(Boolean(editing))
  itemCodeRef.current = String(values.item_code ?? '').trim()

  const sizeChartCategory = resolveSizeChartCategory(String(values.category ?? ''))
  const sizeChartPreviewLabels = sizeChartCategory ? sizesForCategory(sizeChartCategory) : []
  const sizeChartsForBrand = useMemo(() => {
    if (!normalizeBrandKey(brand)) return []
    const matched = sizeChartOptions.filter((chart) => sizeChartMatchesBrand(chart.brand, brand))
    const linkedId = String(values.size_chart_id ?? '').trim()
    if (linkedId && !matched.some((chart) => chart.id === linkedId)) {
      const linked = sizeChartOptions.find((chart) => chart.id === linkedId)
      if (linked) return [linked, ...matched]
    }
    return matched
  }, [brand, sizeChartOptions, values.size_chart_id])

  const openLinkedSizeChartPreview = async () => {
    const chartId = String(values.size_chart_id ?? '').trim()
    if (!chartId || sizeChartPreviewLoading) return
    const fromOptions = sizeChartOptions.find((chart) => chart.id === chartId) ?? null
    if (fromOptions) {
      setSizeChartPreview(fromOptions)
      return
    }
    setSizeChartPreviewLoading(true)
    try {
      const chart = await fetchSizeChartById(chartId)
      if (chart) setSizeChartPreview(chart)
    } catch {
      /* keep product form open; preview simply does not open */
    } finally {
      setSizeChartPreviewLoading(false)
    }
  }

  const handlePreviewWaistDefaults = async (chart: SizeChart, garmentType: GarmentType) => {
    if (chart.category !== 'women' || applyingWaistDefaults) return
    setApplyingWaistDefaults(true)
    try {
      const sizes = chart.selected_sizes[garmentType] ?? []
      const measurements = applyWaistDefaultsToMeasurements(chart.measurements, garmentType, sizes)
      const updated = await updateSizeChart(chart.id, {
        article_code: chart.article_code,
        brand: chart.brand,
        category: chart.category,
        garment_types: chart.garment_types,
        selected_sizes: chart.selected_sizes,
        measurements,
      })
      setSizeChartPreview(updated)
      setSizeChartOptions((prev) =>
        prev.map((row) => (row.id === updated.id ? updated : row))
      )
    } finally {
      setApplyingWaistDefaults(false)
    }
  }

  useEffect(() => {
    if (!open) {
      categorySeedRef.current = ''
      editingSeedRef.current = null
      posStockDetailsSeedRef.current = ''
      sizeChartItemCodeMatchRef.current = ''
      autoDescriptionPrefillDoneRef.current = false
      titleManuallyEditedRef.current = false
      setValues(EMPTY_VALUES)
      setDescriptionData(emptyDescriptionData(garmentTypeRows))
      setVariantsData(emptyProductVariantsData())
      setFormError(null)
      setBrand('')
      setPosBrandFromItemCode('')
      setActiveTab('details')
      setSizeChartPreview(null)
      setSizeChartPreviewLoading(false)
      setSizeChartRequired(true)
      return
    }
    setFormError(null)

    const editingKey = editing?.id ?? (duplicateFrom ? `dup-${duplicateFrom.sourceId}` : '__new__')
    if (editingSeedRef.current === editingKey) return
    editingSeedRef.current = editingKey
    setBrand('')
    setPosBrandFromItemCode('')
    posStockDetailsSeedRef.current = ''
    sizeChartItemCodeMatchRef.current = ''
    autoDescriptionPrefillDoneRef.current = false
    setSizeChartRequired(editing ? editing.size_chart_required : true)

    if (editing) {
      setValues(valuesFromEditing(editing))
      titleManuallyEditedRef.current = true
      // Saved description wins — never re-run size-chart auto-prefill on edit open.
      autoDescriptionPrefillDoneRef.current = true
      setDescriptionData(withAutoDescriptionFields(editing.description_data, garmentTypeRows))
      setVariantsData(editing.variants_data)
    } else if (duplicateFrom) {
      // Duplicate: keep Description + Collections only; everything else starts blank.
      // New Arrival stays selected — duplicated/old sets often omit it.
      setValues(valuesFromDuplicate(duplicateFrom))
      titleManuallyEditedRef.current = false
      autoDescriptionPrefillDoneRef.current = true
      setDescriptionData(
        withAutoDescriptionFields(
          structuredClone(duplicateFrom.description_data),
          garmentTypeRows
        )
      )
      setVariantsData(emptyProductVariantsData())
      setActiveTab('details')
    } else {
      setValues(EMPTY_VALUES)
      titleManuallyEditedRef.current = false
      setDescriptionData(emptyDescriptionData(garmentTypeRows))
      setVariantsData(emptyProductVariantsData())
    }
  }, [open, editing, duplicateFrom, garmentTypeRows])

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

  useEffect(() => {
    if (open) setActiveTab('details')
  }, [open])

  useEffect(() => {
    if (!open) {
      setSizeChartOptions([])
      setSizeChartsLoading(false)
      return
    }
    // Wait until category is known. Do not clear size_chart_id here — on edit open the
    // category seeds one tick later, and clearing would drop a saved link.
    if (!sizeChartCategory) {
      setSizeChartOptions([])
      setSizeChartsLoading(false)
      return
    }

    let cancelled = false
    setSizeChartsLoading(true)
    void (async () => {
      try {
        const charts = await fetchSizeCharts(sizeChartCategory)
        if (cancelled) return

        // Prefer current form value; fall back to editing record while the form is seeding.
        const linkedId =
          String(values.size_chart_id ?? '').trim() || String(editing?.size_chart_id ?? '').trim()
        let options = charts
        if (linkedId && !options.some((chart) => chart.id === linkedId)) {
          const linked = await fetchSizeChartById(linkedId)
          if (cancelled) return
          if (linked) {
            if (linked.category === sizeChartCategory) {
              options = [linked, ...options]
            } else {
              // Linked chart belongs to the other category — drop the stale link.
              setValues((prev) =>
                String(prev.size_chart_id ?? '').trim() === linkedId
                  ? { ...prev, size_chart_id: '' }
                  : prev
              )
            }
          }
        }

        setSizeChartOptions(options)
      } catch {
        if (!cancelled) setSizeChartOptions([])
      } finally {
        if (!cancelled) setSizeChartsLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
    // values.size_chart_id intentionally omitted — re-fetch on open/category only; linked id
    // is read from editing + current values inside the effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoid refetch loop on every field keystroke
  }, [open, sizeChartCategory, editing?.size_chart_id])

  useEffect(() => {
    if (!open) {
      categorySeedRef.current = ''
      return
    }
    const normalized = normalizeProductCategory(values.category ?? '')
    if (!normalized) return
    const nextCategory = resolveSizeChartCategory(normalized)
    if (!nextCategory) return

    const prevNormalized = categorySeedRef.current
    const prevCategory = prevNormalized ? resolveSizeChartCategory(prevNormalized) : null
    categorySeedRef.current = normalized

    if (prevCategory && prevCategory !== nextCategory) {
      setVariantsData((prev) => ({
        ...prev,
        sizes: [],
        rows: syncProductVariantRows(prev.colors, [], prev.rows),
      }))
      // Kids: no top/bottom length fields — clear any Women length autofill.
      if (nextCategory === 'kids') {
        setDescriptionData((prev) => {
          const garment_lengths: Record<string, string> = { ...prev.garment_lengths }
          for (const key of Object.keys(garment_lengths)) garment_lengths[key] = ''
          return { ...prev, garment_lengths }
        })
      }
    }
  }, [open, values.category])

  useEffect(() => {
    if (!open) return
    // Wait until the form has been seeded for this open/edit cycle so a previous
    // product's item code cannot trigger a POS Stock autofill race.
    if (!editingSeedRef.current) return

    const itemCode = String(values.item_code ?? '').trim()
    if (!itemCode) {
      posStockDetailsSeedRef.current = ''
      setPosBrandFromItemCode('')
      return
    }
    if (posStockDetailsSeedRef.current === itemCode) return

    const isEditingSameItemCode =
      editing != null &&
      editingSeedRef.current === editing.id &&
      String(editing.item_code ?? '').trim() === itemCode

    let cancelled = false
    const requestedCode = itemCode
    void (async () => {
      try {
        // On edit, force a fresh POS Stock fetch so Retail / Discount match the latest
        // POS Stock page values (cache can otherwise keep the first connection forever).
        // Always prefer a fresh by-name POS fetch so Details/Variants stay in sync with POS Stock.
        const summary = await lookupPosStockByItemCode(requestedCode, {
          force: true,
        })
        if (cancelled) return
        // Ignore late responses if the user already changed the item code.
        if (itemCodeRef.current !== requestedCode) return
        posStockDetailsSeedRef.current = requestedCode

        // POS row not found — keep whatever is already on the form (saved edit prices).
        if (!summary) return

        setPosBrandFromItemCode(summary.brand)

        setValues((prev) => {
          if (String(prev.item_code ?? '').trim() !== requestedCode) return prev
          if (isEditingSameItemCode) {
            return {
              ...prev,
              retail_price:
                summary.retail_price !== null
                  ? priceInputValue(summary.retail_price)
                  : prev.retail_price,
              discount_percent:
                summary.discount_percent !== null
                  ? priceInputValue(summary.discount_percent)
                  : prev.discount_percent,
            }
          }
          return {
            ...prev,
            stuff: summary.stuff || prev.stuff,
            product_type: summary.product_type || prev.product_type,
            retail_price:
              summary.retail_price !== null ? priceInputValue(summary.retail_price) : prev.retail_price,
            discount_percent:
              summary.discount_percent !== null
                ? priceInputValue(summary.discount_percent)
                : prev.discount_percent,
            category: prev.category || mapPosStockCategoryToProduct(summary.category) || prev.category,
          }
        })
      } catch {
        // POS Stock lookup is optional for product details.
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, editing, values.item_code])

  useEffect(() => {
    if (!open || !posBrandFromItemCode) return
    const nextBrand = matchBrandToCatalogOption(posBrandFromItemCode, brandOptions)
    if (!nextBrand) return
    setBrand(nextBrand)
  }, [open, posBrandFromItemCode, brandOptions])

  useEffect(() => {
    if (!open) return
    const detailsDiscount = String(values.discount_percent ?? '')
    setVariantsData((prev) =>
      prev.discount_percent === detailsDiscount ? prev : { ...prev, discount_percent: detailsDiscount }
    )
  }, [open, values.discount_percent])

  useEffect(() => {
    if (!open) return
    const nextSale = discountedSalePriceValue(values.retail_price, values.discount_percent)
    setValues((prev) => (String(prev.sale_price ?? '') === nextSale ? prev : { ...prev, sale_price: nextSale }))
  }, [open, values.retail_price, values.discount_percent])

  useEffect(() => {
    if (!open || titleManuallyEditedRef.current) return
    const nextTitle = buildAutoProductTitle(values.product_type, values.stuff, values.item_code)
    setValues((prev) => (String(prev.title ?? '') === nextTitle ? prev : { ...prev, title: nextTitle }))
  }, [open, values.product_type, values.stuff, values.item_code])

  const activeGarmentTypeRows = useMemo(
    () => getDescriptionGarmentTypeRows(garmentTypeRows, descriptionData),
    [garmentTypeRows, descriptionData]
  )

  const descriptionWithAutoFields = useMemo(
    () => withAutoDescriptionFields(descriptionData, garmentTypeRows),
    [descriptionData, garmentTypeRows]
  )

  const previewHtml = useMemo(
    () => buildShopifyBodyHtml(values.title ?? '', activeGarmentTypeRows, descriptionWithAutoFields),
    [values.title, activeGarmentTypeRows, descriptionWithAutoFields]
  )

  // Auto-link Size Chart from Item Code / POS Name within the selected Brand + category.
  // Description prefill: only on first auto-link for a new product. Edit / duplicate keep
  // saved description forever unless the user manually changes Size Chart.
  useEffect(() => {
    if (!open) {
      sizeChartItemCodeMatchRef.current = ''
      return
    }
    if (!editingSeedRef.current) return
    // Skip auto-link when Size Chart is optional (checkbox unchecked).
    if (!sizeChartRequired) return

    const itemCode = String(values.item_code ?? '').trim()
    if (!itemCode || !sizeChartCategory || !normalizeBrandKey(brand) || sizeChartsLoading) return
    if (sizeChartOptions.length === 0) return

    const matchKey = `${itemCode}::${sizeChartCategory}::${normalizeBrandKey(brand)}`
    if (sizeChartItemCodeMatchRef.current === matchKey) return

    const currentChartId = String(values.size_chart_id ?? '').trim()
    const editingSameItemCode =
      editing != null && String(editing.item_code ?? '').trim() === itemCode

    // Keep a saved edit link on open. Re-match when the user changes Item Code or Brand.
    if (editingSameItemCode && currentChartId) {
      sizeChartItemCodeMatchRef.current = matchKey
      return
    }

    const match = findSizeChartForItemCode(sizeChartOptions, itemCode, brand)
    sizeChartItemCodeMatchRef.current = matchKey

    if (!match) {
      if (currentChartId) {
        const current = sizeChartOptions.find((chart) => chart.id === currentChartId)
        if (!current || !sizeChartMatchesBrand(current.brand, brand)) {
          setValues((prev) =>
            String(prev.size_chart_id ?? '').trim() === currentChartId
              ? { ...prev, size_chart_id: '' }
              : prev
          )
        }
      }
      return
    }

    if (currentChartId === match.id) return

    setValues((prev) => ({ ...prev, size_chart_id: match.id }))

    // Edit/duplicate: description already loaded — never rewrite from chart on auto-match.
    if (editing || autoDescriptionPrefillDoneRef.current) return

    autoDescriptionPrefillDoneRef.current = true
    const prefill = buildDescriptionPrefillFromSizeChart(match, garmentTypeRows, {
      category: sizeChartCategory,
    })
    setDescriptionData((prev) =>
      withAutoDescriptionFields(
        {
          ...prev,
          selected_garment_types: prefill.selected_garment_types,
          garment_lengths:
            sizeChartCategory === 'kids'
              ? Object.fromEntries(Object.keys(prev.garment_lengths).map((key) => [key, '']))
              : {
                  ...prev.garment_lengths,
                  ...prefill.garment_lengths,
                },
        },
        garmentTypeRows
      )
    )
  }, [
    open,
    editing,
    brand,
    sizeChartRequired,
    values.item_code,
    values.size_chart_id,
    sizeChartCategory,
    sizeChartsLoading,
    sizeChartOptions,
    garmentTypeRows,
  ])

  if (!open) return null

  const submitForm = async (): Promise<boolean> => {
    setFormError(null)
    if (sizeChartRequired && !String(values.size_chart_id ?? '').trim()) {
      setFormError('Size Chart is required. Uncheck the Size Chart box to save without one.')
      setActiveTab('details')
      return false
    }
    try {
      await onSubmit({
        ...values,
        size_chart_required: sizeChartRequired,
        // Persist the current selection as-is. Edit/update must not re-attach new-arrival.
        collection_handles: formatCollectionHandles(values.collection_handles),
        description_data: descriptionWithAutoFields,
        variants_data: variantsData,
      })
      return true
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save product.'
      setFormError(message)
      if (/\bis required\b/i.test(message)) setActiveTab('details')
      return false
    }
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    void (await submitForm())
  }

  const handleSaveAndClose = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    if (submitting) return
    const ok = await submitForm()
    if (!ok) return
    onClose()
  }

  const setGarmentMaterial = (slug: string, value: string) => {
    setDescriptionData((prev) =>
      withAutoDescriptionFields(
        {
          ...prev,
          garment_materials: { ...prev.garment_materials, [slug]: value },
        },
        garmentTypeRows
      )
    )
  }

  const setGarmentLength = (slug: string, value: string) => {
    setDescriptionData((prev) => ({
      ...prev,
      garment_lengths: { ...prev.garment_lengths, [slug]: value },
    }))
  }

  const applySizeChartDescriptionPrefill = (chart: SizeChart | null | undefined) => {
    if (!chart) return
    autoDescriptionPrefillDoneRef.current = true
    const prefill = buildDescriptionPrefillFromSizeChart(chart, garmentTypeRows, {
      category: sizeChartCategory,
    })
    setDescriptionData((prev) =>
      withAutoDescriptionFields(
        {
          ...prev,
          selected_garment_types: prefill.selected_garment_types,
          garment_lengths:
            sizeChartCategory === 'kids'
              ? Object.fromEntries(Object.keys(prev.garment_lengths).map((key) => [key, '']))
              : {
                  ...prev.garment_lengths,
                  ...prefill.garment_lengths,
                },
        },
        garmentTypeRows
      )
    )
  }

  const handleSizeChartChange = (chartId: string) => {
    setValues((prev) => ({ ...prev, size_chart_id: chartId }))
    if (!chartId.trim()) return
    // Manual Size Chart change intentionally refreshes description from that chart.
    const fromOptions = sizeChartOptions.find((chart) => chart.id === chartId)
    if (fromOptions) {
      applySizeChartDescriptionPrefill(fromOptions)
      return
    }
    void fetchSizeChartById(chartId)
      .then((chart) => applySizeChartDescriptionPrefill(chart))
      .catch(() => {
        /* ignore — chart link still saved; description stays as-is */
      })
  }

  const toggleDescriptionGarmentType = (slug: string, checked: boolean) => {
    setDescriptionData((prev) => {
      const selected = new Set(prev.selected_garment_types)
      if (checked) selected.add(slug)
      else selected.delete(slug)
      const known = new Set(garmentTypeRows.map((row) => row.slug))
      const next = {
        ...prev,
        selected_garment_types: [
          ...garmentTypeRows.map((row) => row.slug).filter((value) => selected.has(value)),
          ...prev.selected_garment_types.filter((value) => !known.has(value) && selected.has(value)),
        ],
      }
      return withAutoDescriptionFields(next, garmentTypeRows)
    })
  }

  return (
    <>
    <div className={formModalOverlayClass} role="dialog" aria-modal="true">
      <div className={`${formModalPanelClass} w-full min-w-0 max-w-4xl`} onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleFormSubmit} className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
          <FormModalHeader
            title={editing ? 'Edit Product' : duplicateFrom ? 'Duplicate Product' : 'Add Product'}
            subtitle={
              duplicateFrom
                ? 'Description and Shopify Collections are copied. Fill the rest and save as a new product.'
                : undefined
            }
            onClose={onClose}
            closeDisabled={submitting}
          />
          <FormModalBody className={productFormBodyClass}>
            {formError ? (
              <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                {formError}
              </p>
            ) : null}

            <div className={sizeChartTabListClass} role="tablist" aria-label="Product form sections">
              {PRODUCT_FORM_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={sizeChartTabButtonClass(activeTab === tab.id)}
                  onClick={() => setActiveTab(tab.id)}
                  disabled={submitting}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'details' ? (
              <div className={`${productFormTabPanelClass} space-y-4`} role="tabpanel">
                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-brand" className={fieldLabelClass}>
                        Brand <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <FormSelect
                      id="product-brand"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className={selectClass}
                      disabled={submitting || brandOptionsLoading}
                      autoFocus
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
                    </FormSelect>
                    {brandOptionsError ? (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{brandOptionsError}</p>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-item-code" className={fieldLabelClass}>
                        Item Code <span className="text-red-500">*</span>
                      </label>
                      <FieldInfoIcon
                        ariaLabel="Item Code help"
                        title="Search unique POS Stock Name values as you type. Selecting a name fills Brand from that POS Stock row."
                      >
                        Search unique POS Stock Name values as you type. Selecting a name fills Brand from that POS Stock row.
                      </FieldInfoIcon>
                    </div>
                    <PosStockItemCodeSelect
                      id="product-item-code"
                      open={open}
                      value={String(values.item_code ?? '')}
                      onChange={(next) => setValues((prev) => ({ ...prev, item_code: next }))}
                      disabled={submitting}
                      required
                    />
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-title" className={fieldLabelClass}>
                        Title <span className="text-red-500">*</span>
                      </label>
                      <FieldInfoIcon
                        ariaLabel="Details fields help"
                        title="Details fields are required except Size Chart when its checkbox is unchecked. Title is used as the bold header line in Shopify description. Category drives Variants size presets and which size charts you can link."
                      >
                        Details fields are required except Size Chart when its checkbox is unchecked. Title is used as
                        the bold header line in Shopify description. Category drives Variants size presets and which
                        size charts you can link.
                      </FieldInfoIcon>
                    </div>
                    <input
                      id="product-title"
                      type="text"
                      value={values.title}
                      onChange={(e) => {
                        titleManuallyEditedRef.current = true
                        setValues((prev) => ({ ...prev, title: e.target.value }))
                      }}
                      placeholder="Auto: Stuff + Type (skip first word) | Code"
                      className={inputClass}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-category" className={fieldLabelClass}>
                        Category <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <FormSelect
                      id="product-category"
                      value={normalizeProductCategory(values.category ?? '')}
                      onChange={(e) => {
                        const nextCategory = e.target.value
                        setValues((prev) => ({
                          ...prev,
                          category: nextCategory,
                          // Category drives which charts are valid — clear link on change.
                          size_chart_id: '',
                        }))
                      }}
                      className={selectClass}
                      disabled={submitting}
                      required
                    >
                      <option value="">Select Women or Kids</option>
                      {PRODUCT_CATEGORY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </FormSelect>
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-status" className={fieldLabelClass}>
                        Status <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <FormSelect
                      id="product-status"
                      value={values.status ?? PRODUCT_STATUS.pending}
                      onChange={(e) =>
                        setValues((prev) => ({
                          ...prev,
                          status: e.target.value as ProductStatus,
                        }))
                      }
                      className={selectClass}
                      disabled={submitting}
                      required
                    >
                      <option value={PRODUCT_STATUS.pending}>{PRODUCT_STATUS.pending}</option>
                      <option value={PRODUCT_STATUS.processing}>{PRODUCT_STATUS.processing}</option>
                      <option value={PRODUCT_STATUS.updated}>{PRODUCT_STATUS.updated}</option>
                    </FormSelect>
                  </div>
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-stuff" className={fieldLabelClass}>
                        Stuff <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <input
                      id="product-stuff"
                      type="text"
                      value={values.stuff ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, stuff: e.target.value }))}
                      placeholder="e.g. Lawn, Cotton"
                      className={inputClass}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-type" className={fieldLabelClass}>
                        Type <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <input
                      id="product-type"
                      type="text"
                      value={values.product_type ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, product_type: e.target.value }))}
                      placeholder="e.g. 3 Piece"
                      className={inputClass}
                      disabled={submitting}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-retail-price" className={fieldLabelClass}>
                        Retail Price <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <input
                      id="product-retail-price"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={values.retail_price ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, retail_price: e.target.value }))}
                      placeholder="0.00"
                      className={inputClass}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div>
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-discount-percent" className={fieldLabelClass}>
                        Discount % <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <input
                      id="product-discount-percent"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      value={values.discount_percent ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, discount_percent: e.target.value }))}
                      placeholder="e.g. 15"
                      className={inputClass}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div>
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-sale-price" className={fieldLabelClass}>
                        Sale Price (Auto) <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <input
                      id="product-sale-price"
                      type="text"
                      value={values.sale_price ?? ''}
                      readOnly
                      placeholder="Auto from Retail Price - Discount %"
                      className={`${inputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={submitting}
                      tabIndex={-1}
                      required
                    />
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <div className={fieldLabelRowClass}>
                      <label htmlFor="product-variant-grams" className={fieldLabelClass}>
                        Variant Grams <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <input
                      id="product-variant-grams"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      value={values.variant_grams ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, variant_grams: e.target.value }))}
                      placeholder="e.g. 450"
                      className={inputClass}
                      disabled={submitting}
                      required
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="mb-1 flex h-6 items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <input
                          id="product-size-chart-required"
                          type="checkbox"
                          checked={sizeChartRequired}
                          onChange={(e) => setSizeChartRequired(e.target.checked)}
                          disabled={submitting}
                          className="h-3.5 w-3.5 shrink-0 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-700"
                          title="Require a size chart for this product"
                        />
                        <label htmlFor="product-size-chart" className={fieldLabelClass}>
                          Size Chart
                          {sizeChartRequired ? <span className="text-red-500"> *</span> : null}
                        </label>
                        <FieldInfoIcon
                          ariaLabel="Size Chart help"
                          title={
                            sizeChartRequired
                              ? 'Required. Uncheck the box to save without a size chart. Auto-matches Item Code to article code in the selected Brand. Selecting a chart fills matching description garment types; Women also fills Small-size lengths (Kids skips length fields).'
                              : 'Optional. Check the box to require a size chart. Auto-matches Item Code to article code in the selected Brand. Selecting a chart fills matching description garment types; Women also fills Small-size lengths (Kids skips length fields).'
                          }
                        >
                          {sizeChartRequired
                            ? 'Required. Uncheck the box to save without a size chart. '
                            : 'Optional. Check the box to require a size chart. '}
                          Auto-matches Item Code to article code in the selected Brand’s{' '}
                          {sizeChartCategory === 'kids'
                            ? 'Kids'
                            : sizeChartCategory === 'women'
                              ? 'Women'
                              : 'Women or Kids'}{' '}
                          list (full name, then prefix before dash, then digits). You can still pick manually. Selecting
                          a chart checks matching description garment types
                          {sizeChartCategory === 'kids'
                            ? '; Kids does not auto-fill shirt or bottom lengths.'
                            : ' and fills Small-size shirt length / bottom opening from the chart (Women).'}
                        </FieldInfoIcon>
                      </div>
                      {String(values.size_chart_id ?? '').trim() ? (
                        <button
                          type="button"
                          onClick={() => void openLinkedSizeChartPreview()}
                          disabled={submitting || sizeChartPreviewLoading}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 dark:text-primary-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                          {sizeChartPreviewLoading ? 'Opening…' : 'View chart'}
                        </button>
                      ) : null}
                    </div>
                    <FormSelect
                      id="product-size-chart"
                      value={String(values.size_chart_id ?? '')}
                      onChange={(e) => handleSizeChartChange(e.target.value)}
                      className={selectClass}
                      disabled={submitting || !sizeChartCategory || !normalizeBrandKey(brand) || sizeChartsLoading}
                      required={sizeChartRequired}
                    >
                      <option value="">
                        {!normalizeBrandKey(brand)
                          ? 'Select Brand first'
                          : !sizeChartCategory
                            ? 'Select Women or Kids category first'
                            : sizeChartsLoading
                              ? 'Loading size charts…'
                              : sizeChartsForBrand.length === 0
                                ? `No ${sizeChartCategory === 'kids' ? 'Kids' : 'Women'} size charts for this Brand`
                                : 'No size chart linked'}
                      </option>
                      {sizeChartsForBrand.map((chart) => (
                        <option key={chart.id} value={chart.id}>
                          {chart.article_code}
                          {chart.status ? ` · ${chart.status}` : ''}
                        </option>
                      ))}
                    </FormSelect>
                  </div>
                </div>

                <ShopifyCollectionMultiSelect
                  open={open}
                  brand={brand}
                  value={String(values.collection_handles ?? '')}
                  onChange={(next) => setValues((prev) => ({ ...prev, collection_handles: next }))}
                  disabled={submitting}
                  required
                  productCollectionSources={productCollectionSources}
                  excludeProductId={editing?.id ?? duplicateFrom?.sourceId ?? null}
                  ensureHandles={
                    editing ? undefined : [DEFAULT_NEW_PRODUCT_COLLECTION_HANDLE]
                  }
                />
              </div>
            ) : null}

            {activeTab === 'description' ? (
              <div className={`${productFormTabPanelClass} space-y-4`} role="tabpanel">
                {garmentTypeRows.length === 0 ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    Add garment types under Settings → Variants to enable description fields.
                  </p>
                ) : (
                  <div className="space-y-4 pb-6 sm:pb-8">
                    <div>
                      <div className="mb-3 flex items-center gap-1.5">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                          Garment types for description
                        </p>
                        <FieldInfoIcon
                          ariaLabel="Garment types help"
                          title="Check the garment types you want to fill in. Only selected types appear below. Filled rows are included in the Shopify body HTML on save."
                        >
                          Check the garment types you want to fill in. Only selected types appear below. Filled rows are
                          included in the Shopify body HTML on save.
                        </FieldInfoIcon>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {garmentTypeRows.map((row) => {
                          const checked = descriptionData.selected_garment_types.includes(row.slug)
                          return (
                            <label
                              key={row.id}
                              className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
                            >
                              <input
                                type="checkbox"
                                className={sizeChartCheckboxClass}
                                checked={checked}
                                onChange={(e) => toggleDescriptionGarmentType(row.slug, e.target.checked)}
                                disabled={submitting}
                              />
                              {row.label}
                            </label>
                          )
                        })}
                      </div>
                    </div>

                    {activeGarmentTypeRows.length === 0 ? (
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        Select at least one garment type to show description fields.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {activeGarmentTypeRows.map((row) => (
                      <div
                        key={row.id}
                        className="min-w-0 rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{row.label}</p>
                          {row.measurement_profile === 'shirt' ? (
                            <div className="min-w-[10rem] shrink-0">
                              <label htmlFor={`shirt-style-set-${row.slug}`} className="sr-only">
                                Style set
                              </label>
                              <FormSelect
                                id={`shirt-style-set-${row.slug}`}
                                value={descriptionData.style_set}
                                onChange={(e) =>
                                  setDescriptionData((prev) => ({ ...prev, style_set: e.target.value }))
                                }
                                className={selectClass}
                                disabled={submitting}
                              >
                                <option value="">Select style…</option>
                                {styleSetRows.map((style) => (
                                  <option key={style.id} value={style.label}>
                                    {style.label}
                                  </option>
                                ))}
                              </FormSelect>
                            </div>
                          ) : null}
                        </div>
                        <div className="space-y-3">
                          <div>
                            <label
                              htmlFor={`garment-material-${row.slug}`}
                              className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
                            >
                              {row.label} (fabric / detail)
                            </label>
                            <input
                              id={`garment-material-${row.slug}`}
                              type="text"
                              value={descriptionData.garment_materials[row.slug] ?? ''}
                              onChange={(e) => setGarmentMaterial(row.slug, e.target.value)}
                              placeholder={`e.g. Semi Pure Organza, Tilla Embroidered`}
                              className={inputClass}
                              disabled={submitting}
                            />
                          </div>
                          {sizeChartCategory === 'kids' ? null : (
                            <div>
                              <label
                                htmlFor={`garment-length-${row.slug}`}
                                className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
                              >
                                {garmentLengthFieldLabel(row)}
                              </label>
                              <input
                                id={`garment-length-${row.slug}`}
                                type="text"
                                value={descriptionData.garment_lengths[row.slug] ?? ''}
                                onChange={(e) => setGarmentLength(row.slug, e.target.value)}
                                placeholder={`e.g. 47.5" inches`}
                                className={inputClass}
                                disabled={submitting}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                      </div>
                    )}

                    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-1.5">
                      <label
                        htmlFor="product-cutline"
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                      >
                        Cutline
                      </label>
                      <FieldInfoIcon
                        ariaLabel="Cutline help"
                        title='Auto: top (Shirt) + bottom (Trouser/Shalwar) — e.g. Shirt with Trouser.'
                      >
                        Auto: top (Shirt) + bottom (Trouser/Shalwar) — e.g. Shirt with Trouser.
                      </FieldInfoIcon>
                    </div>
                    <input
                      id="product-cutline"
                      type="text"
                      readOnly
                      value={descriptionWithAutoFields.cutline}
                      placeholder="Shirt + bottom garment names when both have fabric"
                      className={`${inputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={submitting}
                      tabIndex={-1}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="mb-1 flex items-center gap-1.5">
                      <label
                        htmlFor="product-includes"
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                      >
                        Includes
                      </label>
                      <FieldInfoIcon
                        ariaLabel="Includes help"
                        title="Auto from all garments with fabric — e.g. Shirt with Trouser and Dupatta."
                      >
                        Auto from all garments with fabric — e.g. Shirt with Trouser and Dupatta.
                      </FieldInfoIcon>
                    </div>
                    <input
                      id="product-includes"
                      type="text"
                      readOnly
                      value={descriptionWithAutoFields.includes}
                      placeholder="Fills when 2+ garment fabric fields have data"
                      className={`${inputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={submitting}
                      tabIndex={-1}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="product-disclaimer"
                    className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Disclaimer
                  </label>
                  <textarea
                    id="product-disclaimer"
                    value={descriptionData.disclaimer}
                    onChange={(e) => setDescriptionData((prev) => ({ ...prev, disclaimer: e.target.value }))}
                    className={textareaClass}
                    disabled={submitting}
                    rows={3}
                  />
                </div>

                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Shopify preview
                  </p>
                  <div
                    className="min-h-[120px] min-w-0 overflow-x-auto break-words rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-800 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 [&_p]:mb-2 [&_p:last-child]:mb-0"
                    dangerouslySetInnerHTML={{
                      __html: previewHtml || '<p class="text-gray-400">Fill fields above to preview description.</p>',
                    }}
                  />
                </div>
                  </div>
                )}
              </div>
            ) : null}

            {activeTab === 'variants' ? (
              <div className={`${productFormTabPanelClass} space-y-4`} role="tabpanel">
                <ProductVariantsTab
                  data={variantsData}
                  onChange={setVariantsData}
                  category={values.category ?? ''}
                  itemCode={values.item_code ?? ''}
                  defaultSalePrice={String(values.sale_price ?? '')}
                  defaultRetailPrice={String(values.retail_price ?? '')}
                  discountPercent={String(values.discount_percent ?? '')}
                  onDiscountPercentChange={(value) =>
                    setValues((prev) => ({
                      ...prev,
                      discount_percent: value,
                    }))
                  }
                  disabled={submitting}
                />
              </div>
            ) : null}

          </FormModalBody>
          <FormModalFooter className="justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className={formModalSecondaryButtonClass}
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className={formModalPrimaryButtonClass}>
              {submitting ? 'Saving…' : editing ? 'Save' : 'Add'}
            </button>
            <button
              type="button"
              onClick={handleSaveAndClose}
              disabled={submitting}
              className={formModalPrimaryButtonClass}
            >
              {submitting ? 'Saving…' : editing ? 'Save & Close' : 'Add & Close'}
            </button>
          </FormModalFooter>
        </form>
      </div>
    </div>

    <SizeChartDetailModal
      open={sizeChartPreview !== null}
      chart={sizeChartPreview}
      sizeLabels={
        sizeChartPreview ? sizesForCategory(sizeChartPreview.category) : sizeChartPreviewLabels
      }
      garmentTypeOptions={garmentTypeRows}
      onClose={() => setSizeChartPreview(null)}
      overlayClassName="!z-[60]"
      onApplyWaistDefaults={
        sizeChartPreview?.category === 'women' ? handlePreviewWaistDefaults : undefined
      }
      applyingWaistDefaults={applyingWaistDefaults}
    />
    </>
  )
}
