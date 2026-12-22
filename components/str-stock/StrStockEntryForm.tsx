'use client'

import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import type { StrStockInput, StrStockItem } from '@/lib/strStock'

const fieldClass =
  'box-border h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm leading-5 text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const labelClass = 'mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300'

type StrStockEntryFormProps = {
  open: boolean
  editing: StrStockItem | null
  submitting: boolean
  onClose: () => void
  onSubmit: (values: StrStockInput) => Promise<void>
}

function toInput(item: StrStockItem | null): StrStockInput {
  if (!item) {
    return { sku: '', barcode: '', received_quantity: '0' }
  }
  return {
    sku: item.sku,
    barcode: item.barcode,
    received_quantity: String(item.received_quantity),
  }
}

export default function StrStockEntryForm({
  open,
  editing,
  submitting,
  onClose,
  onSubmit,
}: StrStockEntryFormProps) {
  if (!open) return null

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    await onSubmit({
      sku: String(form.get('sku') ?? ''),
      barcode: String(form.get('barcode') ?? ''),
      received_quantity: String(form.get('received_quantity') ?? ''),
    })
  }

  const defaults = toInput(editing)

  return (
    <div className={formModalOverlayClass} onClick={() => !submitting && onClose()} role="dialog" aria-modal="true">
      <div className={`${formModalPanelClass} max-w-lg`} onClick={(e) => e.stopPropagation()}>
        <form onSubmit={(e) => void handleSubmit(e)}>
          <FormModalHeader
            title={editing ? 'Edit STR stock item' : 'Add STR stock item'}
            subtitle={editing?.sku}
            onClose={onClose}
            closeDisabled={submitting}
          />
          <FormModalBody>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="str-stock-sku" className={labelClass}>
                  SKU <span className="text-red-500">*</span>
                </label>
                <input
                  id="str-stock-sku"
                  name="sku"
                  required
                  defaultValue={defaults.sku}
                  className={fieldClass}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="str-stock-barcode" className={labelClass}>
                  Barcode
                </label>
                <input
                  id="str-stock-barcode"
                  name="barcode"
                  defaultValue={defaults.barcode}
                  className={fieldClass}
                  autoComplete="off"
                />
              </div>
              <div>
                <label htmlFor="str-stock-received-qty" className={labelClass}>
                  Received Quantity
                </label>
                <input
                  id="str-stock-received-qty"
                  name="received_quantity"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={defaults.received_quantity ?? '0'}
                  className={fieldClass}
                />
              </div>
            </div>
          </FormModalBody>
          <FormModalFooter>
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
          </FormModalFooter>
        </form>
      </div>
    </div>
  )
}
