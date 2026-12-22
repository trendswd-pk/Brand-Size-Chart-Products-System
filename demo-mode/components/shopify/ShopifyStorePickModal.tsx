'use client'

import { useEffect, useState } from 'react'
import {
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import ShopifyStorePickList from '@/components/shopify/ShopifyStorePickList'
import { fetchConnectedShopifyStores } from '@/lib/connectedShopifyStoresClient'
import type { ShopifyStoreRow } from '@/lib/shopifyStores'

type ShopifyStorePickModalProps = {
  open: boolean
  title: string
  subtitle?: string
  description: string
  disabled?: boolean
  onClose: () => void
  onPick: (store: ShopifyStoreRow) => void
}

export default function ShopifyStorePickModal({
  open,
  title,
  subtitle,
  description,
  disabled,
  onClose,
  onPick,
}: ShopifyStorePickModalProps) {
  const [stores, setStores] = useState<ShopifyStoreRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError('')
    void fetchConnectedShopifyStores()
      .then((rows) => {
        if (!cancelled) setStores(rows)
      })
      .catch((err) => {
        if (!cancelled) {
          setStores([])
          setError(err instanceof Error ? err.message : 'Could not load connected stores.')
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
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shopify-store-pick-modal-title"
      onClick={() => {
        if (!disabled) onClose()
      }}
    >
      <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
        <FormModalHeader
          title={title}
          titleId="shopify-store-pick-modal-title"
          subtitle={subtitle}
          onClose={onClose}
          closeDisabled={disabled}
        />
        <FormModalBody>
          <p className="mb-3 text-sm text-gray-600 dark:text-gray-300">{description}</p>
          <ShopifyStorePickList stores={stores} loading={loading} error={error} disabled={disabled} onPick={onPick} />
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
