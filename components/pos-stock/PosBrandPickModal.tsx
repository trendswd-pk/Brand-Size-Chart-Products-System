'use client'

import { useEffect, useState } from 'react'
import { Loader2, Tag } from 'lucide-react'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

export type PosBrandPickOption = {
  brand: string
  storeName: string
}

type PosBrandPickModalProps = {
  open: boolean
  title: string
  description: string
  disabled?: boolean
  onClose: () => void
  onPick: (brand: string) => void
}

export default function PosBrandPickModal({
  open,
  title,
  description,
  disabled,
  onClose,
  onPick,
}: PosBrandPickModalProps) {
  const [options, setOptions] = useState<PosBrandPickOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError('')
    void fetch('/api/shopify/stores?posBrands=1', { cache: 'no-store', credentials: 'include' })
      .then(async (res) => {
        const payload = (await res.json().catch(() => ({}))) as {
          brands?: string[]
          stores?: ShopifyStoreRow[]
          error?: string
        }
        if (!res.ok) throw new Error(payload.error || 'Could not load POS brands.')
        const stores = Array.isArray(payload.stores) ? payload.stores : []
        const brands = Array.isArray(payload.brands) ? payload.brands : []
        const fromMatched = stores.flatMap((store) =>
          (store.matchedBrands ?? []).map((brand) => ({
            brand,
            storeName: store.shop_name || store.domain,
          }))
        )
        const next =
          fromMatched.length > 0
            ? fromMatched.sort((a, b) => a.brand.localeCompare(b.brand))
            : brands
                .map((brand) => {
                  const store = resolveStoreForPosBrand(brand, stores)
                  if (!store) return null
                  return { brand, storeName: store.shop_name || store.domain }
                })
                .filter((entry): entry is PosBrandPickOption => entry !== null)
        if (!cancelled) setOptions(next)
      })
      .catch((err) => {
        if (!cancelled) {
          setOptions([])
          setError(err instanceof Error ? err.message : 'Could not load POS brands.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className={`${formModalOverlayClass} z-[80]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-brand-pick-modal-title"
      onClick={() => {
        if (!disabled) onClose()
      }}
    >
      <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
        <FormModalHeader
          title={title}
          titleId="pos-brand-pick-modal-title"
          onClose={onClose}
          closeDisabled={disabled}
        />
        <FormModalBody>
          <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">{description}</p>
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-gray-500 dark:text-gray-400">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Checking brands…
            </div>
          ) : error ? (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          ) : options.length === 0 ? (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              No POS Brand uniquely matches a connected Shopify store.
            </p>
          ) : (
            <ul className="space-y-2">
              {options.map((option) => (
                <li key={option.brand}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onPick(option.brand)}
                    className="flex w-full items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-left hover:border-primary-400 hover:bg-primary-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:hover:border-primary-500 dark:hover:bg-gray-700"
                  >
                    <Tag className="h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                        {option.brand}
                      </span>
                      <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{option.storeName}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </FormModalBody>
        <FormModalFooter className="justify-end">
          <button type="button" disabled={disabled} onClick={onClose} className={formModalSecondaryButtonClass}>
            Cancel
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
