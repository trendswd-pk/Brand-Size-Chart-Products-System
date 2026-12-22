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
import type { PosStockInput, PosStockItem } from '@/lib/posStock'

const fieldClass =
  'box-border h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm leading-5 text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const labelClass = 'mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300'

type PosStockEntryFormProps = {
  open: boolean
  editing: PosStockItem | null
  submitting: boolean
  onClose: () => void
  onSubmit: (values: PosStockInput) => Promise<void>
}

function toInput(item: PosStockItem | null): PosStockInput {
  if (!item) {
    return {
      name: '',
      sku: '',
      barcode: '',
      brand: '',
      category: '',
      product_type: '',
      size: '',
      color: '',
      stuff: '',
      quantity: '0',
      base_price: '',
      discount_percent: '',
      sale_price: '',
    }
  }
  return {
    name: item.name,
    sku: item.sku,
    barcode: item.barcode,
    brand: item.brand,
    category: item.category,
    product_type: item.product_type,
    size: item.size,
    color: item.color,
    stuff: item.stuff,
    quantity: String(item.quantity),
    base_price: item.base_price === null ? '' : String(item.base_price),
    discount_percent: item.discount_percent === null ? '' : String(item.discount_percent),
    sale_price: item.sale_price === null ? '' : String(item.sale_price),
  }
}

export default function PosStockEntryForm({
  open,
  editing,
  submitting,
  onClose,
  onSubmit,
}: PosStockEntryFormProps) {
  if (!open) return null

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    await onSubmit({
      name: String(form.get('name') ?? ''),
      sku: String(form.get('sku') ?? ''),
      barcode: String(form.get('barcode') ?? ''),
      brand: String(form.get('brand') ?? ''),
      category: String(form.get('category') ?? ''),
      product_type: String(form.get('product_type') ?? ''),
      size: String(form.get('size') ?? ''),
      color: String(form.get('color') ?? ''),
      stuff: String(form.get('stuff') ?? ''),
      quantity: String(form.get('quantity') ?? ''),
      base_price: String(form.get('base_price') ?? ''),
      discount_percent: String(form.get('discount_percent') ?? ''),
      sale_price: String(form.get('sale_price') ?? ''),
    })
  }

  const defaults = toInput(editing)

  return (
    <div className={formModalOverlayClass} onClick={() => !submitting && onClose()} role="dialog" aria-modal="true">
      <div className={`${formModalPanelClass} max-w-3xl`} onClick={(e) => e.stopPropagation()}>
        <form onSubmit={(e) => void handleSubmit(e)}>
          <FormModalHeader
            title={editing ? 'Edit stock item' : 'Add stock item'}
            subtitle={editing?.name}
            onClose={onClose}
            closeDisabled={submitting}
          />
          <FormModalBody>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="pos-stock-name" className={labelClass}>
                  Name *
                </label>
                <input
                  id="pos-stock-name"
                  name="name"
                  required
                  defaultValue={defaults.name}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="pos-stock-sku" className={labelClass}>
                  SKU
                </label>
                <input id="pos-stock-sku" name="sku" defaultValue={defaults.sku} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-barcode" className={labelClass}>
                  Barcode
                </label>
                <input id="pos-stock-barcode" name="barcode" defaultValue={defaults.barcode} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-brand" className={labelClass}>
                  Brand
                </label>
                <input id="pos-stock-brand" name="brand" defaultValue={defaults.brand} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-category" className={labelClass}>
                  Category
                </label>
                <input id="pos-stock-category" name="category" defaultValue={defaults.category} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-type" className={labelClass}>
                  Type
                </label>
                <input id="pos-stock-type" name="product_type" defaultValue={defaults.product_type} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-size" className={labelClass}>
                  Size
                </label>
                <input id="pos-stock-size" name="size" defaultValue={defaults.size} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-color" className={labelClass}>
                  Color
                </label>
                <input id="pos-stock-color" name="color" defaultValue={defaults.color} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-stuff" className={labelClass}>
                  Stuff
                </label>
                <input id="pos-stock-stuff" name="stuff" defaultValue={defaults.stuff} className={fieldClass} />
              </div>
              <div>
                <label htmlFor="pos-stock-quantity" className={labelClass}>
                  Quantity
                </label>
                <input
                  id="pos-stock-quantity"
                  name="quantity"
                  type="number"
                  min={0}
                  step={1}
                  defaultValue={defaults.quantity ?? '0'}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="pos-stock-base-price" className={labelClass}>
                  Base Price
                </label>
                <input
                  id="pos-stock-base-price"
                  name="base_price"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={defaults.base_price ?? ''}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="pos-stock-discount" className={labelClass}>
                  Discount %
                </label>
                <input
                  id="pos-stock-discount"
                  name="discount_percent"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={defaults.discount_percent ?? ''}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="pos-stock-sale-price" className={labelClass}>
                  Sale Price
                </label>
                <input
                  id="pos-stock-sale-price"
                  name="sale_price"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={defaults.sale_price ?? ''}
                  className={fieldClass}
                />
              </div>
            </div>
          </FormModalBody>
          <FormModalFooter>
            <button type="button" onClick={onClose} disabled={submitting} className={formModalSecondaryButtonClass}>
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
