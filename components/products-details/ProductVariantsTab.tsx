'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import { sizeChartCheckboxClass } from '@/components/size-chart/sizeChartStyles'
import { sortSizeLabels } from '@/lib/sizeVariants'
import { normalizePosStockSku } from '@/lib/posStock'
import {
  buildPosStockVariantDetailsIndexFromRows,
  fetchPosStockRowsByName,
  posStockVariantColorSizeKey,
  summarizePosStockByName,
  type PosStockVariantMatch,
} from '@/lib/posStockProductLookup'
import {
  applyVariantSkus,
  buildVariantSku,
  formatVariantLabel,
  resolveSizeChartCategory,
  syncProductVariantRows,
  type ProductVariantRow,
  type ProductVariantsData,
} from '@/lib/productVariants'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const tableInputClass =
  'w-full min-w-0 px-2 py-1.5 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

type ProductVariantsTabProps = {
  data: ProductVariantsData
  onChange: (next: ProductVariantsData) => void
  category: string
  itemCode?: string
  defaultSalePrice?: string
  defaultRetailPrice?: string
  discountPercent?: string
  onDiscountPercentChange?: (value: string) => void
  disabled?: boolean
}

function withDefaultPrices(
  rows: ProductVariantRow[],
  defaultSalePrice: string,
  defaultRetailPrice: string
): ProductVariantRow[] {
  const sale = defaultSalePrice.trim()
  const retail = defaultRetailPrice.trim()
  if (!sale && !retail) return rows
  return rows.map((row) => ({
    ...row,
    sale_price: row.sale_price.trim() ? row.sale_price : sale,
    retail_price: row.retail_price.trim() ? row.retail_price : retail,
  }))
}

function colorCodeKey(color: string): string {
  return color.trim().toLowerCase()
}

function formatMoneyInput(value: number): string {
  if (!Number.isFinite(value)) return ''
  const rounded = Math.round(value * 100) / 100
  const fixed = rounded.toFixed(2)
  return fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

function formatQuantityInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return ''
  return String(Math.max(0, Math.trunc(value)))
}

function computeSalePriceFromRetail(retailRaw: string, discountRaw: string): string {
  const retail = Number(retailRaw ?? '')
  const discount = Number(discountRaw ?? '')
  if (!Number.isFinite(retail) || retail < 0) return ''
  const safeDiscount = Number.isFinite(discount) ? Math.min(Math.max(discount, 0), 100) : 0
  return formatMoneyInput(retail - (retail * safeDiscount) / 100)
}

type PosMatchedPriceFields = { retail: string; sale: string; quantity: string; barcode: string }

/** Apply POS Stock SKU + barcode + sale + retail + quantity by color + size (same row as the SKU). */
function applyPosStockVariantFields(
  rows: ProductVariantRow[],
  itemCode: string,
  colorCodes: Record<string, string>,
  detailsByColorSize: Map<string, PosStockVariantMatch> | null
): { rows: ProductVariantRow[]; matchedPrices: Map<string, PosMatchedPriceFields> } {
  const matchedPrices = new Map<string, PosMatchedPriceFields>()
  if (!detailsByColorSize || detailsByColorSize.size === 0) {
    return {
      rows: applyVariantSkus(rows, itemCode, colorCodes, null),
      matchedPrices,
    }
  }

  const nextRows = rows.map((row) => {
    const match = detailsByColorSize.get(posStockVariantColorSizeKey(row.color, row.size))
    if (!match) {
      return {
        ...row,
        sku: buildVariantSku(itemCode, colorCodes[colorCodeKey(row.color)] ?? '', row.size),
      }
    }

    const sku =
      match.sku.trim() ||
      buildVariantSku(itemCode, colorCodes[colorCodeKey(row.color)] ?? '', row.size)
    const barcode = match.barcode.trim()
    const retail =
      match.retail_price !== null && Number.isFinite(match.retail_price)
        ? formatMoneyInput(match.retail_price)
        : ''
    const sale =
      match.sale_price !== null && Number.isFinite(match.sale_price)
        ? formatMoneyInput(match.sale_price)
        : ''
    const quantity =
      match.quantity !== null && Number.isFinite(match.quantity)
        ? formatQuantityInput(match.quantity)
        : ''

    const skuKey = normalizePosStockSku(sku)
    if (skuKey && (retail || sale || quantity !== '' || barcode)) {
      matchedPrices.set(skuKey, { retail, sale, quantity, barcode })
    }

    return {
      ...row,
      sku,
      barcode: barcode !== '' ? barcode : row.barcode,
      retail_price: retail !== '' ? retail : row.retail_price,
      sale_price: sale !== '' ? sale : row.sale_price,
      quantity: quantity !== '' ? quantity : row.quantity,
    }
  })

  return { rows: nextRows, matchedPrices }
}

function OptionValueEditor({
  label,
  hint,
  required,
  values,
  footer,
  hideValueChips = false,
  placeholder,
  onAdd,
  onRemove,
  disabled,
}: {
  label: string
  hint?: string
  required?: boolean
  values: string[]
  footer?: ReactNode
  hideValueChips?: boolean
  placeholder: string
  onAdd: (value: string) => void
  onRemove: (value: string) => void
  disabled?: boolean
}) {
  const [draft, setDraft] = useState('')

  const handleAdd = () => {
    const value = draft.trim()
    if (!value) return
    onAdd(value)
    setDraft('')
  }

  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4">
      <div className="mb-3 flex items-center gap-1.5">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {label}
          {required ? <span className="text-red-500"> *</span> : null}
        </p>
        {hint ? (
          <FieldInfoIcon ariaLabel={`${label} help`} title={hint}>
            {hint}
          </FieldInfoIcon>
        ) : null}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleAdd()
            }
          }}
          placeholder={placeholder}
          className={inputClass}
          disabled={disabled}
        />
        <button
          type="button"
          onClick={handleAdd}
          disabled={disabled || !draft.trim()}
          className="inline-flex box-border h-10 shrink-0 items-center gap-1 rounded-md border border-primary-600 bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Add
        </button>
      </div>
      {!hideValueChips ? (
        values.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {values.map((value) => (
              <span
                key={value}
                className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2.5 py-1 text-sm text-gray-800 dark:border-gray-500 dark:bg-gray-800 dark:text-gray-100"
              >
                {value}
                <button
                  type="button"
                  onClick={() => onRemove(value)}
                  disabled={disabled}
                  className="rounded-full p-0.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50 dark:hover:bg-gray-700 dark:hover:text-gray-100"
                  aria-label={`Remove ${value}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">No values yet.</p>
        )
      ) : null}
      {footer ? <div className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-600">{footer}</div> : null}
    </div>
  )
}

function SizeCheckboxPicker({
  categoryLabel,
  sizeLabels,
  autoSizes,
  selectedSizes,
  onSetChecked,
  disabled,
}: {
  categoryLabel: string
  sizeLabels: string[]
  autoSizes: string[]
  selectedSizes: string[]
  onSetChecked: (size: string, checked: boolean) => void
  disabled?: boolean
}) {
  const autoSet = useMemo(() => new Set(autoSizes.map((s) => s.toUpperCase())), [autoSizes])
  const selectedSet = useMemo(() => new Set(selectedSizes.map((s) => s.toUpperCase())), [selectedSizes])

  const autoSizeLabels = useMemo(
    () => sizeLabels.filter((size) => autoSet.has(size.toUpperCase())),
    [sizeLabels, autoSet]
  )
  const manualSizeLabels = useMemo(
    () => sizeLabels.filter((size) => !autoSet.has(size.toUpperCase())),
    [sizeLabels, autoSet]
  )

  const renderSizeCheckbox = (size: string) => (
    <label
      key={size}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-1 py-0.5 text-sm text-gray-700 hover:bg-white/60 dark:text-gray-300 dark:hover:bg-gray-800/60"
    >
      <input
        type="checkbox"
        className={sizeChartCheckboxClass}
        checked={selectedSet.has(size.toUpperCase())}
        disabled={disabled}
        onChange={(e) => onSetChecked(size, e.target.checked)}
      />
      <span>{size}</span>
    </label>
  )

  const sizeHelp = `Sizes from Settings → Variants (${categoryLabel}). Connecting Item Code selects the sizes that exist on POS Stock for that Name; you can still tick or untick manually.`

  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4">
      <div className="mb-3 flex items-center gap-1.5">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Size</p>
        <FieldInfoIcon ariaLabel="Size help" title={sizeHelp}>
          {sizeHelp}
        </FieldInfoIcon>
      </div>

      {sizeLabels.length === 0 ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Set Category to Women or Kids on the Details tab to load sizes.
        </p>
      ) : (
        <div className="space-y-3">
          {autoSizeLabels.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Auto
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                {autoSizeLabels.map((size) => renderSizeCheckbox(size))}
              </div>
            </div>
          ) : null}

          {manualSizeLabels.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Manual
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5">
                {manualSizeLabels.map((size) => renderSizeCheckbox(size))}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {selectedSizes.length > 0 ? (
        <div className="mt-3 border-t border-gray-200 pt-3 dark:border-gray-600">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Selected ({selectedSizes.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {selectedSizes.map((size) => (
              <span
                key={size}
                className="inline-flex items-center gap-1 rounded-full border border-gray-300 bg-white px-2.5 py-1 text-sm text-gray-800 dark:border-gray-500 dark:bg-gray-800 dark:text-gray-100"
              >
                {size}
                <button
                  type="button"
                  onClick={() => onSetChecked(size, false)}
                  disabled={disabled}
                  className="rounded-full p-0.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50 dark:hover:bg-gray-700 dark:hover:text-gray-100"
                  aria-label={`Remove size ${size}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default function ProductVariantsTab({
  data,
  onChange,
  category,
  itemCode = '',
  defaultSalePrice = '',
  defaultRetailPrice = '',
  discountPercent = '',
  onDiscountPercentChange,
  disabled = false,
}: ProductVariantsTabProps) {
  const { sizesForCategory, autoSelectSizesForCategory } = useSizeVariants()
  const sizeCategory = resolveSizeChartCategory(category)
  const sizeLabels = sizeCategory ? sizesForCategory(sizeCategory) : []
  const autoSizes = sizeCategory ? autoSelectSizesForCategory(sizeCategory) : []
  const categoryLabel = sizeCategory === 'kids' ? 'Kids' : sizeCategory === 'women' ? 'Women' : '—'
  const autoSizesKey = autoSizes.join('|')
  const sizeLabelsKey = sizeLabels.join('|')
  const variantRowsLength = data.rows.length
  const seededCategoryRef = useRef<'women' | 'kids' | null>(null)
  const posStockVariantsSeedRef = useRef('')
  const posStockPricesBySkuRef = useRef<Map<string, PosMatchedPriceFields>>(new Map())
  const dataRef = useRef(data)
  dataRef.current = data

  /** Color/size/color-code matrix (excludes SKU) so POS SKU resolve re-runs only when needed. */
  const variantMatrixSignature = useMemo(
    () =>
      `${itemCode.trim()}\n${JSON.stringify(data.color_codes)}\n` +
      data.rows.map((row) => `${row.color.trim()}\t${row.size.trim()}`).join('\n'),
    [itemCode, data.color_codes, data.rows]
  )

  const hasPosStockPricesForRow = (row: ProductVariantRow): boolean => {
    const key = normalizePosStockSku(row.sku)
    return Boolean(key && posStockPricesBySkuRef.current.has(key))
  }

  const posStockSaleForRow = (row: ProductVariantRow): string => {
    const key = normalizePosStockSku(row.sku)
    return posStockPricesBySkuRef.current.get(key)?.sale ?? row.sale_price
  }

  const updateData = (patch: Partial<ProductVariantsData>) => {
    const next: ProductVariantsData = {
      colors: patch.colors ?? data.colors,
      color_codes: patch.color_codes ?? data.color_codes,
      sizes: patch.sizes ?? data.sizes,
      rows: patch.rows ?? data.rows,
      price_adjustment: patch.price_adjustment ?? data.price_adjustment,
      discount_percent: patch.discount_percent ?? data.discount_percent,
    }
    const syncedRows = syncProductVariantRows(next.colors, next.sizes, next.rows)
    onChange({
      ...next,
      rows: withDefaultPrices(syncedRows, defaultSalePrice, defaultRetailPrice),
    })
  }

  const addColor = (value: string) => {
    const key = value.toLowerCase()
    if (data.colors.some((c) => c.toLowerCase() === key)) return
    updateData({ colors: [...data.colors, value] })
  }

  const removeColor = (value: string) => {
    const key = colorCodeKey(value)
    const nextCodes = { ...data.color_codes }
    delete nextCodes[key]
    updateData({ colors: data.colors.filter((c) => c !== value), color_codes: nextCodes })
  }

  const setColorCode = (color: string, code: string) => {
    updateData({
      color_codes: {
        ...data.color_codes,
        [colorCodeKey(color)]: code.toUpperCase(),
      },
    })
  }

  useEffect(() => {
    if (!sizeCategory || autoSizes.length === 0) return
    if (data.sizes.length > 0) {
      seededCategoryRef.current = sizeCategory
      return
    }
    if (seededCategoryRef.current === sizeCategory) return
    if (itemCode.trim()) return
    seededCategoryRef.current = sizeCategory
    updateData({ sizes: [...autoSizes] })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed auto sizes once per category
  }, [sizeCategory, autoSizesKey, data.sizes.length, itemCode])

  useEffect(() => {
    const code = itemCode.trim()
    if (!code) {
      posStockVariantsSeedRef.current = ''
      return
    }

    let cancelled = false
    void (async () => {
      try {
        // Fresh by-name fetch so POS Stock page edits (sizes / SKU / barcode / price / qty) sync here.
        const rows = await fetchPosStockRowsByName(code)
        if (cancelled) return
        const summary = summarizePosStockByName(rows, code)
        if (!summary) return

        const fingerprint = summary.rows
          .map(
            (row) =>
              `${row.color}|${row.size}|${row.sku}|${row.barcode}|${row.base_price}|${row.sale_price}|${row.quantity}`
          )
          .join(';')
        const seedKey = `${code}::${sizeCategory ?? ''}::${sizeLabels.join('|')}::${fingerprint}`
        if (posStockVariantsSeedRef.current === seedKey) return

        const current = dataRef.current
        const nextColors = [...current.colors]
        let colorsChanged = false
        for (const color of summary.colors) {
          if (!nextColors.some((entry) => entry.toLowerCase() === color.toLowerCase())) {
            nextColors.push(color)
            colorsChanged = true
          }
        }

        const nextColorCodes = { ...current.color_codes }
        let codesChanged = false
        for (const color of nextColors) {
          const key = colorCodeKey(color)
          const inferred = summary.color_codes[key]
          if (inferred && nextColorCodes[key] !== inferred) {
            nextColorCodes[key] = inferred
            codesChanged = true
          }
        }

        // Select the sizes that exist on POS Stock for this Name (replace auto defaults).
        const sizeLabelMap = new Map(sizeLabels.map((size) => [size.toUpperCase(), size]))
        const posSizes = summary.sizes.map((size) => sizeLabelMap.get(size.toUpperCase()) ?? size.trim()).filter(Boolean)
        const nextSizes =
          posSizes.length > 0
            ? sortSizeLabels(posSizes, sizeLabels.length > 0 ? sizeLabels : posSizes)
            : current.sizes
        const sizesChanged =
          nextSizes.length !== current.sizes.length ||
          nextSizes.some((size, index) => size.toUpperCase() !== (current.sizes[index] ?? '').toUpperCase())

        posStockVariantsSeedRef.current = seedKey
        const next: ProductVariantsData = {
          ...current,
          colors: colorsChanged ? nextColors : current.colors,
          color_codes: codesChanged ? nextColorCodes : current.color_codes,
          sizes: sizesChanged ? nextSizes : current.sizes,
        }
        const syncedRows = syncProductVariantRows(next.colors, next.sizes, next.rows)
        const detailsIndex = buildPosStockVariantDetailsIndexFromRows(summary.rows)
        const applied = applyPosStockVariantFields(syncedRows, code, next.color_codes, detailsIndex)
        if (applied.matchedPrices.size > 0) {
          posStockPricesBySkuRef.current = new Map([
            ...posStockPricesBySkuRef.current,
            ...applied.matchedPrices,
          ])
        }
        const rowsOut = withDefaultPrices(applied.rows, defaultSalePrice, defaultRetailPrice)
        const unchanged =
          !colorsChanged &&
          !codesChanged &&
          !sizesChanged &&
          rowsOut.every(
            (row, index) =>
              row.sku === current.rows[index]?.sku &&
              row.barcode === current.rows[index]?.barcode &&
              row.retail_price === current.rows[index]?.retail_price &&
              row.sale_price === current.rows[index]?.sale_price &&
              row.quantity === current.rows[index]?.quantity
          )
        if (unchanged) return
        onChange({
          ...next,
          rows: rowsOut,
        })
      } catch {
        // POS Stock lookup is optional for variants.
      }
    })()

    return () => {
      cancelled = true
    }
    // sizeLabelsKey covers sizeLabels contents; avoid depending on a new array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional sizeLabelsKey stand-in
  }, [itemCode, sizeCategory, sizeLabelsKey, defaultSalePrice, defaultRetailPrice, onChange])

  useEffect(() => {
    if (variantRowsLength === 0) return

    let cancelled = false
    void (async () => {
      const code = itemCode.trim()
      let detailsIndex: Map<string, PosStockVariantMatch> | null = null
      if (code) {
        try {
          const rows = await fetchPosStockRowsByName(code)
          if (cancelled) return
          detailsIndex = buildPosStockVariantDetailsIndexFromRows(rows)
        } catch {
          detailsIndex = null
        }
      }
      if (cancelled) return

      const current = dataRef.current
      const applied = applyPosStockVariantFields(
        current.rows,
        itemCode,
        current.color_codes,
        detailsIndex
      )
      if (applied.matchedPrices.size > 0) {
        posStockPricesBySkuRef.current = new Map([
          ...posStockPricesBySkuRef.current,
          ...applied.matchedPrices,
        ])
      }
      const same = applied.rows.every(
        (row, index) =>
          row.sku === current.rows[index]?.sku &&
          row.barcode === current.rows[index]?.barcode &&
          row.retail_price === current.rows[index]?.retail_price &&
          row.sale_price === current.rows[index]?.sale_price &&
          row.quantity === current.rows[index]?.quantity
      )
      if (same) return
      onChange({ ...current, rows: applied.rows })
    })()

    return () => {
      cancelled = true
    }
  }, [variantMatrixSignature, variantRowsLength, itemCode, onChange])

  useEffect(() => {
    const baseRetail = Number(defaultRetailPrice ?? '')
    const step = Number(data.price_adjustment ?? '')
    if (!Number.isFinite(baseRetail) || baseRetail < 0) return
    if (!Number.isFinite(step) || step < 0) return
    if (data.rows.length === 0) return

    const colorIndices = new Map<string, number>()
    const adjustedRows = data.rows.map((row) => {
      if (hasPosStockPricesForRow(row)) return row
      const key = colorCodeKey(row.color)
      const colorIndex = colorIndices.get(key) ?? 0
      colorIndices.set(key, colorIndex + 1)
      return {
        ...row,
        retail_price: formatMoneyInput(baseRetail + step * colorIndex),
      }
    })
    const same = adjustedRows.every((row, index) => row.retail_price === data.rows[index]?.retail_price)
    if (same) return
    onChange({ ...data, rows: adjustedRows })
  }, [data, defaultRetailPrice, onChange])

  useEffect(() => {
    if (data.rows.length === 0) return
    const nextRows = data.rows.map((row) => {
      if (hasPosStockPricesForRow(row)) {
        const posSale = posStockSaleForRow(row)
        // Prefer POS sale when present; otherwise keep row (or compute from retail + discount).
        if (posSale !== '') return { ...row, sale_price: posSale }
        const computed = computeSalePriceFromRetail(row.retail_price, discountPercent)
        return computed !== '' ? { ...row, sale_price: computed } : row
      }
      return {
        ...row,
        sale_price: computeSalePriceFromRetail(row.retail_price, discountPercent),
      }
    })
    const same = nextRows.every((row, index) => row.sale_price === data.rows[index]?.sale_price)
    if (same) return
    onChange({ ...data, rows: nextRows })
  }, [data, discountPercent, onChange])

  const setSizeChecked = (size: string, checked: boolean) => {
    const key = size.toUpperCase()
    const sizes = checked
      ? sortSizeLabels(
          [...data.sizes.filter((s) => s.toUpperCase() !== key), size],
          sizeLabels
        )
      : data.sizes.filter((s) => s.toUpperCase() !== key)
    updateData({ sizes })
  }

  const variantCount = data.rows.length

  const variantsTabHelp =
    'Color is required. Sizes are optional — uncheck all sizes to create color-only variants. Item Code loads unique colors and sizes from POS Stock rows with the same Name, and selects those sizes here.'
  const variantsTableHelp =
    'Each color + size row loads SKU, Barcode, Sale Price, Retail Price, and Quantity from the matching POS Stock row. Values refresh when POS Stock changes for that Name.'

  return (
    <div className="space-y-4 pb-6 sm:pb-8">
      <div className="flex items-center gap-1.5">
        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Variant options</p>
        <FieldInfoIcon ariaLabel="Variants help" title={variantsTabHelp}>
          {variantsTabHelp}
        </FieldInfoIcon>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
        <OptionValueEditor
          label="Color"
          required
          hideValueChips
          hint="Required — e.g. Red, Blue, Black"
          values={data.colors}
          footer={
            data.colors.length > 0 ? (
              <div>
                <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">Color Codes</p>
                <div className="space-y-2">
                  {data.colors.map((color) => (
                    <div
                      key={`code-${color}`}
                      className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto]"
                    >
                      <div className="box-border flex h-10 items-center rounded-md border border-gray-200 bg-white px-3 py-2 text-sm leading-5 text-gray-800 dark:border-gray-500 dark:bg-gray-800 dark:text-gray-100">
                        {color}
                      </div>
                      <input
                        type="text"
                        value={data.color_codes[colorCodeKey(color)] ?? ''}
                        onChange={(e) => setColorCode(color, e.target.value)}
                        placeholder="e.g. WHT"
                        className={inputClass}
                        disabled={disabled}
                        maxLength={12}
                      />
                      <button
                        type="button"
                        onClick={() => removeColor(color)}
                        disabled={disabled}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:border-gray-500 dark:bg-gray-800 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        aria-label={`Delete color ${color}`}
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-gray-400">No colors yet.</p>
            )
          }
          placeholder="Type a color and press Add"
          onAdd={addColor}
          onRemove={removeColor}
          disabled={disabled}
        />
        <SizeCheckboxPicker
          categoryLabel={categoryLabel}
          sizeLabels={sizeLabels}
          autoSizes={autoSizes}
          selectedSizes={data.sizes}
          onSetChecked={setSizeChecked}
          disabled={disabled}
        />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4">
          <label
            htmlFor="variant-price-adjustment"
            className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Price Adjustment
          </label>
          <input
            id="variant-price-adjustment"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={data.price_adjustment}
            onChange={(e) => updateData({ price_adjustment: e.target.value })}
            placeholder="e.g. 10"
            className={inputClass}
            disabled={disabled}
          />
        </div>
        <div className="min-w-0 rounded-lg border border-gray-200 bg-gray-50/80 p-3 dark:border-gray-600 dark:bg-gray-700/40 sm:p-4">
          <label
            htmlFor="variant-discount-percent"
            className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Discount %
          </label>
          <input
            id="variant-discount-percent"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={discountPercent}
            onChange={(e) => onDiscountPercentChange?.(e.target.value)}
            placeholder="e.g. 15"
            className={inputClass}
            disabled={disabled}
          />
        </div>
      </div>

      {variantCount > 0 ? (
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {variantCount} variant{variantCount === 1 ? '' : 's'}
            </p>
            <FieldInfoIcon ariaLabel="Variant table help" title={variantsTableHelp}>
              {variantsTableHelp}
            </FieldInfoIcon>
          </div>
        <div className="min-w-0 overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-600">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Variant</th>
                <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">SKU</th>
                <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Barcode</th>
                <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Sale Price</th>
                <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Retail Price</th>
                <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
              {data.rows.map((row) => (
                <tr key={`${row.color}-${row.size}`} className="bg-white dark:bg-gray-800">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-gray-900 dark:text-gray-100">
                    {formatVariantLabel(row)}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.sku}
                      readOnly
                      placeholder={itemCode.trim() ? 'Auto from POS Stock (item name + color + size)' : 'Set item code on Details tab'}
                      className={`${tableInputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={disabled}
                      tabIndex={-1}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.barcode}
                      readOnly
                      placeholder={itemCode.trim() ? 'From POS Stock' : 'Set item code on Details tab'}
                      className={`${tableInputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={disabled}
                      tabIndex={-1}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.sale_price}
                      readOnly
                      placeholder={defaultSalePrice || 'Auto from retail - discount'}
                      className={`${tableInputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={disabled}
                      tabIndex={-1}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.retail_price}
                      readOnly
                      placeholder={defaultRetailPrice || 'From POS Stock'}
                      className={`${tableInputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={disabled}
                      tabIndex={-1}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={row.quantity}
                      readOnly
                      placeholder="From POS Stock"
                      className={`${tableInputClass} cursor-default bg-gray-50 dark:bg-gray-600/50`}
                      disabled={disabled}
                      tabIndex={-1}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
          Add at least one color to generate variants. Sizes are optional.
        </div>
      )}
    </div>
  )
}
