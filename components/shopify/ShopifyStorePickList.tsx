'use client'

import { Loader2, Store } from 'lucide-react'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

type ShopifyStorePickListProps = {
  stores: ShopifyStoreRow[]
  loading: boolean
  error: string
  disabled?: boolean
  onPick: (store: ShopifyStoreRow) => void
}

export default function ShopifyStorePickList({
  stores,
  loading,
  error,
  disabled,
  onPick,
}: ShopifyStorePickListProps) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-gray-500 dark:text-gray-400">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Loading connected stores…
      </div>
    )
  }

  if (error) {
    return (
      <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
        {error}
      </p>
    )
  }

  if (stores.length === 0) {
    return (
      <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        No Shopify stores are connected. Open Settings → Shopify Stores and connect a store first.
      </p>
    )
  }

  return (
    <ul className="space-y-2">
      {stores.map((store) => (
        <li key={store.id}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onPick(store)}
            className="flex w-full items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left hover:border-primary-400 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:hover:border-primary-500 dark:hover:bg-gray-700"
          >
            <Store className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden />
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                {store.shop_name || store.domain}
              </span>
              <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{store.domain}</span>
            </span>
            {store.is_default ? (
              <span className="ml-auto shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-medium text-primary-700 dark:bg-primary-950/40 dark:text-primary-300">
                Default
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  )
}
