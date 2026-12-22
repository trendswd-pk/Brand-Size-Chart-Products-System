'use client'

import { useCallback, useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useSizeVariants } from '@/context/SizeVariantsContext'
import {
  addGarmentType,
  addSizeVariant,
  addStyleSet,
  deleteGarmentType,
  deleteSizeVariant,
  deleteStyleSet,
  normalizeGarmentLabel,
  normalizeSizeLabel,
  normalizeStyleSetLabel,
  updateGarmentType,
  updateSizeVariant,
  updateSizeVariantAutoSelect,
  updateStyleSet,
  type GarmentTypeRow,
  type MeasurementProfile,
  type SizeVariantRow,
  type SizeVariantTable,
  type StyleSetRow,
  type VariantTable,
} from '@/lib/sizeVariants'
import FieldInfoIcon from '@/components/FieldInfoIcon'
import { sizeChartCheckboxClass } from '@/components/size-chart/sizeChartStyles'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalHeader,
  FormModalBody,
  FormModalFooter,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
  formModalDangerButtonClass,
} from '@/components/FormModal'

const PAGE_KEY = 'settings-variants'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

const sizeInputClass = `${inputClass} uppercase placeholder:normal-case`

type VariantSectionProps = {
  title: string
  description: string
  loading: boolean
  allowEdit: boolean
  allowDelete: boolean
  labelColumn: string
  addButtonLabel: string
  emptyMessage: string
  rows: Array<{ id: string; label: string; created_at?: string; badgeClassName?: string }>
  onAdd: () => void
  onEdit: (row: { id: string; label: string }) => void
  onDelete: (row: { id: string; label: string }) => void
}

function VariantSection({
  title,
  description,
  loading,
  allowEdit,
  allowDelete,
  labelColumn,
  addButtonLabel,
  emptyMessage,
  rows,
  onAdd,
  onEdit,
  onDelete,
}: VariantSectionProps) {
  const headPad =
    'px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400 xl:px-4'
  const cellPad = 'px-3 py-2.5 xl:px-4'

  return (
    <section className="flex h-full min-h-[16rem] min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 dark:border-gray-700 xl:px-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{description}</p>
        </div>
        {allowEdit ? (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 sm:text-sm sm:px-3 sm:py-2"
          >
            <Plus className="h-4 w-4" aria-hidden />
            {addButtonLabel}
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 px-4 py-10 text-gray-500 dark:text-gray-400">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          Loading…
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
          {emptyMessage}
        </div>
      ) : (
        <div className="min-w-0 flex-1 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className={`w-10 ${headPad}`}>#</th>
                <th className={headPad}>{labelColumn}</th>
                {(allowEdit || allowDelete) && <th className={`text-right ${headPad}`}>Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white dark:divide-gray-600 dark:bg-gray-800">
              {rows.map((row, idx) => (
                <tr key={row.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                  <td className={`whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 ${cellPad}`}>{idx + 1}</td>
                  <td className={`min-w-0 ${cellPad}`}>
                    <span
                      className={
                        row.badgeClassName ??
                        'inline-flex max-w-full truncate rounded-md border border-primary-200 bg-primary-50 px-2 py-0.5 text-sm font-semibold uppercase tracking-wide text-primary-800 dark:border-primary-700 dark:bg-primary-900/50 dark:text-primary-100'
                      }
                    >
                      {row.label}
                    </span>
                  </td>
                  {(allowEdit || allowDelete) && (
                    <td className={`whitespace-nowrap text-right ${cellPad}`}>
                      <div className="flex justify-end gap-0.5">
                        {allowEdit ? (
                          <button
                            type="button"
                            onClick={() => onEdit(row)}
                            className="rounded-md p-1.5 text-gray-600 hover:bg-primary-50 hover:text-primary-600 dark:text-gray-300 dark:hover:bg-gray-700"
                            title="Edit"
                            aria-label={`Edit ${row.label}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                        ) : null}
                        {allowDelete ? (
                          <button
                            type="button"
                            onClick={() => onDelete(row)}
                            className="rounded-md p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="Delete"
                            aria-label={`Delete ${row.label}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

type SizeLabelsSectionProps = {
  title: string
  description: string
  loading: boolean
  allowEdit: boolean
  allowDelete: boolean
  addButtonLabel: string
  emptyMessage: string
  rows: SizeVariantRow[]
  togglingAutoId: string | null
  onAdd: () => void
  onEdit: (row: SizeVariantRow) => void
  onDelete: (row: SizeVariantRow) => void
  onToggleAuto: (row: SizeVariantRow, auto_select: boolean) => void
}

function SizeLabelsSection({
  title,
  description,
  loading,
  allowEdit,
  allowDelete,
  addButtonLabel,
  emptyMessage,
  rows,
  togglingAutoId,
  onAdd,
  onEdit,
  onDelete,
  onToggleAuto,
}: SizeLabelsSectionProps) {
  const headPad =
    'px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400 xl:px-4'
  const cellPad = 'px-3 py-2.5 xl:px-4'

  return (
    <section className="flex h-full min-h-[16rem] min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 dark:border-gray-700 xl:px-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{description}</p>
        </div>
        {allowEdit ? (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 sm:text-sm sm:px-3 sm:py-2"
          >
            <Plus className="h-4 w-4" aria-hidden />
            {addButtonLabel}
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 px-4 py-10 text-gray-500 dark:text-gray-400">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          Loading…
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-4 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
          {emptyMessage}
        </div>
      ) : (
        <div className="min-w-0 flex-1 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className={`w-10 ${headPad}`}>#</th>
                <th className={headPad}>Size Label</th>
                <th className={headPad}>Form Default</th>
                {(allowEdit || allowDelete) && <th className={`text-right ${headPad}`}>Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white dark:divide-gray-600 dark:bg-gray-800">
              {rows.map((row, idx) => {
                const toggling = togglingAutoId === row.id
                return (
                  <tr key={row.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                    <td className={`whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 ${cellPad}`}>
                      {idx + 1}
                    </td>
                    <td className={`min-w-0 ${cellPad}`}>
                      <span className="inline-flex max-w-full truncate rounded-md border border-primary-200 bg-primary-50 px-2 py-0.5 text-sm font-semibold uppercase tracking-wide text-primary-800 dark:border-primary-700 dark:bg-primary-900/50 dark:text-primary-100">
                        {row.label}
                      </span>
                    </td>
                    <td className={cellPad}>
                      <label
                        className={`inline-flex items-center gap-2 text-xs ${allowEdit ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <input
                          type="checkbox"
                          className={sizeChartCheckboxClass}
                          checked={row.auto_select}
                          disabled={!allowEdit || toggling}
                          onChange={(e) => onToggleAuto(row, e.target.checked)}
                          aria-label={`${row.label} form default: ${row.auto_select ? 'Auto' : 'Manual'}`}
                        />
                        {toggling ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" aria-hidden />
                        ) : (
                          <span
                            className={
                              row.auto_select
                                ? 'font-medium text-emerald-600 dark:text-emerald-400'
                                : 'text-gray-500 dark:text-gray-400'
                            }
                          >
                            {row.auto_select ? 'Auto' : 'Manual'}
                          </span>
                        )}
                      </label>
                    </td>
                    {(allowEdit || allowDelete) && (
                      <td className={`whitespace-nowrap text-right ${cellPad}`}>
                        <div className="flex justify-end gap-0.5">
                          {allowEdit ? (
                            <button
                              type="button"
                              onClick={() => onEdit(row)}
                              className="rounded-md p-1.5 text-gray-600 hover:bg-primary-50 hover:text-primary-600 dark:text-gray-300 dark:hover:bg-gray-700"
                              title="Edit"
                              aria-label={`Edit ${row.label}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          ) : null}
                          {allowDelete ? (
                            <button
                              type="button"
                              onClick={() => onDelete(row)}
                              className="rounded-md p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                              title="Delete"
                              aria-label={`Delete ${row.label}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

type ModalKind = VariantTable

type DeleteTarget =
  | { kind: 'garment_types'; row: GarmentTypeRow }
  | { kind: 'style_sets'; row: StyleSetRow }
  | { kind: SizeVariantTable; row: SizeVariantRow }

export default function VariantsSettingsPage() {
  const { canEdit, canDelete } = useAuth()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)
  const { variants, loading, refreshVariants } = useSizeVariants()

  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [modalKind, setModalKind] = useState<ModalKind>('garment_types')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [measurementProfile, setMeasurementProfile] = useState<MeasurementProfile>('bottom')

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [togglingAutoId, setTogglingAutoId] = useState<string | null>(null)

  const openAdd = useCallback((kind: ModalKind) => {
    setFormError(null)
    setModalKind(kind)
    setEditingId(null)
    setLabel('')
    setMeasurementProfile('bottom')
    setModalOpen(true)
  }, [])

  const openEditGarment = useCallback((row: GarmentTypeRow) => {
    setFormError(null)
    setModalKind('garment_types')
    setEditingId(row.id)
    setLabel(row.label)
    setMeasurementProfile(row.measurement_profile)
    setModalOpen(true)
  }, [])

  const openEditSize = useCallback((table: SizeVariantTable, row: SizeVariantRow) => {
    setFormError(null)
    setModalKind(table)
    setEditingId(row.id)
    setLabel(row.label)
    setModalOpen(true)
  }, [])

  const closeModal = () => {
    if (submitting) return
    setModalOpen(false)
    setEditingId(null)
    setLabel('')
    setFormError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!allowEdit) return
    setFormError(null)
    setSubmitting(true)
    try {
      if (modalKind === 'garment_types') {
        const normalized = normalizeGarmentLabel(label)
        if (!normalized) {
          setFormError('Garment type name is required.')
          return
        }
        if (editingId) {
          await updateGarmentType(editingId, { label: normalized, measurement_profile: measurementProfile })
        } else {
          await addGarmentType({ label: normalized, measurement_profile: measurementProfile })
        }
      } else if (modalKind === 'style_sets') {
        const normalized = normalizeStyleSetLabel(label)
        if (!normalized) {
          setFormError('Style name is required.')
          return
        }
        if (editingId) {
          await updateStyleSet(editingId, normalized)
        } else {
          await addStyleSet(normalized)
        }
      } else {
        const normalized = normalizeSizeLabel(label)
        if (!normalized) {
          setFormError('Size label is required.')
          return
        }
        if (editingId) {
          await updateSizeVariant(modalKind, editingId, normalized)
        } else {
          await addSizeVariant(modalKind, normalized)
        }
      }
      await refreshVariants()
      closeModal()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleAuto = async (table: SizeVariantTable, row: SizeVariantRow, auto_select: boolean) => {
    if (!allowEdit) return
    setFormError(null)
    setTogglingAutoId(row.id)
    try {
      await updateSizeVariantAutoSelect(table, row.id, auto_select)
      await refreshVariants()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update.')
    } finally {
      setTogglingAutoId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget || !allowDelete) return
    setSubmitting(true)
    setFormError(null)
    try {
      if (deleteTarget.kind === 'garment_types') {
        await deleteGarmentType(deleteTarget.row.id)
      } else if (deleteTarget.kind === 'style_sets') {
        await deleteStyleSet(deleteTarget.row.id)
      } else {
        await deleteSizeVariant(deleteTarget.kind, deleteTarget.row.id)
      }
      await refreshVariants()
      setDeleteTarget(null)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete.')
    } finally {
      setSubmitting(false)
    }
  }

  const modalTitle =
    modalKind === 'garment_types'
      ? editingId
        ? 'Edit Garment Type'
        : 'Add Garment Type'
      : modalKind === 'style_sets'
        ? editingId
          ? 'Edit Style'
          : 'Add Style'
        : modalKind === 'women_sizes'
          ? editingId
            ? 'Edit Women Size'
            : 'Add Women Size'
          : editingId
            ? 'Edit Kids Size'
            : 'Add Kids Size'

  const openEditStyle = useCallback((row: StyleSetRow) => {
    setFormError(null)
    setModalKind('style_sets')
    setEditingId(row.id)
    setLabel(row.label)
    setModalOpen(true)
  }, [])

  const garmentRows = variants.garmentTypeRows.map((row) => ({
    id: row.id,
    label: row.label,
    created_at: row.created_at,
    badgeClassName:
      'inline-flex max-w-full truncate rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-sm font-medium text-gray-800 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100',
  }))

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-6 flex items-center gap-1.5">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">Variants</h1>
        <FieldInfoIcon
          ariaLabel="Variants page help"
          title="Manage garment types, style set options, and size labels used on Size Chart and product description forms. Set Auto on a size to pre-select it when adding a new chart; Manual sizes stay available but are not selected by default."
        >
          Manage garment types, style set options, and size labels used on Size Chart and product description forms. Set{' '}
          <strong>Auto</strong> on a size to pre-select it when adding a new chart; <strong>Manual</strong> sizes stay
          available but are not selected by default.
        </FieldInfoIcon>
      </div>

      {formError && !modalOpen && !deleteTarget ? (
        <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        <div className="min-w-0">
          <VariantSection
            title="Garment Type"
            description="Options on Size Chart garment dropdown."
            labelColumn="Type"
            addButtonLabel="Add Type"
            emptyMessage={allowEdit ? 'No garment types yet. Click Add Type.' : 'No garment types yet.'}
            rows={garmentRows}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            onAdd={() => openAdd('garment_types')}
            onEdit={(row) => {
              const full = variants.garmentTypeRows.find((r) => r.id === row.id)
              if (full) openEditGarment(full)
            }}
            onDelete={(row) => {
              const full = variants.garmentTypeRows.find((r) => r.id === row.id)
              if (full) setDeleteTarget({ kind: 'garment_types', row: full })
            }}
          />
        </div>

        <div className="min-w-0">
          <SizeLabelsSection
            title="Women Sizes"
            description="Size checkboxes on Women Size Chart."
            addButtonLabel="Add Size"
            emptyMessage={allowEdit ? 'No sizes yet. Click Add Size.' : 'No sizes yet.'}
            rows={variants.womenRows}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            togglingAutoId={togglingAutoId}
            onAdd={() => openAdd('women_sizes')}
            onEdit={(row) => openEditSize('women_sizes', row)}
            onDelete={(row) => setDeleteTarget({ kind: 'women_sizes', row })}
            onToggleAuto={(row, auto_select) => void handleToggleAuto('women_sizes', row, auto_select)}
          />
        </div>

        <div className="min-w-0">
          <SizeLabelsSection
            title="Kids Sizes"
            description="Size checkboxes on Kids Size Chart."
            addButtonLabel="Add Size"
            emptyMessage={allowEdit ? 'No sizes yet. Click Add Size.' : 'No sizes yet.'}
            rows={variants.kidsRows}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            togglingAutoId={togglingAutoId}
            onAdd={() => openAdd('kids_sizes')}
            onEdit={(row) => openEditSize('kids_sizes', row)}
            onDelete={(row) => setDeleteTarget({ kind: 'kids_sizes', row })}
            onToggleAuto={(row, auto_select) => void handleToggleAuto('kids_sizes', row, auto_select)}
          />
        </div>

        <div className="min-w-0">
          <VariantSection
            title="Style Set"
            description="Shirt style dropdown on Products Details description (e.g. Maxi, Frock)."
            labelColumn="Style"
            addButtonLabel="Add Style"
            emptyMessage={allowEdit ? 'No styles yet. Click Add Style.' : 'No styles yet.'}
            rows={variants.styleSetRows.map((row) => ({
              id: row.id,
              label: row.label,
              created_at: row.created_at,
              badgeClassName:
                'inline-flex max-w-full truncate rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-sm font-medium text-violet-900 dark:border-violet-700 dark:bg-violet-900/40 dark:text-violet-100',
            }))}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            onAdd={() => openAdd('style_sets')}
            onEdit={(row) => {
              const full = variants.styleSetRows.find((r) => r.id === row.id)
              if (full) openEditStyle(full)
            }}
            onDelete={(row) => {
              const full = variants.styleSetRows.find((r) => r.id === row.id)
              if (full) setDeleteTarget({ kind: 'style_sets', row: full })
            }}
          />
        </div>
      </div>

      {modalOpen ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true" onClick={closeModal}>
          <div className={`${formModalPanelClass} max-w-md`} onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <FormModalHeader title={modalTitle} onClose={closeModal} closeDisabled={submitting} />
              <FormModalBody>
                {formError ? (
                  <p className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                    {formError}
                  </p>
                ) : null}
                <div>
                  <label
                    htmlFor="variant-label"
                    className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    {modalKind === 'garment_types'
                      ? 'Garment Type Name'
                      : modalKind === 'style_sets'
                        ? 'Style Name'
                        : 'Size Label'}
                  </label>
                  <input
                    id="variant-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={
                      modalKind === 'garment_types'
                        ? 'e.g. Shirt, Kurta'
                        : modalKind === 'style_sets'
                          ? 'e.g. Maxi, Frock'
                          : 'e.g. M, XL, 12-13Y'
                    }
                    className={
                      modalKind === 'garment_types' || modalKind === 'style_sets' ? inputClass : sizeInputClass
                    }
                    disabled={submitting}
                    autoFocus
                    required
                  />
                </div>
                {modalKind === 'garment_types' ? (
                  <div className="mt-4">
                    <div className="mb-1 flex items-center gap-1.5">
                      <label
                        htmlFor="measurement-profile"
                        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                      >
                        Measurement Fields
                      </label>
                      <FieldInfoIcon
                        ariaLabel="Measurement Fields help"
                        title="Chooses which measurement columns appear on the Size Chart form."
                      >
                        Chooses which measurement columns appear on the Size Chart form.
                      </FieldInfoIcon>
                    </div>
                    <select
                      id="measurement-profile"
                      value={measurementProfile}
                      onChange={(e) => setMeasurementProfile(e.target.value as MeasurementProfile)}
                      className={inputClass}
                      disabled={submitting}
                    >
                      <option value="shirt">Shirt (length, shoulder, chest, sleeves…)</option>
                      <option value="bottom">Bottom wear (waist, length, thigh, hip…)</option>
                      <option value="dupatta">Dupatta (length, width…)</option>
                    </select>
                  </div>
                ) : null}
              </FormModalBody>
              <FormModalFooter>
                <button type="button" onClick={closeModal} disabled={submitting} className={formModalSecondaryButtonClass}>
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className={formModalPrimaryButtonClass}>
                  {submitting ? 'Saving…' : editingId ? 'Save' : 'Add'}
                </button>
              </FormModalFooter>
            </form>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className={formModalOverlayClass} role="dialog" aria-modal="true">
          <div className={`${formModalPanelClass} max-w-md`}>
            <FormModalHeader
              title={
                deleteTarget.kind === 'garment_types'
                  ? 'Delete garment type?'
                  : deleteTarget.kind === 'style_sets'
                    ? 'Delete style?'
                    : deleteTarget.kind === 'women_sizes'
                      ? 'Delete women size?'
                      : 'Delete kids size?'
              }
              subtitle={deleteTarget.row.label}
              onClose={() => !submitting && setDeleteTarget(null)}
              closeDisabled={submitting}
            />
            <FormModalBody>
              {formError ? (
                <p className="mb-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </p>
              ) : null}
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Remove <strong className="text-gray-900 dark:text-white">{deleteTarget.row.label}</strong>?
                Existing size charts keep saved data; new entries will not offer this option.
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
              <button type="button" disabled={submitting} onClick={confirmDelete} className={formModalDangerButtonClass}>
                {submitting ? 'Deleting…' : 'Delete'}
              </button>
            </FormModalFooter>
          </div>
        </div>
      ) : null}
    </div>
  )
}
