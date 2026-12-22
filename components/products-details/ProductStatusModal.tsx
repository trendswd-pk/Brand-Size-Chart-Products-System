'use client'

import { useEffect, useState } from 'react'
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
  PRODUCT_STATUS,
  normalizeProductStatus,
  productStatusBadgeClass,
  type ProductDetail,
  type ProductStatus,
} from '@/lib/productDetails'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

type ProductStatusModalProps = {
  open: boolean
  /** One or more products to update. */
  products: ProductDetail[]
  submitting?: boolean
  onClose: () => void
  onSave: (status: ProductStatus) => Promise<void>
}

export default function ProductStatusModal({
  open,
  products,
  submitting = false,
  onClose,
  onSave,
}: ProductStatusModalProps) {
  const [status, setStatus] = useState<ProductStatus>(PRODUCT_STATUS.pending)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || products.length === 0) return
    setStatus(normalizeProductStatus(products[0].status))
    setError(null)
  }, [open, products])

  if (!open || products.length === 0) return null

  const handleSave = async () => {
    setError(null)
    try {
      await onSave(status)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.')
    }
  }

  const isBulk = products.length > 1
  const first = products[0]
  const subtitle = isBulk
    ? `${products.length} products selected`
    : first.item_code.trim() || first.title

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
        <FormModalHeader
          title={isBulk ? 'Change Status (bulk)' : 'Change Status'}
          subtitle={subtitle}
          onClose={onClose}
          closeDisabled={submitting}
        />
        <FormModalBody className="space-y-4">
          {error ? (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          ) : null}
          {isBulk ? (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              The selected status will be applied to all {products.length} products.
            </p>
          ) : null}
          <div>
            <label
              htmlFor="product-status-only"
              className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Status
            </label>
            <select
              id="product-status-only"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
              className={inputClass}
              disabled={submitting}
            >
              <option value={PRODUCT_STATUS.pending}>{PRODUCT_STATUS.pending}</option>
              <option value={PRODUCT_STATUS.processing}>{PRODUCT_STATUS.processing}</option>
              <option value={PRODUCT_STATUS.updated}>{PRODUCT_STATUS.updated}</option>
            </select>
          </div>
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Preview
            </p>
            <span className={productStatusBadgeClass(status)}>{status}</span>
          </div>
        </FormModalBody>
        <FormModalFooter className="justify-end">
          <button type="button" onClick={onClose} disabled={submitting} className={formModalSecondaryButtonClass}>
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={submitting}
            className={formModalPrimaryButtonClass}
          >
            {submitting ? 'Saving…' : isBulk ? `Update ${products.length}` : 'Save'}
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
