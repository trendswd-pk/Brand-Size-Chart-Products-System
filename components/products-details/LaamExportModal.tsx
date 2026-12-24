'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalOverlayClass,
  formModalPanelClass,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import LaamSizeChartSelect from '@/components/products-details/LaamSizeChartSelect'
import {
  clearUnusedLaamReviewFields,
  laamPiecesNeedBottom,
  laamPiecesNeedDupatta,
  formatLaamImageField,
  laamReviewShowsDetail,
  missingLaamOptionFields,
  missingLaamReviewFields,
} from '@/lib/laam/formValidation'
import { productDownloadFilename } from '@/lib/productColorExport'

type LaamCategory = 'Women' | 'Kids'
type LaamBrandKey = 'shaposh' | 'subrang'
type LaamExportFormat = 'xlsx' | 'csv'

type NamedId = {
  name: string
  id: string | number
}

type LaamOptionsPayload = {
  stores: NamedId[]
  sizecharts: NamedId[]
  seasons: NamedId[]
  productTypes: NamedId[]
  cod: NamedId[]
  defaults: {
    store: string
    sizechart: string
    cod: string
    season: string
    productType: string
    handlingDays: string
    sellAhead: string
  }
}

type LaamFormLists = {
  stores: NamedId[]
  sizecharts: NamedId[]
  cod: NamedId[]
  sizes: NamedId[]
  bottomStyle: NamedId[]
  colorType: NamedId[]
  colorTypeDetails: Record<string, NamedId[]>
  dupattaFabrics: NamedId[]
  dupattaFabricDetails: Record<string, NamedId[]>
  liningAttached: NamedId[]
  numberOfPieces: NamedId[]
  productTypes: NamedId[]
  seasons: NamedId[]
  shirtFabrics: NamedId[]
  shirtFabricDetails: Record<string, NamedId[]>
  topFit: NamedId[]
  topStyle: NamedId[]
  trouserFabrics: NamedId[]
  trouserFabricDetails: Record<string, NamedId[]>
  workTechnique: NamedId[]
  hasLining: boolean
}

type LaamProductFields = Record<string, string>
type LaamVariantFields = {
  Color?: string
  'Variant Value': string
  'LAAM SKU': string
  Barcode: string
  Price: string
}

type LaamColorGroup = {
  color: string
  colorType: string
  colorTypeDetail: string
}

type LaamPreviewImage = {
  url: string
  title: string
}

type LaamPreviewImages = {
  source: 'shopify' | 'dummy'
  title: string
  handle: string
  items: LaamPreviewImage[]
  value: string
}

type LaamPreviewPayload = {
  fields: LaamProductFields
  variants: LaamVariantFields[]
  colors?: LaamColorGroup[]
  lists: LaamFormLists
  images?: LaamPreviewImages
  error?: string
}

type LaamExportModalProps = {
  open: boolean
  productIds: string[]
  selectedCount: number
  onClose: () => void
  onBack?: () => void
  initialCategory?: LaamCategory
  initialBrand?: LaamBrandKey
  lockCategory?: boolean
  lockBrand?: boolean
  scopeLabelOverride?: string
  colorFilter?: string
}

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const invalidInputClass =
  'border-red-500 ring-2 ring-red-500/30 focus:border-red-500 focus:ring-red-500/40 dark:border-red-500'

const labelClass = 'mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300'

function controlClass(invalid: boolean, extra = ''): string {
  return `${inputClass}${invalid ? ` ${invalidInputClass}` : ''}${extra ? ` ${extra}` : ''}`
}

function filenameFromDisposition(header: string | null, fallback: string): string {
  const utf = header?.match(/filename\*=UTF-8''([^;]+)/i)
  if (utf?.[1]) {
    try {
      return decodeURIComponent(utf[1].trim())
    } catch {
      // Use the quoted filename when the UTF-8 value cannot be decoded.
    }
  }
  const match = header?.match(/filename="([^"]+)"/)
  return match?.[1] || fallback
}

function FieldSelect({
  label,
  value,
  options,
  disabled,
  invalid = false,
  fieldKey,
  onChange,
  allowEmpty = false,
}: {
  label: string
  value: string
  options: NamedId[]
  disabled?: boolean
  invalid?: boolean
  fieldKey?: string
  onChange: (next: string) => void
  allowEmpty?: boolean
}) {
  return (
    <div data-laam-field={fieldKey || label} data-laam-missing={invalid ? 'true' : undefined}>
      <span className={labelClass}>{label}</span>
      <LaamSizeChartSelect
        value={value}
        options={options}
        disabled={disabled}
        invalid={invalid}
        onChange={onChange}
        buttonClassName={inputClass}
        searchPlaceholder={`Search ${label.toLowerCase()}…`}
        emptyLabel={allowEmpty ? 'Not set' : `Select ${label.toLowerCase()}`}
        listLabel={label}
        allowEmpty={allowEmpty}
      />
    </div>
  )
}

export default function LaamExportModal({
  open,
  productIds,
  selectedCount,
  onClose,
  onBack,
  initialCategory = 'Women',
  initialBrand = 'shaposh',
  lockCategory = false,
  lockBrand = false,
  scopeLabelOverride,
  colorFilter,
}: LaamExportModalProps) {
  const singleProduct = productIds.length === 1
  const productIdsKey = productIds.join(',')
  const [category, setCategory] = useState<LaamCategory>(initialCategory)
  const [brand, setBrand] = useState<LaamBrandKey>(initialBrand)
  const [format, setFormat] = useState<LaamExportFormat>('xlsx')
  const [store, setStore] = useState('Shaposh')
  const [sizechart, setSizechart] = useState(initialCategory === 'Kids' ? 'Kids_Size_Chart' : 'Kurta Set')
  const [cod, setCod] = useState('Yes')
  const [season, setSeason] = useState('All Season')
  const [productType, setProductType] = useState('Festive/Party Wear')
  const [handlingDays, setHandlingDays] = useState('6')
  const [sellAhead, setSellAhead] = useState('1')
  const [options, setOptions] = useState<LaamOptionsPayload | null>(null)
  const [fields, setFields] = useState<LaamProductFields | null>(null)
  const [variants, setVariants] = useState<LaamVariantFields[]>([])
  const [colors, setColors] = useState<LaamColorGroup[]>([])
  const [lists, setLists] = useState<LaamFormLists | null>(null)
  const [imagesMeta, setImagesMeta] = useState<LaamPreviewImages | null>(null)
  const [checkingShopifyImages, setCheckingShopifyImages] = useState(false)
  const [imagesCheckNotice, setImagesCheckNotice] = useState('')
  const [loadingOptions, setLoadingOptions] = useState(false)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [downloadBlocked, setDownloadBlocked] = useState(false)

  const scopeLabel = useMemo(() => {
    if (scopeLabelOverride) return scopeLabelOverride
    if (selectedCount > 0) {
      return `${selectedCount} selected product${selectedCount === 1 ? '' : 's'}`
    }
    return `${productIds.length} product${productIds.length === 1 ? '' : 's'} in the current list`
  }, [productIds.length, scopeLabelOverride, selectedCount])

  const setField = (key: string, value: string) => {
    setFields((current) => (current ? { ...current, [key]: value } : current))
  }

  const checkShopifyImages = async () => {
    if (!singleProduct || productIds.length !== 1 || checkingShopifyImages) return
    setCheckingShopifyImages(true)
    setImagesCheckNotice('')
    try {
      const response = await fetch('/api/products/laam-export/images', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: productIds,
          category,
          brand,
          store: options?.defaults.store,
          sizechart: options?.defaults.sizechart,
          cod: options?.defaults.cod,
          season: options?.defaults.season,
          productType: options?.defaults.productType,
          handlingDays: options?.defaults.handlingDays,
          sellAhead: options?.defaults.sellAhead,
        }),
      })
      const payload = (await response.json().catch(() => ({}))) as {
        images?: LaamPreviewImages
        error?: string
      }
      if (!response.ok || !payload.images) {
        throw new Error(payload.error || 'Could not check Shopify images.')
      }
      setImagesMeta(payload.images)
      setField('Images', formatLaamImageField(payload.images.value))
      setImagesCheckNotice(
        payload.images.source === 'shopify'
          ? 'Shopify product found. Image URLs are filled.'
          : 'Shopify product was not found. Dummy brand image URLs stay.'
      )
    } catch (err: unknown) {
      setImagesCheckNotice(err instanceof Error ? err.message : 'Could not check Shopify images.')
    } finally {
      setCheckingShopifyImages(false)
    }
  }

  useEffect(() => {
    if (!open) return
    setCategory(initialCategory)
    setBrand(initialBrand)
    setFields(null)
    setVariants([])
    setColors([])
    setLists(null)
    setImagesMeta(null)
    setCheckingShopifyImages(false)
    setImagesCheckNotice('')
    setNotice('')
    setDownloadBlocked(false)
  }, [open, initialBrand, initialCategory, colorFilter, productIdsKey])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoadingOptions(true)
    setError('')
    setNotice('')
    void fetch(`/api/products/laam-export?category=${category}&brand=${brand}`, { credentials: 'include' })
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as LaamOptionsPayload & { error?: string }
        if (!response.ok) throw new Error(payload.error || 'Could not load Laam options.')
        if (cancelled) return
        setOptions(payload)
        setStore(payload.defaults.store)
        setSizechart(payload.defaults.sizechart)
        setCod(payload.defaults.cod)
        setSeason(payload.defaults.season)
        setProductType(payload.defaults.productType)
        setHandlingDays(payload.defaults.handlingDays)
        setSellAhead(payload.defaults.sellAhead)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setOptions(null)
        setError(err instanceof Error ? err.message : 'Could not load Laam options.')
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, category, brand])

  useEffect(() => {
    if (!open || !singleProduct || !options || loadingOptions) return
    let cancelled = false
    setLoadingPreview(true)
    setError('')
    void fetch('/api/products/laam-export/preview', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ids: productIds,
        category,
        brand,
        store: options.defaults.store,
        sizechart: options.defaults.sizechart,
        cod: options.defaults.cod,
        season: options.defaults.season,
        productType: options.defaults.productType,
        handlingDays: options.defaults.handlingDays,
        sellAhead: options.defaults.sellAhead,
        color: colorFilter || undefined,
      }),
    })
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as LaamPreviewPayload
        if (!response.ok) throw new Error(payload.error || 'Could not load the Laam form.')
        if (cancelled) return
        setFields(
          clearUnusedLaamReviewFields(
            { ...payload.fields, Images: formatLaamImageField(payload.fields.Images ?? '') },
            payload.lists
          )
        )
        setVariants(payload.variants)
        setColors(payload.colors ?? [])
        setLists(payload.lists)
        setImagesMeta(payload.images ?? null)
        setImagesCheckNotice(
          payload.images?.source === 'shopify'
            ? 'Shopify product found. Image URLs are filled.'
            : 'Shopify product was not found. Dummy brand image URLs stay.'
        )
        setStore(payload.fields.Stores || options.defaults.store)
        setSizechart(payload.fields.Sizechart || options.defaults.sizechart)
        setCod(payload.fields.COD || options.defaults.cod)
        setSeason(payload.fields.Season || options.defaults.season)
        setProductType(payload.fields['Product Type'] || options.defaults.productType)
        setHandlingDays(payload.fields['Handling Days'] || options.defaults.handlingDays)
        setSellAhead(payload.fields['Sell Ahead'] || options.defaults.sellAhead)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setFields(null)
        setVariants([])
        setColors([])
        setLists(null)
        setImagesMeta(null)
        setError(err instanceof Error ? err.message : 'Could not load the Laam form.')
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, singleProduct, options, loadingOptions, productIdsKey, category, brand, colorFilter])

  const missingFields = useMemo(() => {
    if (!open || loadingOptions || loadingPreview) return []
    if (singleProduct) {
      if (!fields || !lists) return []
      return missingLaamReviewFields({
        fields,
        variants,
        lists,
        store,
        sizechart,
        cod,
        season,
        productType,
        handlingDays,
        sellAhead,
        colors,
      })
    }
    return missingLaamOptionFields({
      store,
      sizechart,
      cod,
      season,
      productType,
      handlingDays,
      sellAhead,
      lists: options
        ? {
            stores: options.stores,
            sizecharts: options.sizecharts,
            cod: options.cod,
            seasons: options.seasons,
            productTypes: options.productTypes,
          }
        : null,
    })
  }, [
    open,
    loadingOptions,
    loadingPreview,
    singleProduct,
    fields,
    variants,
    colors,
    lists,
    store,
    sizechart,
    cod,
    season,
    productType,
    handlingDays,
    sellAhead,
    options,
  ])

  const missingKeys = useMemo(() => new Set(missingFields.map((item) => item.key)), [missingFields])
  const formIncomplete = missingFields.length > 0

  useEffect(() => {
    if (!formIncomplete) setDownloadBlocked(false)
  }, [formIncomplete])

  if (!open) return null

  const download = async () => {
    if (productIds.length === 0) {
      setError('No products are available to export.')
      return
    }
    if (singleProduct && (!fields || variants.length === 0)) {
      setError('Laam form is still loading.')
      return
    }
    if (formIncomplete) {
      setDownloadBlocked(true)
      setNotice('')
      setError('Fill the highlighted fields before download.')
      window.setTimeout(() => {
        document
          .querySelector('[aria-labelledby="laam-export-title"] [data-laam-missing="true"]')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 0)
      return
    }
    setDownloading(true)
    setError('')
    setNotice('')
    setDownloadBlocked(false)
    try {
      const formFields = fields
        ? {
            ...fields,
            Stores: store,
            Sizechart: sizechart,
            COD: cod,
            Season: season,
            'Product Type': productType,
            'Handling Days': handlingDays,
            'Sell Ahead': sellAhead,
          }
        : undefined
      const response = await fetch('/api/products/laam-export', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: productIds,
          category,
          brand,
          format,
          store,
          sizechart,
          cod,
          season,
          productType,
          handlingDays,
          sellAhead,
          color: colorFilter || undefined,
          fields: singleProduct ? formFields : undefined,
          variants: singleProduct ? variants : undefined,
          colors: singleProduct ? colors : undefined,
        }),
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(payload.error || 'Could not download the Laam file.')
      }
      const blob = await response.blob()
      const filename = filenameFromDisposition(
        response.headers.get('Content-Disposition'),
        scopeLabelOverride
          ? productDownloadFilename(scopeLabelOverride, format)
          : `laam-${category.toLowerCase()}-${brand}${colorFilter ? `-${colorFilter}` : ''}.${format}`
      )
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)

      const exported = response.headers.get('X-Laam-Exported-Products') || '0'
      const rows = response.headers.get('X-Laam-Exported-Rows') || '0'
      const skippedBrand = Number(response.headers.get('X-Laam-Skipped-Brand') || '0')
      const skippedCategory = Number(response.headers.get('X-Laam-Skipped-Category') || '0')
      const skippedBits = [
        skippedBrand > 0 ? `${skippedBrand} skipped for brand` : '',
        skippedCategory > 0 ? `${skippedCategory} skipped for category` : '',
      ].filter(Boolean)
      setNotice(
        `Downloaded ${filename} with ${exported} product${exported === '1' ? '' : 's'} and ${rows} variant row${
          rows === '1' ? '' : 's'
        }.${skippedBits.length ? ` ${skippedBits.join(', ')}.` : ''}`
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download the Laam file.')
    } finally {
      setDownloading(false)
    }
  }

  const busy = downloading || loadingOptions || loadingPreview
  const pieces = fields?.['Number of Pieces'] ?? ''
  const showBottom = laamPiecesNeedBottom(pieces)
  const showDupatta = laamPiecesNeedDupatta(pieces)
  const colorDetails = lists?.colorTypeDetails[fields?.['Color Type'] ?? ''] ?? []
  const dupattaDetails = lists?.dupattaFabricDetails[fields?.['Dupatta Fabrics'] ?? ''] ?? []
  const shirtDetails = lists?.shirtFabricDetails[fields?.['Shirt Fabrics'] ?? ''] ?? []
  const trouserDetails = lists?.trouserFabricDetails[fields?.['Trouser Fabrics'] ?? ''] ?? []
  const multiColor = colors.length > 1
  const showColorDetail = laamReviewShowsDetail(fields?.['Color Type'] ?? '', lists?.colorTypeDetails ?? {})
  const showShirtDetail = laamReviewShowsDetail(fields?.['Shirt Fabrics'] ?? '', lists?.shirtFabricDetails ?? {})
  const showTrouserDetail =
    showBottom && laamReviewShowsDetail(fields?.['Trouser Fabrics'] ?? '', lists?.trouserFabricDetails ?? {})
  const showDupattaDetail =
    showDupatta && laamReviewShowsDetail(fields?.['Dupatta Fabrics'] ?? '', lists?.dupattaFabricDetails ?? {})

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true" aria-labelledby="laam-export-title">
      <div className={`${formModalPanelClass} ${singleProduct ? 'max-w-4xl' : 'max-w-2xl'}`}>
        <FormModalHeader
          title="Download Laam file"
          titleId="laam-export-title"
          subtitle={
            singleProduct
              ? 'Review the Laam fields this product needs. Unused fields stay hidden. Missing required fields stay highlighted until they are complete.'
              : 'Excel or CSV for Octain / Laam. Files are downloaded only.'
          }
          onClose={() => !downloading && onClose()}
          closeDisabled={downloading}
        />
        <FormModalBody className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Export uses {scopeLabel}. Only products in the selected category whose POS Brand matches SHAPOSH or SUBRANG
            are included. Template size charts stay unchanged.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className={labelClass}>Category</span>
              <select
                className={inputClass}
                value={category}
                disabled={lockCategory}
                onChange={(event) => setCategory(event.target.value as LaamCategory)}
              >
                <option value="Women">Women</option>
                <option value="Kids">Kids</option>
              </select>
            </label>
            <label>
              <span className={labelClass}>Brand</span>
              <select
                className={inputClass}
                value={brand}
                disabled={lockBrand}
                onChange={(event) => setBrand(event.target.value as LaamBrandKey)}
              >
                <option value="shaposh">SHAPOSH</option>
                <option value="subrang">SUBRANG</option>
              </select>
            </label>
            <label>
              <span className={labelClass}>File type</span>
              <select className={inputClass} value={format} onChange={(event) => setFormat(event.target.value as LaamExportFormat)}>
                <option value="xlsx">Excel</option>
                <option value="csv">CSV</option>
              </select>
            </label>
            <label data-laam-field="Stores" data-laam-missing={missingKeys.has('Stores') ? 'true' : undefined}>
              <span className={labelClass}>Store</span>
              <select
                className={controlClass(missingKeys.has('Stores'))}
                value={store}
                disabled={!options || loadingOptions}
                aria-invalid={missingKeys.has('Stores')}
                onChange={(event) => setStore(event.target.value)}
              >
                {(options?.stores ?? []).map((item) => (
                  <option key={`${item.id}-${item.name}`} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <div
              className="sm:col-span-2"
              data-laam-field="Sizechart"
              data-laam-missing={missingKeys.has('Sizechart') ? 'true' : undefined}
            >
              <span className={labelClass}>Size chart</span>
              <LaamSizeChartSelect
                value={sizechart}
                options={options?.sizecharts ?? []}
                disabled={!options || loadingOptions}
                invalid={missingKeys.has('Sizechart')}
                onChange={setSizechart}
                buttonClassName={inputClass}
              />
            </div>
            <label data-laam-field="COD" data-laam-missing={missingKeys.has('COD') ? 'true' : undefined}>
              <span className={labelClass}>COD</span>
              <select
                className={controlClass(missingKeys.has('COD'))}
                value={cod}
                disabled={!options || loadingOptions}
                aria-invalid={missingKeys.has('COD')}
                onChange={(event) => setCod(event.target.value)}
              >
                {(options?.cod ?? []).map((item) => (
                  <option key={`${item.id}-${item.name}`} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label data-laam-field="Season" data-laam-missing={missingKeys.has('Season') ? 'true' : undefined}>
              <span className={labelClass}>Season</span>
              <select
                className={controlClass(missingKeys.has('Season'))}
                value={season}
                disabled={!options || loadingOptions}
                aria-invalid={missingKeys.has('Season')}
                onChange={(event) => setSeason(event.target.value)}
              >
                {(options?.seasons ?? []).map((item) => (
                  <option key={`${item.id}-${item.name}`} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label data-laam-field="Product Type" data-laam-missing={missingKeys.has('Product Type') ? 'true' : undefined}>
              <span className={labelClass}>Product type</span>
              <select
                className={controlClass(missingKeys.has('Product Type'))}
                value={productType}
                disabled={!options || loadingOptions}
                aria-invalid={missingKeys.has('Product Type')}
                onChange={(event) => setProductType(event.target.value)}
              >
                {(options?.productTypes ?? []).map((item) => (
                  <option key={`${item.id}-${item.name}`} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label data-laam-field="Handling Days" data-laam-missing={missingKeys.has('Handling Days') ? 'true' : undefined}>
              <span className={labelClass}>Handling days</span>
              <input
                className={controlClass(missingKeys.has('Handling Days'))}
                inputMode="decimal"
                value={handlingDays}
                aria-invalid={missingKeys.has('Handling Days')}
                onChange={(event) => setHandlingDays(event.target.value)}
              />
            </label>
            <label data-laam-field="Sell Ahead" data-laam-missing={missingKeys.has('Sell Ahead') ? 'true' : undefined}>
              <span className={labelClass}>Sell ahead</span>
              <input
                className={controlClass(missingKeys.has('Sell Ahead'))}
                inputMode="decimal"
                value={sellAhead}
                aria-invalid={missingKeys.has('Sell Ahead')}
                onChange={(event) => setSellAhead(event.target.value)}
              />
            </label>
          </div>

          {singleProduct && fields && lists ? (
            <div className="space-y-4 border-t border-gray-200 pt-4 dark:border-gray-600">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Product fields</h3>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  These values are written into the Laam file. Unused fields stay hidden. Required fields with a red border still need a value.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label
                  className="sm:col-span-2"
                  data-laam-field="Product Title"
                  data-laam-missing={missingKeys.has('Product Title') ? 'true' : undefined}
                >
                  <span className={labelClass}>Product title</span>
                  <input
                    className={controlClass(missingKeys.has('Product Title'))}
                    value={fields['Product Title'] ?? ''}
                    aria-invalid={missingKeys.has('Product Title')}
                    onChange={(event) => setField('Product Title', event.target.value)}
                  />
                </label>
                {showBottom ? (
                  <FieldSelect
                    label="Bottom Style"
                    fieldKey="Bottom Style"
                    value={fields['Bottom Style'] ?? ''}
                    options={lists.bottomStyle}
                    invalid={missingKeys.has('Bottom Style')}
                    onChange={(next) => setField('Bottom Style', next)}
                  />
                ) : null}
                {multiColor ? null : (
                  <>
                    <FieldSelect
                      label="Color Type"
                      fieldKey="Color Type"
                      value={fields['Color Type'] ?? ''}
                      options={lists.colorType}
                      allowEmpty
                      invalid={missingKeys.has('Color Type')}
                      onChange={(next) => {
                        setFields((current) =>
                          current ? { ...current, 'Color Type': next, 'Color Type Detail': '' } : current
                        )
                      }}
                    />
                    {showColorDetail ? (
                      <FieldSelect
                        label="Color Type Detail"
                        fieldKey="Color Type Detail"
                        value={fields['Color Type Detail'] ?? ''}
                        options={colorDetails}
                        allowEmpty
                        invalid={missingKeys.has('Color Type Detail')}
                        onChange={(next) => setField('Color Type Detail', next)}
                      />
                    ) : null}
                  </>
                )}
                {showDupatta ? (
                  <FieldSelect
                    label="Dupatta Fabrics"
                    fieldKey="Dupatta Fabrics"
                    value={fields['Dupatta Fabrics'] ?? ''}
                    options={lists.dupattaFabrics}
                    allowEmpty
                    invalid={missingKeys.has('Dupatta Fabrics')}
                    onChange={(next) => {
                      setFields((current) =>
                        current ? { ...current, 'Dupatta Fabrics': next, 'Dupatta Fabrics Detail': '' } : current
                      )
                    }}
                  />
                ) : null}
                {showDupattaDetail ? (
                  <FieldSelect
                    label="Dupatta Fabrics Detail"
                    fieldKey="Dupatta Fabrics Detail"
                    value={fields['Dupatta Fabrics Detail'] ?? ''}
                    options={dupattaDetails}
                    allowEmpty
                    invalid={missingKeys.has('Dupatta Fabrics Detail')}
                    onChange={(next) => setField('Dupatta Fabrics Detail', next)}
                  />
                ) : null}
                {lists.hasLining ? (
                  <FieldSelect
                    label="Lining Attached"
                    fieldKey="Lining Attached"
                    value={fields['Lining Attached'] ?? ''}
                    options={lists.liningAttached}
                    allowEmpty
                    invalid={missingKeys.has('Lining Attached')}
                    onChange={(next) => setField('Lining Attached', next)}
                  />
                ) : null}
                <FieldSelect
                  label="Number of Pieces"
                  fieldKey="Number of Pieces"
                  value={fields['Number of Pieces'] ?? ''}
                  options={lists.numberOfPieces}
                  allowEmpty
                  invalid={missingKeys.has('Number of Pieces')}
                  onChange={(next) => {
                    setFields((current) =>
                      current
                        ? clearUnusedLaamReviewFields({ ...current, 'Number of Pieces': next }, lists)
                        : current
                    )
                  }}
                />
                <FieldSelect
                  label="Shirt Fabrics"
                  fieldKey="Shirt Fabrics"
                  value={fields['Shirt Fabrics'] ?? ''}
                  options={lists.shirtFabrics}
                  allowEmpty
                  invalid={missingKeys.has('Shirt Fabrics')}
                  onChange={(next) => {
                    setFields((current) =>
                      current ? { ...current, 'Shirt Fabrics': next, 'Shirt Fabrics Detail': '' } : current
                    )
                  }}
                />
                {showShirtDetail ? (
                  <FieldSelect
                    label="Shirt Fabrics Detail"
                    fieldKey="Shirt Fabrics Detail"
                    value={fields['Shirt Fabrics Detail'] ?? ''}
                    options={shirtDetails}
                    allowEmpty
                    invalid={missingKeys.has('Shirt Fabrics Detail')}
                    onChange={(next) => setField('Shirt Fabrics Detail', next)}
                  />
                ) : null}
                <FieldSelect
                  label="Top Fit"
                  fieldKey="Top Fit"
                  value={fields['Top Fit'] ?? ''}
                  options={lists.topFit}
                  invalid={missingKeys.has('Top Fit')}
                  onChange={(next) => setField('Top Fit', next)}
                />
                <FieldSelect
                  label="Top Style"
                  fieldKey="Top Style"
                  value={fields['Top Style'] ?? ''}
                  options={lists.topStyle}
                  allowEmpty
                  invalid={missingKeys.has('Top Style')}
                  onChange={(next) => setField('Top Style', next)}
                />
                {showBottom ? (
                  <FieldSelect
                    label="Trouser Fabrics"
                    fieldKey="Trouser Fabrics"
                    value={fields['Trouser Fabrics'] ?? ''}
                    options={lists.trouserFabrics}
                    invalid={missingKeys.has('Trouser Fabrics')}
                    onChange={(next) => {
                      setFields((current) =>
                        current ? { ...current, 'Trouser Fabrics': next, 'Trouser Fabrics Detail': '' } : current
                      )
                    }}
                  />
                ) : null}
                {showTrouserDetail ? (
                  <FieldSelect
                    label="Trouser Fabrics Detail"
                    fieldKey="Trouser Fabrics Detail"
                    value={fields['Trouser Fabrics Detail'] ?? ''}
                    options={trouserDetails}
                    allowEmpty
                    invalid={missingKeys.has('Trouser Fabrics Detail')}
                    onChange={(next) => setField('Trouser Fabrics Detail', next)}
                  />
                ) : null}
                <FieldSelect
                  label="Work Technique"
                  fieldKey="Work Technique"
                  value={fields['Work Technique'] ?? ''}
                  options={lists.workTechnique}
                  invalid={missingKeys.has('Work Technique')}
                  onChange={(next) => setField('Work Technique', next)}
                />
                <label
                  className="sm:col-span-2"
                  data-laam-field="Additional Description"
                  data-laam-missing={missingKeys.has('Additional Description') ? 'true' : undefined}
                >
                  <span className={labelClass}>Additional description</span>
                  <textarea
                    className={controlClass(missingKeys.has('Additional Description'), 'h-32 resize-y')}
                    value={fields['Additional Description'] ?? ''}
                    aria-invalid={missingKeys.has('Additional Description')}
                    onChange={(event) => setField('Additional Description', event.target.value)}
                  />
                </label>
                <div
                  className="sm:col-span-2"
                  data-laam-field="Images"
                  data-laam-missing={missingKeys.has('Images') ? 'true' : undefined}
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label htmlFor="laam-images" className="text-sm font-medium text-gray-700 dark:text-gray-300">
                      Images
                    </label>
                    <button
                      type="button"
                      onClick={() => void checkShopifyImages()}
                      disabled={checkingShopifyImages || loadingPreview}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600"
                    >
                      {checkingShopifyImages ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      Check Shopify
                    </button>
                  </div>
                  <textarea
                    id="laam-images"
                    className={controlClass(missingKeys.has('Images'), 'h-28 resize-y')}
                    value={fields.Images ?? ''}
                    placeholder="Paste at least 3 different image URLs. End each URL with a comma."
                    aria-invalid={missingKeys.has('Images')}
                    onChange={(event) => setField('Images', event.target.value)}
                  />
                  <span className="mt-1 block text-xs text-gray-500 dark:text-gray-400">
                    {imagesCheckNotice ||
                      'Check Shopify to fill the image URLs for this product. Dummy brand image URLs stay when the product is not on Shopify. Laam needs 3 different URLs.'}
                  </span>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Variants</h3>
                <div className="mt-2 space-y-3">
                  {(multiColor ? colors : [{ color: '', colorType: '', colorTypeDetail: '' }]).map((group) => {
                    const groupDetails = lists.colorTypeDetails[group.colorType] ?? []
                    const showGroupDetail = laamReviewShowsDetail(group.colorType, lists.colorTypeDetails)
                    const groupVariants = multiColor
                      ? variants
                          .map((variant, index) => ({ variant, index }))
                          .filter(
                            ({ variant }) =>
                              (variant.Color ?? '').trim().toLowerCase() === group.color.toLowerCase()
                          )
                      : variants.map((variant, index) => ({ variant, index }))
                    return (
                      <div
                        key={group.color || 'variants'}
                        className={multiColor ? 'space-y-3 rounded-lg border border-gray-200 p-3 dark:border-gray-600' : 'space-y-3'}
                      >
                        {multiColor ? (
                          <>
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">{group.color}</h4>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <FieldSelect
                                label="Color Type"
                                fieldKey={`color:${group.color}:Color Type`}
                                value={group.colorType}
                                options={lists.colorType}
                                allowEmpty
                                invalid={missingKeys.has(`color:${group.color}:Color Type`)}
                                onChange={(next) =>
                                  setColors((current) =>
                                    current.map((item) =>
                                      item.color === group.color
                                        ? { ...item, colorType: next, colorTypeDetail: '' }
                                        : item
                                    )
                                  )
                                }
                              />
                              {showGroupDetail ? (
                                <FieldSelect
                                  label="Color Type Detail"
                                  fieldKey={`color:${group.color}:Color Type Detail`}
                                  value={group.colorTypeDetail}
                                  options={groupDetails}
                                  allowEmpty
                                  invalid={missingKeys.has(`color:${group.color}:Color Type Detail`)}
                                  onChange={(next) =>
                                    setColors((current) =>
                                      current.map((item) =>
                                        item.color === group.color ? { ...item, colorTypeDetail: next } : item
                                      )
                                    )
                                  }
                                />
                              ) : null}
                            </div>
                          </>
                        ) : null}
                        {groupVariants.map(({ variant, index }) => (
                          <div
                            key={`${variant['LAAM SKU']}-${index}`}
                            className="grid grid-cols-1 gap-3 rounded-lg border border-gray-200 p-3 sm:grid-cols-4 dark:border-gray-600"
                          >
                            <FieldSelect
                              label="Size"
                              fieldKey={`variant:${index}:Variant Value`}
                              value={variant['Variant Value']}
                              options={lists.sizes}
                              invalid={missingKeys.has(`variant:${index}:Variant Value`)}
                              onChange={(next) =>
                                setVariants((current) =>
                                  current.map((row, rowIndex) =>
                                    rowIndex === index ? { ...row, 'Variant Value': next } : row
                                  )
                                )
                              }
                            />
                            <label
                              data-laam-field={`variant:${index}:LAAM SKU`}
                              data-laam-missing={missingKeys.has(`variant:${index}:LAAM SKU`) ? 'true' : undefined}
                            >
                              <span className={labelClass}>LAAM SKU</span>
                              <input
                                className={controlClass(missingKeys.has(`variant:${index}:LAAM SKU`))}
                                value={variant['LAAM SKU']}
                                aria-invalid={missingKeys.has(`variant:${index}:LAAM SKU`)}
                                onChange={(event) =>
                                  setVariants((current) =>
                                    current.map((row, rowIndex) =>
                                      rowIndex === index ? { ...row, 'LAAM SKU': event.target.value } : row
                                    )
                                  )
                                }
                              />
                            </label>
                            <label
                              data-laam-field={`variant:${index}:Barcode`}
                              data-laam-missing={missingKeys.has(`variant:${index}:Barcode`) ? 'true' : undefined}
                            >
                              <span className={labelClass}>Barcode</span>
                              <input
                                className={controlClass(missingKeys.has(`variant:${index}:Barcode`))}
                                value={variant.Barcode}
                                aria-invalid={missingKeys.has(`variant:${index}:Barcode`)}
                                onChange={(event) =>
                                  setVariants((current) =>
                                    current.map((row, rowIndex) =>
                                      rowIndex === index ? { ...row, Barcode: event.target.value } : row
                                    )
                                  )
                                }
                              />
                            </label>
                            <label
                              data-laam-field={`variant:${index}:Price`}
                              data-laam-missing={missingKeys.has(`variant:${index}:Price`) ? 'true' : undefined}
                            >
                              <span className={labelClass}>Price</span>
                              <input
                                className={controlClass(missingKeys.has(`variant:${index}:Price`))}
                                inputMode="decimal"
                                value={variant.Price}
                                aria-invalid={missingKeys.has(`variant:${index}:Price`)}
                                onChange={(event) =>
                                  setVariants((current) =>
                                    current.map((row, rowIndex) =>
                                      rowIndex === index ? { ...row, Price: event.target.value } : row
                                    )
                                  )
                                }
                              />
                            </label>
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {loadingOptions || loadingPreview ? (
            <p className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {loadingPreview ? 'Loading Laam product fields…' : 'Loading Laam template options…'}
            </p>
          ) : null}
          {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
          {notice ? <p className="text-sm text-green-700 dark:text-green-300">{notice}</p> : null}
        </FormModalBody>
        <FormModalFooter>
          {onBack ? (
            <button type="button" onClick={onBack} disabled={downloading} className={formModalSecondaryButtonClass}>
              Back
            </button>
          ) : (
            <button type="button" onClick={onClose} disabled={downloading} className={formModalSecondaryButtonClass}>
              Close
            </button>
          )}
          <button
            type="button"
            onClick={() => void download()}
            disabled={busy || productIds.length === 0 || (singleProduct && !fields)}
            className={`${formModalPrimaryButtonClass}${
              downloadBlocked && formIncomplete
                ? ' ring-2 ring-red-400 ring-offset-2 ring-offset-primary-700'
                : ''
            }`}
          >
            {downloading ? 'Downloading…' : format === 'csv' ? 'Download CSV' : 'Download Excel'}
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
