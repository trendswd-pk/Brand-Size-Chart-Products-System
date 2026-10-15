'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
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
import { PRODUCT_STATUS } from '@/lib/productDetails'

const inputClass =
  'w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const textareaClass = `${inputClass} min-h-[88px] resize-y`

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

export type ProductEntryFormProps = {
  open: boolean
  editing: ProductDetail | null
  submitting?: boolean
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

function buildAutoProductTitle(
  productType: string | null | undefined,
  stuff: string | null | undefined,
  itemCode: string | null | undefined
): string {
  const type = String(productType ?? '').trim()
  const stuffText = String(stuff ?? '').trim()
  const code = String(itemCode ?? '').trim()
  const left = [type, stuffText].filter(Boolean).join(' ')
  if (!left && !code) return ''
  if (!code) return left
  if (!left) return code
  return `${left} | ${code}`
}

export default function ProductEntryForm({
  open,
  editing,
  submitting = false,
  onClose,
  onSubmit,
}: ProductEntryFormProps) {
  const { garmentTypeRows } = useSizeVariants()
  const [values, setValues] = useState<ProductDetailInput>(EMPTY_VALUES)
  const [descriptionData, setDescriptionData] = useState<ProductDescriptionData>(() =>
    emptyDescriptionData(garmentTypeRows)
  )
  const [variantsData, setVariantsData] = useState<ProductVariantsData>(() => emptyProductVariantsData())
  const [formError, setFormError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<ProductFormTabId>('details')
  const categorySeedRef = useRef('')
  const editingSeedRef = useRef<string | null>(null)
  const posStockDetailsSeedRef = useRef('')
  const itemCodeRef = useRef('')
  const titleManuallyEditedRef = useRef(false)
  itemCodeRef.current = String(values.item_code ?? '').trim()

  useEffect(() => {
    if (!open) {
      categorySeedRef.current = ''
      editingSeedRef.current = null
      posStockDetailsSeedRef.current = ''
      titleManuallyEditedRef.current = false
      setValues(EMPTY_VALUES)
      setDescriptionData(emptyDescriptionData(garmentTypeRows))
      setVariantsData(emptyProductVariantsData())
      setFormError(null)
      setActiveTab('details')
      return
    }
    setFormError(null)

    const editingKey = editing?.id ?? '__new__'
    if (editingSeedRef.current === editingKey) return
    editingSeedRef.current = editingKey
    posStockDetailsSeedRef.current = ''

    if (editing) {
      setValues({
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
      })
      titleManuallyEditedRef.current = true
      setDescriptionData(withAutoDescriptionFields(editing.description_data, garmentTypeRows))
      setVariantsData(editing.variants_data)
    } else {
      setValues(EMPTY_VALUES)
      titleManuallyEditedRef.current = false
      setDescriptionData(emptyDescriptionData(garmentTypeRows))
      setVariantsData(emptyProductVariantsData())
    }
  }, [open, editing, garmentTypeRows])

  useEffect(() => {
    if (open) setActiveTab('details')
  }, [open])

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
      return
    }
    if (posStockDetailsSeedRef.current === itemCode) return

    // Skip autofill when loading an existing product that already has details.
    // Still allow lookup after the user changes item code on a new/blank form.
    if (editing && editingSeedRef.current === editing.id) {
      const seededCode = String(editing.item_code ?? '').trim()
      if (seededCode && seededCode === itemCode) {
        posStockDetailsSeedRef.current = itemCode
        return
      }
    }

    let cancelled = false
    const requestedCode = itemCode
    void (async () => {
      try {
        const summary = await lookupPosStockByItemCode(requestedCode)
        if (cancelled || !summary) return
        // Ignore late responses if the user already changed the item code.
        if (itemCodeRef.current !== requestedCode) return
        posStockDetailsSeedRef.current = requestedCode

        setValues((prev) => {
          if (String(prev.item_code ?? '').trim() !== requestedCode) return prev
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

  if (!open) return null

  const submitForm = async (): Promise<boolean> => {
    setFormError(null)
    try {
      await onSubmit({
        ...values,
        description_data: descriptionWithAutoFields,
        variants_data: variantsData,
      })
      return true
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save product.')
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

  const toggleDescriptionGarmentType = (slug: string, checked: boolean) => {
    setDescriptionData((prev) => {
      const selected = new Set(prev.selected_garment_types)
      if (checked) selected.add(slug)
      else selected.delete(slug)
      const next = {
        ...prev,
        selected_garment_types: garmentTypeRows
          .map((row) => row.slug)
          .filter((value) => selected.has(value)),
      }
      return withAutoDescriptionFields(next, garmentTypeRows)
    })
  }

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true">
      <div className={`${formModalPanelClass} w-full min-w-0 max-w-4xl`} onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleFormSubmit} className="flex min-h-0 min-w-0 w-full flex-1 flex-col">
          <FormModalHeader
            title={editing ? 'Edit Product' : 'Add Product'}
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
                    <label htmlFor="product-title" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="product-title"
                      type="text"
                      value={values.title}
                      onChange={(e) => {
                        titleManuallyEditedRef.current = true
                        setValues((prev) => ({ ...prev, title: e.target.value }))
                      }}
                      placeholder="Auto: Type + Stuff | Item Code"
                      className={inputClass}
                      disabled={submitting}
                      autoFocus
                      required
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="product-item-code" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Item Code
                    </label>
                    <input
                      id="product-item-code"
                      type="text"
                      value={values.item_code ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, item_code: e.target.value }))}
                      placeholder="e.g. ITM-1001"
                      className={inputClass}
                      disabled={submitting}
                    />
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="product-status" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Status
                    </label>
                    <select
                      id="product-status"
                      value={values.status ?? PRODUCT_STATUS.pending}
                      onChange={(e) =>
                        setValues((prev) => ({
                          ...prev,
                          status: e.target.value as ProductStatus,
                        }))
                      }
                      className={inputClass}
                      disabled={submitting}
                    >
                      <option value={PRODUCT_STATUS.pending}>{PRODUCT_STATUS.pending}</option>
                      <option value={PRODUCT_STATUS.processing}>{PRODUCT_STATUS.processing}</option>
                      <option value={PRODUCT_STATUS.updated}>{PRODUCT_STATUS.updated}</option>
                    </select>
                  </div>
                  <div className="min-w-0">
                    <label
                      htmlFor="product-category"
                      className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Category
                    </label>
                    <select
                      id="product-category"
                      value={normalizeProductCategory(values.category ?? '')}
                      onChange={(e) => setValues((prev) => ({ ...prev, category: e.target.value }))}
                      className={inputClass}
                      disabled={submitting}
                    >
                      <option value="">Select Women or Kids</option>
                      {PRODUCT_CATEGORY_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="product-stuff" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Stuff
                    </label>
                    <input
                      id="product-stuff"
                      type="text"
                      value={values.stuff ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, stuff: e.target.value }))}
                      placeholder="e.g. Lawn, Cotton"
                      className={inputClass}
                      disabled={submitting}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="product-type" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Type
                    </label>
                    <input
                      id="product-type"
                      type="text"
                      value={values.product_type ?? ''}
                      onChange={(e) => setValues((prev) => ({ ...prev, product_type: e.target.value }))}
                      placeholder="e.g. 3 Piece"
                      className={inputClass}
                      disabled={submitting}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="product-retail-price"
                      className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Retail Price
                    </label>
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
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="product-discount-percent"
                      className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Discount %
                    </label>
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
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="product-sale-price"
                      className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Sale Price (Auto)
                    </label>
                    <input
                      id="product-sale-price"
                      type="text"
                      value={values.sale_price ?? ''}
                      readOnly
                      placeholder="Auto from Retail Price - Discount %"
                      className={`${inputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={submitting}
                      tabIndex={-1}
                    />
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label
                      htmlFor="product-variant-grams"
                      className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Variant Grams
                    </label>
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
                    />
                  </div>
                </div>

                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Title is used as the bold header line in Shopify description. Category drives Variants size presets.
                </p>
              </div>
            ) : null}

            {activeTab === 'description' ? (
              <div className={`${productFormTabPanelClass} space-y-4`} role="tabpanel">
                {garmentTypeRows.length === 0 ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">
                    Add garment types under Settings → Variants to enable description fields.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                        Garment types for description
                      </p>
                      <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
                        Check the garment types you want to fill in. Only selected types appear below.
                      </p>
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
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Filled rows are included in the Shopify body HTML on save.
                        </p>
                        {activeGarmentTypeRows.map((row) => (
                      <div
                        key={row.id}
                        className="min-w-0 rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4"
                      >
                        <p className="mb-3 text-sm font-semibold text-gray-900 dark:text-gray-100">{row.label}</p>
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
                          <div>
                            <label
                              htmlFor={`garment-length-${row.slug}`}
                              className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
                            >
                              {row.label} Length Small Size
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
                        </div>
                      </div>
                    ))}
                      </div>
                    )}

                    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="product-cutline" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Cutline
                    </label>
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
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Auto: top (Shirt) + bottom (Trouser/Shalwar) — e.g. Shirt with Trouser.
                    </p>
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="product-includes" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Includes
                    </label>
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
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Auto from all garments with fabric — e.g. Shirt with Trouser and Dupatta.
                    </p>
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
  )
}
