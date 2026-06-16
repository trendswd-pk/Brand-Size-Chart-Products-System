'use client'

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, Loader2, MoreVertical, Pencil, Plus, Trash2, Download } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import ProductEntryForm from '@/components/products-details/ProductEntryForm'
import ProductDetailModal from '@/components/products-details/ProductDetailModal'
import { formatDisplayDate } from '@/lib/dateFormat'
import {
  createProductDetail,
  deleteProductDetail,
  fetchProductDetails,
  formatProductPrice,
  productStatusBadgeClass,
  updateProductDetail,
  type ProductDetail,
  type ProductDetailInput,
} from '@/lib/productDetails'
import { downloadProductShopifyCsv } from '@/lib/productShopifyExport'
import {
  SIZE_CHART_STICKY_ACTION_WIDTH_PX,
  SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
  sizeChartListTableScrollClass,
  sizeChartListTableWrapperClass,
  sizeChartToolbarAddButtonClass,
  sizeChartToolbarRowClass,
} from '@/components/size-chart/sizeChartStyles'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalDangerButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'

const PAGE_KEY = 'products-details'

function formatDiscountPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${formatProductPrice(value)}%`
}

export default function ProductsDetailsPageClient() {
  const { canEdit, canDelete } = useAuth()
  const { garmentTypeRows } = useSizeVariants()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)

  const [products, setProducts] = useState<ProductDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ProductDetail | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProductDetail | null>(null)
  const [detailProduct, setDetailProduct] = useState<ProductDetail | null>(null)

  const [actionRowId, setActionRowId] = useState<string | null>(null)
  const [actionDropdownPos, setActionDropdownPos] = useState<{ top: number; left: number } | null>(null)

  const closeActionDropdown = useCallback(() => {
    setActionRowId(null)
    setActionDropdownPos(null)
  }, [])

  const openActionMenu = useCallback(
    (row: ProductDetail, e: React.MouseEvent<HTMLButtonElement>) => {
      if (actionRowId === row.id) {
        closeActionDropdown()
        return
      }
      const rect = e.currentTarget.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      let menuItems = 2
      if (allowEdit) menuItems += 1
      if (allowDelete) menuItems += 1
      const dropdownH = menuItems * 40 + 12
      const above = spaceBelow < dropdownH + 16
      setActionDropdownPos({
        left: Math.min(rect.right - 120, window.innerWidth - 130),
        top: above ? rect.top - dropdownH - 4 : rect.bottom + 4,
      })
      setActionRowId(row.id)
    },
    [actionRowId, allowEdit, allowDelete, closeActionDropdown]
  )

  const reload = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const rows = await fetchProductDetails(garmentTypeRows)
      setProducts(rows)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load products.')
    } finally {
      setLoading(false)
    }
  }, [garmentTypeRows])

  useEffect(() => {
    void reload()
  }, [reload])

  const openAdd = () => {
    setFormError(null)
    setEditing(null)
    setFormOpen(true)
  }

  const openEdit = (row: ProductDetail) => {
    setFormError(null)
    setEditing(row)
    setFormOpen(true)
  }

  const closeForm = () => {
    if (submitting) return
    setFormOpen(false)
    setEditing(null)
  }

  const handleSubmit = async (values: ProductDetailInput) => {
    setSubmitting(true)
    try {
      if (editing) {
        await updateProductDetail(editing.id, values, garmentTypeRows)
      } else {
        await createProductDetail(values, garmentTypeRows)
      }
      await reload()
      setFormOpen(false)
      setEditing(null)
    } finally {
      setSubmitting(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || !allowDelete) return
    setSubmitting(true)
    setFormError(null)
    try {
      await deleteProductDetail(deleteTarget.id)
      await reload()
      setDeleteTarget(null)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete product.')
    } finally {
      setSubmitting(false)
    }
  }

  const showActions = true
  const tableColSpan = showActions ? 11 : 10

  const stickyItemCodeHeaderClass =
    'sticky left-0 z-[6] bg-primary-700 px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider truncate shadow-[1px_0_0_rgba(255,255,255,0.18)]'
  const stickyActionHeaderClass =
    'sticky right-0 z-[6] bg-primary-600 px-4 py-4 text-right text-xs font-semibold uppercase tracking-wider whitespace-nowrap shadow-[-1px_0_0_rgba(255,255,255,0.18)]'
  const stickyItemCodeCellClass =
    'sticky left-0 z-[2] truncate bg-white px-4 py-3 text-sm font-medium text-gray-900 shadow-[1px_0_0_rgba(229,231,235,0.9)] group-hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-100 dark:shadow-[1px_0_0_rgba(75,85,99,0.85)] dark:group-hover:bg-gray-700/40'
  const stickyActionCellClass =
    'sticky right-0 z-[2] whitespace-nowrap bg-white px-4 py-3 text-right shadow-[-1px_0_0_rgba(229,231,235,0.9)] group-hover:bg-gray-50 dark:bg-gray-800 dark:shadow-[-1px_0_0_rgba(75,85,99,0.85)] dark:group-hover:bg-gray-700/40'

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 lg:mb-6">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">Products Details</h1>
        </div>
        <div className={sizeChartToolbarRowClass}>
          {loading ? (
            <span className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary-50 px-2.5 text-sm font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading…
            </span>
          ) : null}
          {allowEdit ? (
            <button
              type="button"
              onClick={openAdd}
              className={sizeChartToolbarAddButtonClass}
              aria-label="Add product"
              title="Add"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden />
              <span className="hidden sm:inline">Add</span>
            </button>
          ) : null}
        </div>
      </div>

      {formError && !formOpen && !deleteTarget ? (
        <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {formError}
        </div>
      ) : null}

      {loadError ? (
        <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {loadError}
          <button
            type="button"
            onClick={() => void reload()}
            className="ml-3 font-medium text-red-800 underline hover:no-underline dark:text-red-200"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className={sizeChartListTableWrapperClass}>
        <div className={loading && products.length > 0 ? 'pointer-events-none opacity-70' : ''}>
          <div className={sizeChartListTableScrollClass}>
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600" aria-busy={loading}>
              <thead className="sticky top-0 z-[1] bg-gradient-to-r from-primary-700 to-primary-600 text-white">
                <tr>
                  <th
                    className={stickyItemCodeHeaderClass}
                    style={{
                      left: 0,
                      minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                      maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                    }}
                  >
                    Item Code
                  </th>
                  <th className="min-w-[12rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider">
                    Title
                  </th>
                  <th className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Stuff
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Category
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Type
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Retail Price
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Discount %
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Sale Price
                  </th>
                  <th className="min-w-[8rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Updated
                  </th>
                  <th className="min-w-[7rem] px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider whitespace-nowrap">
                    Status
                  </th>
                  {showActions ? (
                    <th
                      className={stickyActionHeaderClass}
                      style={{
                        minWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                        width: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                        maxWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                      }}
                    >
                      Action
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white dark:divide-gray-600 dark:bg-gray-800">
                {loading && products.length === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" aria-hidden />
                      Loading products…
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={tableColSpan} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                      No products yet.{allowEdit ? ' Click Add to create one.' : ''}
                    </td>
                  </tr>
                ) : (
                  products.map((row) => (
                    <tr key={row.id} className="group hover:bg-gray-50 dark:hover:bg-gray-700/40">
                      <td
                        className={stickyItemCodeCellClass}
                        style={{
                          left: 0,
                          minWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          width: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                          maxWidth: SIZE_CHART_STICKY_ARTICLE_WIDTH_PX,
                        }}
                        title={row.item_code || undefined}
                      >
                        <button
                          type="button"
                          onClick={() => setDetailProduct(row)}
                          className="block max-w-full truncate rounded text-left font-medium text-primary-600 hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500 dark:text-primary-400"
                        >
                          {row.item_code || '—'}
                        </button>
                      </td>
                      <td
                        className="min-w-[12rem] max-w-[20rem] truncate px-4 py-3 text-sm font-medium text-gray-900 dark:text-gray-100"
                        title={row.title}
                      >
                        {row.title}
                      </td>
                      <td className="min-w-[8rem] px-4 py-3 text-sm text-gray-700 dark:text-gray-300">{row.stuff || '—'}</td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.category || '—'}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {row.product_type || '—'}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {formatProductPrice(row.retail_price)}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {formatDiscountPercent(row.discount_percent)}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-gray-300">
                        {formatProductPrice(row.sale_price)}
                      </td>
                      <td className="min-w-[8rem] whitespace-nowrap px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                        {formatDisplayDate(row.updated_at)}
                      </td>
                      <td className="min-w-[7rem] whitespace-nowrap px-4 py-3 text-sm">
                        <span className={productStatusBadgeClass(row.status)}>{row.status}</span>
                      </td>
                      {showActions ? (
                        <td
                          className={stickyActionCellClass}
                          style={{
                            minWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                            width: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                            maxWidth: SIZE_CHART_STICKY_ACTION_WIDTH_PX,
                          }}
                        >
                          <button
                            type="button"
                            onClick={(e) => openActionMenu(row, e)}
                            className="rounded p-1.5 hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:hover:bg-gray-600"
                            aria-label={`Actions for ${row.title}`}
                          >
                            <MoreVertical className="h-5 w-5 text-gray-600 dark:text-gray-400" />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ProductEntryForm
        open={formOpen}
        editing={editing}
        submitting={submitting}
        onClose={closeForm}
        onSubmit={handleSubmit}
      />

      <ProductDetailModal
        open={detailProduct !== null}
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
      />

      {typeof document !== 'undefined' &&
        actionRowId &&
        actionDropdownPos &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[100]" onClick={closeActionDropdown} aria-hidden />
            <div
              className="fixed z-[101] min-w-[120px] rounded-md border border-gray-200 bg-white py-1 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              style={{ left: actionDropdownPos.left, top: actionDropdownPos.top }}
            >
              {(() => {
                const row = products.find((x) => x.id === actionRowId)
                if (!row) return null
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        closeActionDropdown()
                        setDetailProduct(row)
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      <Eye className="h-4 w-4" aria-hidden />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        closeActionDropdown()
                        downloadProductShopifyCsv(row)
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                    >
                      <Download className="h-4 w-4" aria-hidden />
                      Export
                    </button>
                    {allowEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          openEdit(row)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700"
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                        Edit
                      </button>
                    ) : null}
                    {allowDelete ? (
                      <button
                        type="button"
                        onClick={() => {
                          closeActionDropdown()
                          setDeleteTarget(row)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                        Delete
                      </button>
                    ) : null}
                  </>
                )
              })()}
            </div>
          </>,
          document.body
        )}

      {deleteTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title="Delete product?"
              subtitle={deleteTarget.title}
              onClose={() => !submitting && setDeleteTarget(null)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Remove <strong className="text-gray-900 dark:text-white">{deleteTarget.title}</strong>? This cannot be
                undone.
              </p>
            </FormModalBody>
            <FormModalFooter>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setDeleteTarget(null)}
                className={formModalSecondaryButtonClass}
              >
                Cancel
              </button>
              <button type="button" disabled={submitting} onClick={() => void confirmDelete()} className={formModalDangerButtonClass}>
                {submitting ? 'Deleting…' : 'Delete'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}
    </div>
  )
}
