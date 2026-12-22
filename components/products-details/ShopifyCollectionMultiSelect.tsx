'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, FolderInput, Loader2, RefreshCw, Search, X } from 'lucide-react'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import { fetchSizeChartBrandCatalog, resolveStoreForSizeChartBrand } from '@/lib/sizeChartBrandOptions'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'
import {
  fetchShopifyCollectionsForProductForm,
  type ShopifyCollectionOption,
} from '@/lib/shopifyCollectionsClient'
import {
  searchShopifyProductsWithCollections,
  type ShopifyProductWithCollections,
} from '@/lib/shopifyProductsClient'
import {
  ensureCollectionHandles,
  formatCollectionHandles,
  parseCollectionHandles,
} from '@/lib/productDetails'

export type ProductCollectionSource = {
  id: string
  title: string
  item_code: string
  collection_handles: string
  /** ISO timestamp — newest products appear first in Load collection. */
  updated_at?: string
}

type ShopifyCollectionMultiSelectProps = {
  value: string
  onChange: (next: string) => void
  disabled?: boolean
  open?: boolean
  /** When true, at least one collection must be selected to save. */
  required?: boolean
  /** Products from this page that already have collections — used by Load collection. */
  productCollectionSources?: ProductCollectionSource[]
  /** Exclude the product currently being edited from the load list. */
  excludeProductId?: string | null
  /**
   * Handles that must stay in the selection after Load collection (e.g. new-arrival on create).
   * Merged in front of loaded handles; does not block manual remove.
   */
  ensureHandles?: string[]
  /** Brand selected on the product form. Collections load from the matching connected store. */
  brand?: string
}

export default function ShopifyCollectionMultiSelect({
  value,
  onChange,
  disabled = false,
  open = true,
  required = false,
  productCollectionSources = [],
  excludeProductId = null,
  ensureHandles = [],
  brand = '',
}: ShopifyCollectionMultiSelectProps) {
  const [collections, setCollections] = useState<ShopifyCollectionOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [loadedOnce, setLoadedOnce] = useState(false)
  const [loadMenuOpen, setLoadMenuOpen] = useState(false)
  const [loadQuery, setLoadQuery] = useState('')
  const [loadSourceTab, setLoadSourceTab] = useState<'page' | 'shopify'>('page')
  const [shopifyResults, setShopifyResults] = useState<ShopifyProductWithCollections[]>([])
  const [shopifyLoading, setShopifyLoading] = useState(false)
  const [shopifyError, setShopifyError] = useState<string | null>(null)
  const [stores, setStores] = useState<ShopifyStoreRow[]>([])
  const [storesLoading, setStoresLoading] = useState(false)
  const [storesError, setStoresError] = useState('')
  const loadMenuRef = useRef<HTMLDivElement>(null)
  const selectedBrand = String(brand ?? '').trim()
  const selectedStore = useMemo(
    () => (selectedBrand ? resolveStoreForSizeChartBrand(selectedBrand, stores) : null),
    [selectedBrand, stores]
  )

  const selectedStoreName = selectedStore ? selectedStore.shop_name || selectedStore.domain : ''
  const collectionsHelpText =
    'Select a Brand first, then pick collections from the matching store. Load collection uses that same Brand store for This page and Shopify. On Create on Shopify, the product is added to these collections on the matching store.'

  const selectedHandles = useMemo(() => parseCollectionHandles(value), [value])
  const selectedSet = useMemo(() => new Set(selectedHandles), [selectedHandles])

  const loadCollections = async (storeId: string, force = false) => {
    if (loading) return
    if (loadedOnce && !force) return
    setLoading(true)
    setError(null)
    try {
      const rows = await fetchShopifyCollectionsForProductForm(storeId)
      setCollections(rows)
      setLoadedOnce(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load collections.')
      if (!loadedOnce) setCollections([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setStoresLoading(true)
    setStoresError('')
    void fetchSizeChartBrandCatalog()
      .then((catalog) => {
        if (!cancelled) setStores(catalog.stores)
      })
      .catch((err) => {
        if (!cancelled) {
          setStores([])
          setStoresError(err instanceof Error ? err.message : 'Could not load connected stores.')
        }
      })
      .finally(() => {
        if (!cancelled) setStoresLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    if (!selectedStore) {
      setCollections([])
      setLoadedOnce(false)
      setError(null)
      setShopifyResults([])
      return
    }
    void loadCollections(selectedStore.id, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when the Brand-matched store changes
  }, [open, selectedStore?.id])

  useEffect(() => {
    if (!open) {
      setLoadMenuOpen(false)
      setLoadQuery('')
      setLoadSourceTab('page')
      setShopifyResults([])
      setShopifyError(null)
      setShopifyLoading(false)
      setCollections([])
      setLoadedOnce(false)
      setError(null)
    }
  }, [open])

  useEffect(() => {
    setLoadMenuOpen(false)
    setLoadQuery('')
    setShopifyResults([])
    setShopifyError(null)
  }, [selectedStore?.id])

  useEffect(() => {
    if (!loadMenuOpen) return
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (loadMenuRef.current && target && !loadMenuRef.current.contains(target)) {
        setLoadMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [loadMenuOpen])

  useEffect(() => {
    if (!loadMenuOpen || loadSourceTab !== 'shopify') {
      setShopifyResults([])
      setShopifyError(null)
      setShopifyLoading(false)
      return
    }
    if (!selectedStore) {
      setShopifyResults([])
      setShopifyError('Select a Brand first.')
      setShopifyLoading(false)
      return
    }
    const q = loadQuery.trim()
    if (q.length < 2) {
      setShopifyResults([])
      setShopifyError(null)
      setShopifyLoading(false)
      return
    }

    let cancelled = false
    setShopifyLoading(true)
    setShopifyError(null)
    const timer = window.setTimeout(() => {
      void searchShopifyProductsWithCollections(q, selectedStore.id)
        .then((rows) => {
          if (cancelled) return
          setShopifyResults(rows)
        })
        .catch((err) => {
          if (cancelled) return
          setShopifyResults([])
          setShopifyError(err instanceof Error ? err.message : 'Shopify search failed.')
        })
        .finally(() => {
          if (!cancelled) setShopifyLoading(false)
        })
    }, 300)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [loadMenuOpen, loadSourceTab, loadQuery, selectedStore])

  const storeHandleSet = useMemo(() => new Set(collections.map((row) => row.handle)), [collections])

  const loadSources = useMemo(() => {
    const exclude = String(excludeProductId ?? '').trim()
    if (!selectedStore || !loadedOnce) return []
    return productCollectionSources
      .filter((row) => {
        if (exclude && row.id === exclude) return false
        const handles = parseCollectionHandles(row.collection_handles)
        if (handles.length === 0) return false
        return handles.every((handle) => storeHandleSet.has(handle))
      })
      .slice()
      .sort((a, b) => {
        const aTime = Date.parse(String(a.updated_at ?? '')) || 0
        const bTime = Date.parse(String(b.updated_at ?? '')) || 0
        if (aTime !== bTime) return bTime - aTime
        // Stable fallback: keep page list order (already newest-first from fetch).
        return 0
      })
  }, [productCollectionSources, excludeProductId, selectedStore, loadedOnce, storeHandleSet])

  const filteredLoadSources = useMemo(() => {
    const q = loadQuery.trim().toLowerCase()
    if (!q) return loadSources
    return loadSources.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.item_code.toLowerCase().includes(q) ||
        row.collection_handles.toLowerCase().includes(q)
    )
  }, [loadSources, loadQuery])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return collections
    return collections.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.handle.toLowerCase().includes(q)
    )
  }, [collections, query])

  const titleByHandle = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of collections) map.set(row.handle, row.title)
    return map
  }, [collections])

  const toggleHandle = (handle: string) => {
    if (disabled) return
    const next = new Set(selectedHandles)
    if (next.has(handle)) next.delete(handle)
    else next.add(handle)
    onChange(formatCollectionHandles([...next]))
  }

  const removeHandle = (handle: string) => {
    if (disabled) return
    onChange(formatCollectionHandles(selectedHandles.filter((h) => h !== handle)))
  }

  const clearAll = () => {
    if (disabled) return
    onChange('')
  }

  const closeLoadMenu = () => {
    setLoadMenuOpen(false)
    setLoadQuery('')
    setLoadSourceTab('page')
    setShopifyResults([])
    setShopifyError(null)
  }

  const applyLoadedHandles = (raw: unknown) => {
    if (disabled) return
    const handles =
      ensureHandles.length > 0
        ? ensureCollectionHandles(raw, ensureHandles)
        : formatCollectionHandles(raw)
    if (!handles) return
    onChange(handles)
    closeLoadMenu()
  }

  const applyFromProduct = (row: ProductCollectionSource) => {
    applyLoadedHandles(row.collection_handles)
  }

  const applyFromShopifyProduct = (row: ShopifyProductWithCollections) => {
    applyLoadedHandles(row.collection_handles.join(', '))
  }

  const shopifySearchReady = loadQuery.trim().length >= 2

  return (
    <div className="min-w-0 space-y-2 pb-6 sm:pb-8">
      {required ? (
        <input
          type="text"
          value={selectedHandles.length > 0 ? selectedHandles.join(',') : ''}
          required
          tabIndex={-1}
          aria-hidden
          readOnly
          className="pointer-events-none absolute h-px w-px opacity-0"
          onChange={() => undefined}
        />
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <label
            htmlFor="product-collection-search"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300"
          >
            Shopify Collections{required ? <span className="text-red-500"> *</span> : null}
          </label>
          <FieldInfoIcon ariaLabel="Shopify Collections help" title={collectionsHelpText}>
            Select a Brand first, then pick collections from the matching store.{' '}
            <strong>Load collection</strong> uses that same Brand store for the <strong>This page</strong> /{' '}
            <strong>Shopify</strong> tabs. On Create on Shopify, the product is added to these collections on the
            matching store.
          </FieldInfoIcon>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <div className="relative" ref={loadMenuRef}>
            <button
              type="button"
              onClick={() => setLoadMenuOpen((prev) => !prev)}
              disabled={disabled || !selectedStore}
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-primary-300 dark:hover:bg-primary-900/30"
              title={
                selectedStore
                  ? `Copy collections from ${selectedStoreName} products on this page or search that store`
                  : 'Select a Brand first'
              }
            >
              <FolderInput className="h-3.5 w-3.5" aria-hidden />
              Load collection
            </button>
            {loadMenuOpen ? (
              <div className="absolute right-0 z-20 mt-1 w-[min(22rem,calc(100vw-3rem))] overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg dark:border-gray-600 dark:bg-gray-800">
                <div className="border-b border-gray-200 px-2.5 py-2 dark:border-gray-600">
                  {selectedStore ? (
                    <p className="mb-1.5 truncate text-[11px] font-medium text-gray-600 dark:text-gray-300">
                      {selectedBrand}
                      {selectedStoreName ? ` · ${selectedStoreName}` : ''}
                    </p>
                  ) : null}
                  <div
                    className="mb-1.5 grid grid-cols-2 gap-1 rounded-md bg-gray-100 p-0.5 dark:bg-gray-700/80"
                    role="tablist"
                    aria-label="Collection source"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={loadSourceTab === 'page'}
                      onClick={() => {
                        setLoadSourceTab('page')
                        setLoadQuery('')
                      }}
                      className={`rounded px-2 py-1 text-[11px] font-semibold uppercase tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 ${
                        loadSourceTab === 'page'
                          ? 'bg-white text-primary-700 shadow-sm dark:bg-gray-800 dark:text-primary-300'
                          : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                      }`}
                    >
                      This page
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={loadSourceTab === 'shopify'}
                      onClick={() => {
                        setLoadSourceTab('shopify')
                        setLoadQuery('')
                      }}
                      className={`rounded px-2 py-1 text-[11px] font-semibold uppercase tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 ${
                        loadSourceTab === 'shopify'
                          ? 'bg-white text-primary-700 shadow-sm dark:bg-gray-800 dark:text-primary-300'
                          : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
                      }`}
                    >
                      Shopify
                    </button>
                  </div>
                  <div className="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 px-2 py-1.5 dark:border-gray-600 dark:bg-gray-700/50">
                    <Search className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-hidden />
                    <input
                      type="search"
                      value={loadQuery}
                      onChange={(e) => setLoadQuery(e.target.value)}
                      placeholder={
                        loadSourceTab === 'shopify'
                          ? selectedStoreName
                            ? `Search ${selectedStoreName} products…`
                            : 'Search Shopify products…'
                          : 'Search title or item code…'
                      }
                      className="min-w-0 flex-1 bg-transparent text-xs text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-gray-100"
                      autoComplete="off"
                    />
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto overscroll-contain">
                  {loadSourceTab === 'page' ? (
                    <ul className="py-1" role="tabpanel">
                      {!selectedStore ? (
                        <li className="px-3 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                          Select a Brand first.
                        </li>
                      ) : loading && !loadedOnce ? (
                        <li className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-gray-500 dark:text-gray-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                          Loading {selectedStoreName || 'store'} collections…
                        </li>
                      ) : filteredLoadSources.length === 0 ? (
                        <li className="px-3 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                          {loadSources.length === 0
                            ? `No products on this page have ${selectedStoreName || 'this store'} collections yet.`
                            : 'No matching products on this page.'}
                        </li>
                      ) : (
                        filteredLoadSources.map((row) => {
                          const handles = parseCollectionHandles(row.collection_handles)
                          return (
                            <li key={row.id}>
                              <button
                                type="button"
                                onClick={() => applyFromProduct(row)}
                                className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 dark:hover:bg-primary-900/20"
                              >
                                <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                                  {row.title || row.item_code || 'Untitled product'}
                                </span>
                                <span className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                                  {row.item_code ? `${row.item_code} · ` : ''}
                                  {handles.length} collection{handles.length === 1 ? '' : 's'}
                                </span>
                                <span className="truncate font-mono text-[10px] text-gray-400 dark:text-gray-500">
                                  {handles.slice(0, 4).join(', ')}
                                  {handles.length > 4 ? '…' : ''}
                                </span>
                              </button>
                            </li>
                          )
                        })
                      )}
                    </ul>
                  ) : (
                    <ul className="py-1" role="tabpanel">
                      {!selectedStore ? (
                        <li className="px-3 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                          Select a Brand first.
                        </li>
                      ) : !shopifySearchReady ? (
                        <li className="px-3 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                          Type at least 2 characters to search {selectedStoreName || 'Shopify'} products.
                        </li>
                      ) : shopifyLoading ? (
                        <li className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-gray-500 dark:text-gray-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                          Searching Shopify…
                        </li>
                      ) : shopifyError ? (
                        <li className="px-3 py-3 text-center text-xs text-red-600 dark:text-red-400">
                          {shopifyError}
                        </li>
                      ) : shopifyResults.length === 0 ? (
                        <li className="px-3 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                          No Shopify products with collections match this search.
                        </li>
                      ) : (
                        shopifyResults.map((row) => {
                          const handles = row.collection_handles
                          return (
                            <li key={row.id}>
                              <button
                                type="button"
                                onClick={() => applyFromShopifyProduct(row)}
                                className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 dark:hover:bg-primary-900/20"
                              >
                                <span className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                                  {row.title || row.handle || 'Untitled product'}
                                </span>
                                <span className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                                  {row.handle ? `${row.handle} · ` : ''}
                                  {handles.length} collection{handles.length === 1 ? '' : 's'}
                                </span>
                                <span className="truncate font-mono text-[10px] text-gray-400 dark:text-gray-500">
                                  {handles.slice(0, 4).join(', ')}
                                  {handles.length > 4 ? '…' : ''}
                                </span>
                              </button>
                            </li>
                          )
                        })
                      )}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => selectedStore && void loadCollections(selectedStore.id, true)}
            disabled={disabled || loading || !selectedStore}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-primary-700 hover:bg-primary-50 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-primary-300 dark:hover:bg-primary-900/30"
            title="Refresh collections from Shopify"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            )}
            Refresh
          </button>
        </div>
      </div>

      {selectedHandles.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50/80 p-2 dark:border-gray-600 dark:bg-gray-700/40">
          {selectedHandles.map((handle) => (
            <span
              key={handle}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary-200 bg-primary-50 py-0.5 pl-2.5 pr-1 text-xs font-medium text-primary-800 dark:border-primary-800 dark:bg-primary-900/40 dark:text-primary-200"
            >
              <span className="truncate">{titleByHandle.get(handle) || handle}</span>
              <span className="font-mono text-[10px] text-primary-600/80 dark:text-primary-300/80">
                {handle}
              </span>
              <button
                type="button"
                onClick={() => removeHandle(handle)}
                disabled={disabled}
                className="rounded-full p-0.5 text-primary-700 hover:bg-primary-100 focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 dark:text-primary-200 dark:hover:bg-primary-800/60"
                aria-label={`Remove ${handle}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearAll}
            disabled={disabled}
            className="ml-auto text-xs font-medium text-gray-500 hover:text-gray-800 focus:outline-none focus:underline disabled:opacity-50 dark:text-gray-400 dark:hover:text-gray-200"
          >
            Clear all
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-md border border-gray-300 bg-white shadow-sm dark:border-gray-600 dark:bg-gray-700">
        <div className="flex items-center gap-2 border-b border-gray-200 px-3 py-2 dark:border-gray-600">
          <Search className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
          <input
            id="product-collection-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or handle…"
            className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-gray-100 dark:placeholder:text-gray-500"
            disabled={disabled || !selectedStore}
            autoComplete="off"
          />
          {selectedHandles.length > 0 ? (
            <span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-800 dark:bg-primary-900/50 dark:text-primary-200">
              {selectedHandles.length} selected
            </span>
          ) : null}
        </div>

        <div
          className="max-h-52 overflow-y-auto overscroll-contain"
          role="listbox"
          aria-multiselectable="true"
          aria-label="Shopify collections"
        >
          {!selectedBrand ? (
            <div className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              Select a Brand to load collections.
            </div>
          ) : storesLoading ? (
            <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-gray-500 dark:text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Matching Brand to a connected store…
            </div>
          ) : storesError ? (
            <div className="px-3 py-8 text-center text-sm text-red-600 dark:text-red-400">{storesError}</div>
          ) : !selectedStore ? (
            <div className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              Brand "{selectedBrand}" does not uniquely match a connected Shopify store.
            </div>
          ) : loading && collections.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-gray-500 dark:text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading collections from Shopify…
            </div>
          ) : error && collections.length === 0 ? (
            <div className="space-y-2 px-3 py-6 text-center">
              <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
              <button
                type="button"
                onClick={() => selectedStore && void loadCollections(selectedStore.id, true)}
                className="text-sm font-medium text-primary-700 hover:underline dark:text-primary-300"
              >
                Try again
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
              {collections.length === 0
                ? 'No collections found in Shopify.'
                : 'No collections match your search.'}
            </div>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-600/80">
              {filtered.map((row) => {
                const checked = selectedSet.has(row.handle)
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={checked}
                      disabled={disabled}
                      onClick={() => toggleHandle(row.handle)}
                      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-50 ${
                        checked
                          ? 'bg-primary-50/80 dark:bg-primary-900/25'
                          : 'hover:bg-gray-50 dark:hover:bg-gray-600/40'
                      }`}
                    >
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-primary-600 bg-primary-600 text-white'
                            : 'border-gray-300 bg-white dark:border-gray-500 dark:bg-gray-700'
                        }`}
                        aria-hidden
                      >
                        {checked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                          {row.title}
                        </span>
                        <span className="block truncate font-mono text-[11px] text-gray-500 dark:text-gray-400">
                          {row.handle}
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

      {error && collections.length > 0 ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">{error}</p>
      ) : null}

      {/* Keep unknown saved handles selectable until Shopify list loads or if missing from store */}
      {selectedHandles.some((h) => !titleByHandle.has(h)) && loadedOnce ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Some saved handles are not in the current Shopify list:{' '}
          <span className="font-mono">
            {selectedHandles.filter((h) => !titleByHandle.has(h)).join(', ')}
          </span>
          . They stay selected until you remove them.
        </p>
      ) : null}
    </div>
  )
}
