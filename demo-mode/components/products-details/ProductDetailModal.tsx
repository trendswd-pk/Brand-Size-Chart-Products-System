'use client'

import { useEffect, useState } from 'react'
import {
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalOverlayClass,
  formModalPanelClass,
  formModalPrimaryButtonClass,
} from '@/components/FormModal'
import { formatDisplayDate } from '@/lib/dateFormat'
import { formatProductPrice, normalizeProductStatus, productStatusBadgeClass, type ProductDetail } from '@/lib/productDetails'
import { countProductVariants, formatVariantLabel } from '@/lib/productVariants'
import { fetchSizeChartById } from '@/lib/sizeCharts'

type ProductDetailModalProps = {
  open: boolean
  product: ProductDetail | null
  onClose: () => void
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="mt-1 text-sm text-gray-900 dark:text-gray-100 break-words">{value || '—'}</dd>
    </div>
  )
}

export default function ProductDetailModal({ open, product, onClose }: ProductDetailModalProps) {
  const [linkedChartLabel, setLinkedChartLabel] = useState('')

  useEffect(() => {
    if (!open || !product?.size_chart_id) {
      setLinkedChartLabel('')
      return
    }

    let cancelled = false
    void (async () => {
      try {
        const chart = await fetchSizeChartById(product.size_chart_id as string)
        if (cancelled) return
        if (!chart) {
          setLinkedChartLabel('Linked chart unavailable')
          return
        }
        const categoryLabel = chart.category === 'kids' ? 'Kids' : 'Women'
        setLinkedChartLabel(`${chart.article_code} (${categoryLabel})`)
      } catch {
        if (!cancelled) setLinkedChartLabel('Linked chart unavailable')
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, product?.size_chart_id])

  if (!open || !product) return null

  const variantCount = countProductVariants(product.variants_data)
  const sizeChartValue = !product.size_chart_id ? '' : linkedChartLabel || 'Loading…'

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`${formModalPanelClass} max-w-2xl`} onClick={(e) => e.stopPropagation()}>
        <FormModalHeader title="Product Details" subtitle={product.title} onClose={onClose} />
        <FormModalBody className="space-y-6">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailField label="Title" value={product.title} />
            <DetailField label="Item Code" value={product.item_code} />
            <div className="min-w-0">
              <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">Status</dt>
              <dd className="mt-1 text-sm text-gray-900 dark:text-gray-100 break-words">
                <span className={productStatusBadgeClass(normalizeProductStatus(product.status))}>
                  {normalizeProductStatus(product.status)}
                </span>
              </dd>
            </div>
            <DetailField label="Stuff" value={product.stuff} />
            <DetailField label="Type" value={product.product_type} />
            <DetailField label="Category" value={product.category} />
            <DetailField label="Discount %" value={formatProductPrice(product.discount_percent)} />
            <DetailField label="Sale Price" value={formatProductPrice(product.sale_price)} />
            <DetailField label="Retail Price" value={formatProductPrice(product.retail_price)} />
            <DetailField
              label="Variant Grams"
              value={
                product.variant_grams === null || !Number.isFinite(product.variant_grams)
                  ? ''
                  : `${product.variant_grams} g`
              }
            />
            <DetailField label="Size Chart" value={sizeChartValue} />
            <DetailField label="Shopify Collections" value={product.collection_handles} />
            <DetailField label="Variants" value={variantCount > 0 ? String(variantCount) : '—'} />
            <DetailField label="Created" value={formatDisplayDate(product.created_at)} />
            <DetailField label="Updated" value={formatDisplayDate(product.updated_at)} />
          </dl>
          {product.body_html ? (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Shopify description
              </p>
              <div
                className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-800 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100 [&_p]:mb-2 [&_p:last-child]:mb-0"
                dangerouslySetInnerHTML={{ __html: product.body_html }}
              />
            </div>
          ) : null}
          {variantCount > 0 ? (
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                Variants
              </p>
              <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-600">
                <table className="min-w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:bg-gray-700 dark:text-gray-200">
                      <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Variant</th>
                      <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">SKU</th>
                      <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Sale</th>
                      <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Retail</th>
                      <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-gray-600">
                    {product.variants_data.rows.map((row) => (
                      <tr key={`${row.color}-${row.size}`} className="bg-white dark:bg-gray-800">
                        <td className="whitespace-nowrap px-3 py-2 text-gray-900 dark:text-gray-100">
                          {formatVariantLabel(row)}
                        </td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-300">{row.sku || '—'}</td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                          {row.sale_price ? row.sale_price : formatProductPrice(product.sale_price)}
                        </td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-300">
                          {row.retail_price ? row.retail_price : formatProductPrice(product.retail_price)}
                        </td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-300">{row.quantity || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </FormModalBody>
        <FormModalFooter>
          <button type="button" onClick={onClose} className={formModalPrimaryButtonClass}>
            Close
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}
