'use client'

import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import {
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalOverlayClass,
  formModalPanelClass,
  formModalPrimaryButtonClass,
} from '@/components/FormModal'
import SizeChartDetailModal from '@/components/size-chart/SizeChartDetailModal'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import { formatDisplayDate } from '@/lib/dateFormat'
import { formatProductPrice, normalizeProductStatus, productStatusBadgeClass, type ProductDetail } from '@/lib/productDetails'
import { countProductVariants, formatVariantLabel } from '@/lib/productVariants'
import {
  fetchSizeChartById,
  updateSizeChart,
  type GarmentType,
  type SizeChart,
} from '@/lib/sizeCharts'
import { applyWaistDefaultsToMeasurements } from '@/lib/sizeChartWaistDefaults'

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
  const { garmentTypeRows, sizesForCategory } = useSizeVariants()
  const [linkedChart, setLinkedChart] = useState<SizeChart | null>(null)
  const [linkedChartLabel, setLinkedChartLabel] = useState('')
  const [linkedChartLoading, setLinkedChartLoading] = useState(false)
  const [sizeChartPreview, setSizeChartPreview] = useState<SizeChart | null>(null)
  const [sizeChartPreviewLoading, setSizeChartPreviewLoading] = useState(false)
  const [applyingWaistDefaults, setApplyingWaistDefaults] = useState(false)

  useEffect(() => {
    if (!open || !product?.size_chart_id) {
      setLinkedChart(null)
      setLinkedChartLabel('')
      setLinkedChartLoading(false)
      setSizeChartPreview(null)
      return
    }

    let cancelled = false
    setLinkedChartLoading(true)
    void (async () => {
      try {
        const chart = await fetchSizeChartById(product.size_chart_id as string)
        if (cancelled) return
        if (!chart) {
          setLinkedChart(null)
          setLinkedChartLabel('Linked chart unavailable')
          return
        }
        const categoryLabel = chart.category === 'kids' ? 'Kids' : 'Women'
        setLinkedChart(chart)
        setLinkedChartLabel(`${chart.article_code} (${categoryLabel})`)
      } catch {
        if (!cancelled) {
          setLinkedChart(null)
          setLinkedChartLabel('Linked chart unavailable')
        }
      } finally {
        if (!cancelled) setLinkedChartLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [open, product?.size_chart_id])

  useEffect(() => {
    if (!open) setSizeChartPreview(null)
  }, [open])

  if (!open || !product) return null

  const variantCount = countProductVariants(product.variants_data)
  const sizeChartValue = !product.size_chart_id
    ? ''
    : linkedChartLabel || (linkedChartLoading ? 'Loading…' : '')

  const openLinkedSizeChartPreview = async () => {
    if (!product.size_chart_id || sizeChartPreviewLoading) return
    if (linkedChart) {
      setSizeChartPreview(linkedChart)
      return
    }
    setSizeChartPreviewLoading(true)
    try {
      const chart = await fetchSizeChartById(product.size_chart_id)
      if (chart) {
        setLinkedChart(chart)
        setSizeChartPreview(chart)
      }
    } catch {
      /* keep product details open; preview simply does not open */
    } finally {
      setSizeChartPreviewLoading(false)
    }
  }

  const handlePreviewWaistDefaults = async (chart: SizeChart, garmentType: GarmentType) => {
    if (chart.category !== 'women' || applyingWaistDefaults) return
    setApplyingWaistDefaults(true)
    try {
      const sizes = chart.selected_sizes[garmentType] ?? []
      const measurements = applyWaistDefaultsToMeasurements(chart.measurements, garmentType, sizes)
      const updated = await updateSizeChart(chart.id, {
        article_code: chart.article_code,
        brand: chart.brand,
        category: chart.category,
        garment_types: chart.garment_types,
        selected_sizes: chart.selected_sizes,
        measurements,
      })
      setLinkedChart(updated)
      setSizeChartPreview(updated)
    } finally {
      setApplyingWaistDefaults(false)
    }
  }

  return (
    <>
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
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Size Chart
                  </dt>
                  {product.size_chart_id ? (
                    <button
                      type="button"
                      onClick={() => void openLinkedSizeChartPreview()}
                      disabled={sizeChartPreviewLoading || linkedChartLoading}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary-700 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50 dark:text-primary-300"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                      {sizeChartPreviewLoading ? 'Opening…' : 'View chart'}
                    </button>
                  ) : null}
                </div>
                <dd className="mt-1 text-sm text-gray-900 dark:text-gray-100 break-words">
                  {sizeChartValue || '—'}
                </dd>
              </div>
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
                        <th className="border-b border-gray-200 px-3 py-2 dark:border-gray-600">Barcode</th>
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
                          <td className="px-3 py-2 text-gray-700 dark:text-gray-300">{row.barcode || '—'}</td>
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

      <SizeChartDetailModal
        open={sizeChartPreview !== null}
        chart={sizeChartPreview}
        sizeLabels={sizeChartPreview ? sizesForCategory(sizeChartPreview.category) : []}
        garmentTypeOptions={garmentTypeRows}
        onClose={() => setSizeChartPreview(null)}
        overlayClassName="!z-[60]"
        onApplyWaistDefaults={
          sizeChartPreview?.category === 'women' ? handlePreviewWaistDefaults : undefined
        }
        applyingWaistDefaults={applyingWaistDefaults}
      />
    </>
  )
}
