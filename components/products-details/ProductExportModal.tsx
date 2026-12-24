'use client'

import { useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet, Loader2, Store } from 'lucide-react'
import {
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalOverlayClass,
  formModalPanelClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import LaamExportModal from '@/components/products-details/LaamExportModal'
import { fetchPosStockRowsByName, posStockBrandFromRows } from '@/lib/posStockProductLookup'
import { colorCodeForProduct, uniqueProductColors } from '@/lib/productColorExport'
import { downloadProductShopifyCsv } from '@/lib/productShopifyExport'
import type { ProductDetail } from '@/lib/productDetails'
import { normalizeProductCategory } from '@/lib/productVariants'
import { normalizeBrandKey, resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

type LaamBrandKey = 'shaposh' | 'subrang'
type LaamCategory = 'Women' | 'Kids'

type ProductExportModalProps = {
  product: ProductDetail | null
  onClose: () => void
}

type LaamExportTarget = {
  brand: LaamBrandKey
  color?: string
}

const destinationButtonClass =
  'flex w-full items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left hover:border-primary-400 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:hover:border-primary-500 dark:hover:bg-gray-700'

const colorButtonClass =
  'inline-flex items-center justify-center rounded-md border px-2.5 py-1.5 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50'

function laamBrandFromPos(brand: string): LaamBrandKey | null {
  const key = normalizeBrandKey(brand)
  if (key === 'shaposh') return 'shaposh'
  if (key === 'subrang') return 'subrang'
  return null
}

function laamBrandLabel(brand: LaamBrandKey): string {
  return brand === 'shaposh' ? 'Laam SHAPOSH' : 'Laam SUBRANG'
}

export default function ProductExportModal({ product, onClose }: ProductExportModalProps) {
  const [stores, setStores] = useState<ShopifyStoreRow[]>([])
  const [storesLoading, setStoresLoading] = useState(true)
  const [storesError, setStoresError] = useState('')
  const [posBrand, setPosBrand] = useState('')
  const [brandLoading, setBrandLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [laamTarget, setLaamTarget] = useState<LaamExportTarget | null>(null)
  const [loadedProductId, setLoadedProductId] = useState('')

  const category = useMemo<LaamCategory>(() => {
    const resolved = normalizeProductCategory(product?.category ?? '')
    return resolved === 'Kids' ? 'Kids' : 'Women'
  }, [product?.category])

  const colors = useMemo(() => (product ? uniqueProductColors(product) : []), [product])
  const matchedLaamBrand = laamBrandFromPos(posBrand)
  const matchedStore = useMemo(
    () => (posBrand ? resolveStoreForPosBrand(posBrand, stores) : null),
    [posBrand, stores]
  )
  const loading = !product || loadedProductId !== product.id || storesLoading || brandLoading
  const canExportShopify = Boolean(matchedStore)
  const canExportLaam = Boolean(matchedLaamBrand)

  useEffect(() => {
    if (!product) {
      setLaamTarget(null)
      setNotice('')
      setPosBrand('')
      return
    }

    let cancelled = false
    setLaamTarget(null)
    setNotice('')
    setLoadedProductId('')
    setStoresLoading(true)
    setStoresError('')
    setBrandLoading(true)
    setPosBrand('')

    const storesRequest = fetch('/api/shopify/stores', { cache: 'no-store', credentials: 'include' })
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as { stores?: ShopifyStoreRow[]; error?: string }
        if (!response.ok) throw new Error(payload.error || 'Could not load connected stores.')
        if (!cancelled) setStores(payload.stores ?? [])
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setStores([])
        setStoresError(err instanceof Error ? err.message : 'Could not load connected stores.')
      })
      .finally(() => {
        if (!cancelled) setStoresLoading(false)
      })

    const brandRequest = fetchPosStockRowsByName(product.item_code)
      .then((rows) => {
        if (!cancelled) setPosBrand(posStockBrandFromRows(rows))
      })
      .catch(() => {
        if (!cancelled) setPosBrand('')
      })
      .finally(() => {
        if (!cancelled) setBrandLoading(false)
      })

    void Promise.all([storesRequest, brandRequest]).finally(() => {
      if (!cancelled) setLoadedProductId(product.id)
    })

    return () => {
      cancelled = true
    }
  }, [product])

  if (!product) return null

  if (laamTarget) {
    const scope = [product.title || product.item_code, laamTarget.color].filter(Boolean).join(' | ')
    return (
      <LaamExportModal
        open
        productIds={[product.id]}
        selectedCount={1}
        initialCategory={category}
        initialBrand={laamTarget.brand}
        lockCategory
        lockBrand
        colorFilter={laamTarget.color}
        scopeLabelOverride={scope}
        onBack={() => setLaamTarget(null)}
        onClose={onClose}
      />
    )
  }

  const exportShopify = (color?: string) => {
    if (!matchedStore) return
    downloadProductShopifyCsv(product, color)
    const target = color ? `${color} Shopify CSV` : 'Shopify CSV'
    setNotice(`Downloaded ${target} for ${matchedStore.shop_name || matchedStore.domain}.`)
  }

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true" aria-labelledby="product-export-title">
      <div className={`${formModalPanelClass} max-w-lg`}>
        <FormModalHeader
          title="Export product"
          titleId="product-export-title"
          subtitle={product.title || product.item_code}
          onClose={onClose}
        />
        <FormModalBody className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Download this product for the matching Shopify store and Laam brand.
            {loading ? ' Checking POS Brand…' : posBrand ? ` POS Brand: ${posBrand}.` : ' POS Brand was not found for this Item Code.'}
          </p>

          {loading ? (
            <p className="inline-flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading brand match…
            </p>
          ) : (
            <>
              {storesError ? <p className="text-sm text-red-600 dark:text-red-400">{storesError}</p> : null}

              {!canExportShopify && !canExportLaam ? (
                <p className="text-sm text-amber-700 dark:text-amber-300">
                  No Shopify store or Laam brand matches this product POS Brand.
                </p>
              ) : (
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Full product</h3>
                  {matchedStore ? (
                    <button type="button" onClick={() => exportShopify()} className={destinationButtonClass}>
                      <Store className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                          Shopify · {matchedStore.shop_name || matchedStore.domain}
                        </span>
                        <span className="block truncate text-xs text-gray-500 dark:text-gray-400">
                          {matchedStore.domain}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <p className="text-sm text-amber-700 dark:text-amber-300">
                      No connected Shopify store matches this POS Brand.
                    </p>
                  )}
                  {matchedLaamBrand ? (
                    <button
                      type="button"
                      onClick={() => setLaamTarget({ brand: matchedLaamBrand })}
                      className={destinationButtonClass}
                    >
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-gray-900 dark:text-gray-100">
                          {laamBrandLabel(matchedLaamBrand)}
                        </span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">
                          {category} Excel or CSV
                        </span>
                      </span>
                    </button>
                  ) : (
                    <p className="text-sm text-amber-700 dark:text-amber-300">
                      POS Brand does not match Laam SHAPOSH or Laam SUBRANG.
                    </p>
                  )}
                </section>
              )}

              {colors.length > 0 && (canExportShopify || canExportLaam) ? (
                <section className="space-y-3 border-t border-gray-200 pt-4 dark:border-gray-600">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Export by color</h3>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Each color downloads as its own product file. The color name is shown on the download.
                    </p>
                  </div>
                  <ul className="space-y-2">
                    {colors.map((color) => {
                      const code = colorCodeForProduct(product, color)
                      return (
                        <li
                          key={color}
                          className="rounded-lg border border-gray-200 bg-white px-3 py-2.5 dark:border-gray-600 dark:bg-gray-800"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">{color}</p>
                              {code ? (
                                <p className="truncate text-xs text-gray-500 dark:text-gray-400">Color code {code}</p>
                              ) : (
                                <p className="text-xs text-gray-500 dark:text-gray-400">Separate color file</p>
                              )}
                            </div>
                            <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                              {canExportShopify ? (
                                <button
                                  type="button"
                                  onClick={() => exportShopify(color)}
                                  className={`${colorButtonClass} border-primary-300 bg-primary-50 text-primary-800 hover:bg-primary-100 dark:border-primary-500 dark:bg-primary-800 dark:text-white dark:hover:bg-primary-700`}
                                >
                                  Shopify · {color}
                                </button>
                              ) : null}
                              {matchedLaamBrand ? (
                                <button
                                  type="button"
                                  onClick={() => setLaamTarget({ brand: matchedLaamBrand, color })}
                                  className={`${colorButtonClass} border-gray-200 bg-gray-50 text-gray-800 hover:bg-gray-100 dark:border-gray-500 dark:bg-gray-700 dark:text-gray-100 dark:hover:bg-gray-600`}
                                >
                                  Laam · {color}
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ) : null}
            </>
          )}

          {notice ? <p className="text-sm text-green-700 dark:text-green-300">{notice}</p> : null}
        </FormModalBody>
        <FormModalFooter>
          <button type="button" onClick={onClose} className={formModalSecondaryButtonClass}>
            Close
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
