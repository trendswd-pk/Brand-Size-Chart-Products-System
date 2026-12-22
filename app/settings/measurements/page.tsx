'use client'

import { useCallback, useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useMeasurementFields } from '@/context/MeasurementFieldsContext'
import {
  addMeasurementField,
  deleteMeasurementField,
  normalizeMeasurementLabel,
  updateMeasurementField,
  updateMeasurementFieldAutoSelect,
  type MeasurementFieldRow,
  type MeasurementFieldTable,
} from '@/lib/measurementFields'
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

const PAGE_KEY = 'settings-measurements'

const inputClass =
  'box-border h-10 w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 uppercase placeholder:normal-case placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

function MeasurementSection({
  title,
  description,
  loading,
  allowEdit,
  allowDelete,
  rows,
  togglingAutoId,
  onAdd,
  onEdit,
  onDelete,
  onToggleAuto,
}: {
  title: string
  description: string
  loading: boolean
  allowEdit: boolean
  allowDelete: boolean
  rows: MeasurementFieldRow[]
  togglingAutoId: string | null
  onAdd: () => void
  onEdit: (row: MeasurementFieldRow) => void
  onDelete: (row: MeasurementFieldRow) => void
  onToggleAuto: (row: MeasurementFieldRow, auto_select: boolean) => void
}) {
  const headPad =
    'px-3 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400 sm:px-4'
  const cellPad = 'px-3 py-2.5 sm:px-4'

  return (
    <section className="flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 dark:border-gray-700 sm:px-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900 dark:text-white sm:text-lg">{title}</h2>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400 sm:text-sm">{description}</p>
        </div>
        {allowEdit ? (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary-600 px-2.5 py-1.5 text-sm font-medium text-white hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 sm:px-3 sm:py-2"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Add
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 px-4 py-12 text-gray-500 dark:text-gray-400">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          Loading…
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-4 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
          No measurements yet.{allowEdit ? ' Click Add to create one.' : ''}
        </div>
      ) : (
        <div className="min-w-0 flex-1 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-600">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                <th className={`w-10 ${headPad}`}>#</th>
                <th className={headPad}>Measurement</th>
                <th className={headPad}>Form Default</th>
                <th className={`hidden sm:table-cell ${headPad}`}>Field Key</th>
                {(allowEdit || allowDelete) && <th className={`text-right ${headPad}`}>Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white dark:divide-gray-600 dark:bg-gray-800">
              {rows.map((row, idx) => {
                const toggling = togglingAutoId === row.id
                return (
                <tr key={row.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                  <td className={`whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 ${cellPad}`}>{idx + 1}</td>
                  <td className={cellPad}>
                    <span className="inline-flex rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-sm font-semibold uppercase tracking-wide text-gray-800 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100">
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
                  <td className={`hidden whitespace-nowrap font-mono text-xs text-gray-500 dark:text-gray-400 sm:table-cell ${cellPad}`}>
                    {row.field_key}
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

export default function MeasurementsSettingsPage() {
  const { canEdit, canDelete } = useAuth()
  const allowEdit = canEdit(PAGE_KEY)
  const allowDelete = canDelete(PAGE_KEY)
  const { catalog, loading, refreshMeasurementFields } = useMeasurementFields()

  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [activeTable, setActiveTable] = useState<MeasurementFieldTable>('shirt_measurements')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<{ table: MeasurementFieldTable; row: MeasurementFieldRow } | null>(
    null
  )
  const [togglingAutoId, setTogglingAutoId] = useState<string | null>(null)

  const openAdd = useCallback((table: MeasurementFieldTable) => {
    setFormError(null)
    setActiveTable(table)
    setEditingId(null)
    setLabel('')
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((table: MeasurementFieldTable, row: MeasurementFieldRow) => {
    setFormError(null)
    setActiveTable(table)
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
    const normalized = normalizeMeasurementLabel(label)
    if (!normalized) {
      setFormError('Measurement label is required.')
      return
    }
    setFormError(null)
    setSubmitting(true)
    try {
      if (editingId) {
        await updateMeasurementField(activeTable, editingId, normalized)
      } else {
        await addMeasurementField(activeTable, normalized)
      }
      await refreshMeasurementFields()
      closeModal()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save measurement.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleAuto = async (
    table: MeasurementFieldTable,
    row: MeasurementFieldRow,
    auto_select: boolean
  ) => {
    if (!allowEdit) return
    setFormError(null)
    setTogglingAutoId(row.id)
    try {
      await updateMeasurementFieldAutoSelect(table, row.id, auto_select)
      await refreshMeasurementFields()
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
      await deleteMeasurementField(deleteTarget.table, deleteTarget.row.id)
      await refreshMeasurementFields()
      setDeleteTarget(null)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete measurement.')
    } finally {
      setSubmitting(false)
    }
  }

  const modalTitle =
    activeTable === 'shirt_measurements'
      ? editingId
        ? 'Edit Shirt Measurement'
        : 'Add Shirt Measurement'
      : activeTable === 'bottom_measurements'
        ? editingId
          ? 'Edit Bottom Measurement'
          : 'Add Bottom Measurement'
        : editingId
          ? 'Edit Dupatta Measurement'
          : 'Add Dupatta Measurement'

  const editingRow =
    editingId && activeTable === 'shirt_measurements'
      ? catalog.shirtRows.find((r) => r.id === editingId)
      : editingId && activeTable === 'bottom_measurements'
        ? catalog.bottomRows.find((r) => r.id === editingId)
        : editingId
          ? catalog.dupattaRows.find((r) => r.id === editingId)
          : undefined

  return (
    <div className="p-4 lg:p-8">
      <div className="mb-6 flex items-center gap-1.5">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white lg:text-3xl">Measurements</h1>
        <FieldInfoIcon
          ariaLabel="Measurements page help"
          title="Define measurement rows for Size Chart forms. Garment types use the matching table: Shirt, Bottom wear, or Dupatta (set under Settings → Variants → Garment Type → Measurement Fields). Set Auto to pre-select a row on new charts."
        >
          Define measurement rows for Size Chart forms. Garment types use the matching table: <strong>Shirt</strong>,{' '}
          <strong>Bottom wear</strong>, or <strong>Dupatta</strong> (set under Settings → Variants → Garment Type →
          Measurement Fields). Set <strong>Auto</strong> to pre-select a row on new charts.
        </FieldInfoIcon>
      </div>

      {formError && !modalOpen && !deleteTarget ? (
        <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-4">
          <MeasurementSection
            title="Shirt Measurements"
            description="Used when garment type profile is Shirt (length, shoulder, chest…)."
            rows={catalog.shirtRows}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            togglingAutoId={togglingAutoId}
            onAdd={() => openAdd('shirt_measurements')}
            onEdit={(row) => openEdit('shirt_measurements', row)}
            onDelete={(row) => setDeleteTarget({ table: 'shirt_measurements', row })}
            onToggleAuto={(row, auto_select) => void handleToggleAuto('shirt_measurements', row, auto_select)}
          />
        </div>
        <div className="lg:col-span-4">
          <MeasurementSection
            title="Bottom Measurements"
            description="Used for trouser, shalwar & other bottom-wear profiles (waist, thigh, hip…)."
            rows={catalog.bottomRows}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            togglingAutoId={togglingAutoId}
            onAdd={() => openAdd('bottom_measurements')}
            onEdit={(row) => openEdit('bottom_measurements', row)}
            onDelete={(row) => setDeleteTarget({ table: 'bottom_measurements', row })}
            onToggleAuto={(row, auto_select) => void handleToggleAuto('bottom_measurements', row, auto_select)}
          />
        </div>
        <div className="lg:col-span-4">
          <MeasurementSection
            title="Dupatta Measurements"
            description="Used when garment type profile is Dupatta (length, width…)."
            rows={catalog.dupattaRows}
            loading={loading}
            allowEdit={allowEdit}
            allowDelete={allowDelete}
            togglingAutoId={togglingAutoId}
            onAdd={() => openAdd('dupatta_measurements')}
            onEdit={(row) => openEdit('dupatta_measurements', row)}
            onDelete={(row) => setDeleteTarget({ table: 'dupatta_measurements', row })}
            onToggleAuto={(row, auto_select) => void handleToggleAuto('dupatta_measurements', row, auto_select)}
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
                  <div className="mb-1 flex items-center gap-1.5">
                    <label
                      htmlFor="measurement-label"
                      className="block text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Measurement Label
                    </label>
                    <FieldInfoIcon
                      ariaLabel="Measurement Label help"
                      title={
                        editingRow
                          ? `Stored key: ${editingRow.field_key} (fixed after create)`
                          : 'A field key is generated automatically from the label when you add a row.'
                      }
                    >
                      {editingRow ? (
                        <>
                          Stored key: <span className="font-mono">{editingRow.field_key}</span> (fixed after create)
                        </>
                      ) : (
                        <>A field key is generated automatically from the label when you add a row.</>
                      )}
                    </FieldInfoIcon>
                  </div>
                  <input
                    id="measurement-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g. CHEST, HIP"
                    className={inputClass}
                    disabled={submitting}
                    autoFocus
                    required
                  />
                </div>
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
              title="Delete measurement?"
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
                Remove <strong className="text-gray-900 dark:text-white">{deleteTarget.row.label}</strong>? Existing
                size charts keep saved values; new entries will not show this row.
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
