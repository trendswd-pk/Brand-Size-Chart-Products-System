'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Loader2, RefreshCw, Search, Store, X } from 'lucide-react'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import { buildSizeChartPngPayload, type SizeChartExportLayout } from '@/lib/sizeChartExport'
import {
  fetchShopifyProductsForSizeChartUpdate,
  type ShopifyProductOption,
} from '@/lib/shopifyProductsClient'
import {
  updateSizeChartOnShopifyProducts,
  type UpdateSizeChartOnShopifyResult,
} from '@/lib/sizeChartShopifyUpdate'
import type { MeasurementFieldsCatalog } from '@/lib/measurementFields'
import type { SizeChart, SizeChartCategory } from '@/lib/sizeCharts'
import type { GarmentTypeRow } from '@/lib/sizeVariants'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import ShopifyStorePickList from '@/components/shopify/ShopifyStorePickList'
import { fetchConnectedShopifyStores } from '@/lib/connectedShopifyStoresClient'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

type UpdateSizeChartOnShopifyModalProps = {
  open: boolean
  chart: SizeChart | null
  category: SizeChartCategory
  exportTitle: string
  exportLayout: SizeChartExportLayout
  sizeLabels: string[]
  garmentTypeOptions: GarmentTypeRow[]
  catalog: MeasurementFieldsCatalog
  onClose: () => void
  onSuccess: () => void
}

type Phase = 'store' | 'pick' | 'updating' | 'success' | 'error'

export default function UpdateSizeChartOnShopifyModal({
  open,
  chart,
  category,
  exportTitle,
  exportLayout,
  sizeLabels,
  garmentTypeOptions,
  catalog,
  onClose,
  onSuccess,
}: UpdateSizeChartOnShopifyModalProps) {
  const [phase, setPhase] = useState<Phase>('pick')
  const [products, setProducts] = useState<ShopifyProductOption[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [result, setResult] = useState<UpdateSizeChartOnShopifyResult | null>(null)
  const [loadedOnce, setLoadedOnce] = useState(false)
  const [stores, setStores] = useState<ShopifyStoreRow[]>([])
  const [storesLoading, setStoresLoading] = useState(false)
  const [storesError, setStoresError] = useState('')
  const [selectedStore, setSelectedStore] = useState<ShopifyStoreRow | null>(null)

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const loadProducts = async (search: string, force = false, storeId = selectedStore?.id) => {
    if (!storeId) return
    if (loading) return
    if (loadedOnce && !force && !search.trim()) return
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await fetchShopifyProductsForSizeChartUpdate(search, storeId)
      setProducts(rows)
      setLoadedOnce(true)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load Shopify products.')
      if (!loadedOnce) setProducts([])
    } finally {
      setLoading(false)
    }
  }

  const loadStores = async () => {
    setStoresLoading(true)
    setStoresError('')
    try {
      setStores(await fetchConnectedShopifyStores())
    } catch (err) {
      setStores([])
      setStoresError(err instanceof Error ? err.message : 'Could not load connected stores.')
    } finally {
      setStoresLoading(false)
    }
  }

  useEffect(() => {
    if (!open || !chart) return
    setPhase('store')
    setSelectedIds([])
    setQuery('')
    setActionError(null)
    setResult(null)
    setLoadedOnce(false)
    setProducts([])
    setSelectedStore(null)
    void loadStores()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset when modal opens for a chart
  }, [open, chart?.id])

  const titleById = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of products) map.set(row.id, row.title)
    return map
  }, [products])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.handle.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q)
    )
  }, [products, query])

  if (!open || !chart) return null

  const toggleProduct = (id: string) => {
    if (phase !== 'pick') return
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const removeProduct = (id: string) => {
    if (phase !== 'pick') return
    setSelectedIds((prev) => prev.filter((x) => x !== id))
  }

  const close = () => {
    if (phase === 'updating') return
    onClose()
  }

  const confirmUpdate = async () => {
    if (!selectedIds.length || phase === 'updating' || !selectedStore) return
    setPhase('updating')
    setActionError(null)
    try {
      const png = await buildSizeChartPngPayload({
        chart,
        garmentTypeOptions,
        catalog,
        sizeLabels,
        title: exportTitle,
        layout: exportLayout,
      })
      const updateResult = await updateSizeChartOnShopifyProducts({
        sizeChartId: chart.id,
        category,
        productIds: selectedIds,
        sizeChartImageBase64: png.base64,
        sizeChartImageFilename: png.filename,
        storeId: selectedStore.id,
      })
      setResult(updateResult)
      setPhase('success')
      onSuccess()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update size chart on Shopify.')
      setPhase('error')
    }
  }

  const busy = phase === 'updating'

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true">
      <div className={`${formModalPanelClass} max-w-xl`}>
        <FormModalHeader
          title="Update at Shopify"
          titleId="update-size-chart-shopify-title"
          subtitle={
            selectedStore
              ? `${chart.article_code} · ${selectedStore.shop_name || selectedStore.domain}`
              : chart.article_code
          }
          onClose={close}
          closeDisabled={busy}
        />
        <FormModalBody>
          {phase === 'success' && result ? (
            <div className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
              <p>
                Size chart image saved to metafield{' '}
                <span className="font-mono text-xs">custom.products_size_chart</span> on{' '}
                <strong className="text-gray-900 dark:text-white">{result.updatedCount}</strong> Shopify
                product{result.updatedCount === 1 ? '' : 's'}.
              </p>
              {result.failedCount > 0 ? (
                <p className="text-amber-700 dark:text-amber-300">
                  {result.failedCount} product{result.failedCount === 1 ? '' : 's'} could not be updated.
                </p>
              ) : null}
              {result.storeName || selectedStore ? (
                <p>
                  Store:{' '}
                  <strong className="text-gray-900 dark:text-white">
                    {result.storeName || selectedStore?.shop_name || selectedStore?.domain}
                  </strong>
                </p>
              ) : null}
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Chart status is now <strong>Updated</strong>.
              </p>
            </div>
          ) : null}

          {phase === 'error' ? (
            <p className="text-sm text-red-600 dark:text-red-400">{actionError}</p>
          ) : null}

          {phase === 'updating' ? (
            <div className="flex items-center gap-3 text-sm text-gray-700 dark:text-gray-300">
              <Loader2 className="h-5 w-5 animate-spin text-primary-600" aria-hidden />
              Generating size chart image and updating selected Shopify products…
            </div>
          ) : null}

          {phase === 'store' ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Select the connected store whose products should receive this size chart.
              </p>
              <ShopifyStorePickList
                stores={stores}
                loading={storesLoading}
                error={storesError}
                onPick={(store) => {
                  setSelectedStore(store)
                  setSelectedIds([])
                  setQuery('')
                  setProducts([])
                  setLoadedOnce(false)
                  setLoadError(null)
                  setPhase('pick')
                  void loadProducts('', true, store.id)
                }}
              />
            </div>
          ) : null}

          {phase === 'pick' || phase === 'error' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Shopify products</p>
                  <FieldInfoIcon
                    ariaLabel="Update on Shopify help"
                    title={`Select one or more Shopify products on the chosen store. The chart PNG for article ${chart.article_code} will be uploaded and set on each product.`}
                  >
                    Select one or more Shopify products on the chosen store. The chart PNG for article{' '}
                    <strong className="text-gray-900 dark:text-white">{chart.article_code}</strong> will be uploaded and
                    set on each product.
                  </FieldInfoIcon>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setPhase('store')
                    setSelectedIds([])
                    setProducts([])
                    setLoadedOnce(false)
                    setQuery('')
                  }}
                  className="text-xs font-medium text-primary-700 hover:underline disabled:opacity-50 dark:text-primary-300"
                >
                  Change store
                </button>
              </div>

              {selectedIds.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50/80 p-2 dark:border-gray-600 dark:bg-gray-700/40">
                  {selectedIds.map((id) => (
                    <span
                      key={id}
                      className="inline-flex max-w-full items-center gap-1 rounded-md bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-800 dark:bg-primary-900/40 dark:text-primary-200"
                    >
                      <span className="truncate">{titleById.get(id) || id}</span>
                      <button
                        type="button"
                        onClick={() => removeProduct(id)}
                        className="shrink-0 rounded p-0.5 hover:bg-primary-200/80 dark:hover:bg-primary-800/60"
                        aria-label={`Remove ${titleById.get(id) || id}`}
                      >
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                    aria-hidden
                  />
                  <input
                    id="update-size-chart-shopify-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void loadProducts(query, true)
                      }
                    }}
                    placeholder="Search Shopify products…"
                    disabled={busy}
                    className="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadProducts(query, true)}
                  disabled={busy || loading}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-primary-700 hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-primary-300 dark:hover:bg-primary-900/30"
                  title="Search Shopify"
                >
                  {loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  )}
                  Search
                </button>
              </div>

              {loadError ? (
                <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
              ) : null}

              <div className="max-h-64 overflow-y-auto rounded-md border border-gray-200 dark:border-gray-600">
                {loading && !products.length ? (
                  <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-gray-500 dark:text-gray-400">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Loading products…
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                    No Shopify products found.
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-100 dark:divide-gray-700">
                    {filtered.map((row) => {
                      const selected = selectedSet.has(row.id)
                      return (
                        <li key={row.id}>
                          <button
                            type="button"
                            onClick={() => toggleProduct(row.id)}
                            disabled={busy}
                            className={`flex w-full items-start gap-3 px-3 py-2.5 text-left text-sm hover:bg-gray-50 disabled:opacity-50 dark:hover:bg-gray-700/50 ${
                              selected ? 'bg-primary-50/70 dark:bg-primary-900/20' : ''
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                selected
                                  ? 'border-primary-600 bg-primary-600 text-white'
                                  : 'border-gray-300 dark:border-gray-500'
                              }`}
                              aria-hidden
                            >
                              {selected ? <Check className="h-3 w-3" /> : null}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-gray-900 dark:text-white">
                                {row.title}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-500 dark:text-gray-400">
                                <span className="inline-flex items-center gap-1">
                                  <Store className="h-3 w-3" aria-hidden />
                                  {row.handle || '—'}
                                </span>
                                <span className="uppercase tracking-wide">{row.status}</span>
                              </span>
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </FormModalBody>
        <FormModalFooter>
          {phase === 'success' ? (
            <button type="button" onClick={close} className={formModalPrimaryButtonClass}>
              Done
            </button>
          ) : phase === 'error' ? (
            <>
              <button type="button" onClick={close} className={formModalSecondaryButtonClass}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhase('pick')
                  setActionError(null)
                }}
                className={formModalPrimaryButtonClass}
              >
                Try again
              </button>
            </>
          ) : phase === 'store' ? (
            <button type="button" onClick={close} className={formModalSecondaryButtonClass}>
              Cancel
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={close}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || selectedIds.length === 0 || !selectedStore}
                onClick={() => void confirmUpdate()}
                className={formModalPrimaryButtonClass}
              >
                {busy
                  ? 'Updating…'
                  : `Update ${selectedIds.length || ''} product${selectedIds.length === 1 ? '' : 's'}`.trim()}
              </button>
            </>
          )}
        </FormModalFooter>
      </div>
    </div>
  )
}
