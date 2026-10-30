'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  formModalOverlayClass,
  formModalPanelClass,
  FormModalBody,
  FormModalFooter,
  FormModalHeader,
  formModalPrimaryButtonClass,
  formModalSecondaryButtonClass,
} from '@/components/FormModal'
import type { PosStockInput } from '@/lib/posStock'
import {
  buildPosStockRowsFromMapping,
  guessPosStockColumnMapping,
  POS_STOCK_IMPORT_FIELDS,
  type PosStockColumnMapping,
  type PosStockImportSheet,
} from '@/lib/posStockImport'

const selectClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const labelClass = 'text-sm font-medium text-gray-700 dark:text-gray-300'
const hintClass = 'text-xs text-gray-500 dark:text-gray-400'

type PosStockImportModalProps = {
  open: boolean
  fileName: string
  sheet: PosStockImportSheet | null
  submitting: boolean
  importError?: string | null
  importProgress?: { done: number; total: number } | null
  onClose: () => void
  onConfirm: (rows: PosStockInput[]) => void
}

function sampleValue(dataRows: string[][], columnIndex: number | null): string {
  if (columnIndex === null) return ''
  for (const row of dataRows) {
    const value = String(row[columnIndex] ?? '').trim()
    if (value) return value.length > 40 ? `${value.slice(0, 40)}…` : value
  }
  return ''
}

export default function PosStockImportModal({
  open,
  fileName,
  sheet,
  submitting,
  importError = null,
  importProgress = null,
  onClose,
  onConfirm,
}: PosStockImportModalProps) {
  const [mapping, setMapping] = useState<PosStockColumnMapping>(() => guessPosStockColumnMapping([]))
  const [mappingError, setMappingError] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !sheet) return
    setMapping(guessPosStockColumnMapping(sheet.headers))
    setMappingError(null)
  }, [open, sheet])

  const autoMatchedCount = useMemo(() => {
    if (!sheet) return 0
    const guessed = guessPosStockColumnMapping(sheet.headers)
    return POS_STOCK_IMPORT_FIELDS.filter((field) => {
      const current = mapping[field.key]
      const guessedIndex = guessed[field.key]
      return current !== null && current === guessedIndex
    }).length
  }, [mapping, sheet])

  const preview = useMemo(() => {
    if (!sheet) return { rows: [], errors: [] as string[] }
    return buildPosStockRowsFromMapping(sheet.dataRows, mapping)
  }, [mapping, sheet])

  if (!open || !sheet) return null

  const usedColumns = new Set(
    POS_STOCK_IMPORT_FIELDS.map((field) => mapping[field.key]).filter((index): index is number => index !== null)
  )

  const setFieldMapping = (key: PosStockImportFieldKey, raw: string) => {
    setMappingError(null)
    setMapping((prev) => ({
      ...prev,
      [key]: raw === '' ? null : Number(raw),
    }))
  }

  const handleConfirm = () => {
    if (submitting) return
    const result = buildPosStockRowsFromMapping(sheet.dataRows, mapping)
    if (result.rows.length === 0) {
      setMappingError(result.errors[0] ?? 'No valid rows found to import.')
      return
    }
    if (result.errors.length > 0) {
      setMappingError(
        `${result.errors.length} row(s) will be skipped (missing name). Importing ${result.rows.length} valid row(s).`
      )
    } else {
      setMappingError(null)
    }
    onConfirm(result.rows)
  }

  return (
    <div className={formModalOverlayClass} role="dialog" aria-modal="true">
      <div className={`${formModalPanelClass} max-w-2xl`}>
        <FormModalHeader
          title="Verify column mapping"
          subtitle={fileName}
          onClose={() => !submitting && onClose()}
          closeDisabled={submitting}
        />
        <FormModalBody>
          <div className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Sheet has <strong className="text-gray-900 dark:text-white">{sheet.headers.length}</strong> columns and{' '}
              <strong className="text-gray-900 dark:text-white">{sheet.dataRows.length}</strong> data rows.{' '}
              {autoMatchedCount > 0 ? (
                <>
                  <span className="text-emerald-600 dark:text-emerald-400">{autoMatchedCount} auto-matched</span> — review
                  and map any missing columns manually.
                </>
              ) : (
                <>Map each POS Stock column to the matching sheet column.</>
              )}
            </p>

            <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-3 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:border-gray-700 dark:bg-gray-900/40 dark:text-gray-400">
                <span>POS Stock column</span>
                <span>Sheet column</span>
              </div>
              <div className="divide-y divide-gray-200 dark:divide-gray-700">
                {POS_STOCK_IMPORT_FIELDS.map((field) => {
                  const selectedIndex = mapping[field.key]
                  const previewText = sampleValue(sheet.dataRows, selectedIndex)
                  return (
                    <div
                      key={field.key}
                      className="grid grid-cols-1 gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center sm:gap-3"
                    >
                      <div>
                        <p className={labelClass}>
                          {field.label}
                          {field.required ? <span className="ml-0.5 text-red-500">*</span> : null}
                        </p>
                        {previewText ? <p className={`${hintClass} mt-0.5`}>e.g. {previewText}</p> : null}
                      </div>
                      <select
                        value={selectedIndex ?? ''}
                        onChange={(e) => setFieldMapping(field.key, e.target.value)}
                        className={selectClass}
                        aria-label={`Map ${field.label}`}
                      >
                        <option value="">— Not mapped —</option>
                        {sheet.headers.map((header, index) => {
                          const taken = usedColumns.has(index) && selectedIndex !== index
                          const label = header.trim() || `Column ${index + 1}`
                          return (
                            <option key={index} value={index} disabled={taken}>
                              {label}
                              {taken ? ' (already used)' : ''}
                            </option>
                          )
                        })}
                      </select>
                    </div>
                  )
                })}
              </div>
            </div>

            {mapping.name === null ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">Name column mapping is required.</p>
            ) : null}

            {mappingError ? (
              <p
                className={`rounded-md border px-3 py-2 text-sm ${
                  mappingError.includes('will be skipped')
                    ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {mappingError}
              </p>
            ) : null}

            {importError ? (
              <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
                {importError}
              </p>
            ) : null}

            {submitting ? (
              <div className="flex items-center gap-2 rounded-md border border-sky-300 bg-sky-100 px-3 py-2 text-sm font-medium text-sky-950 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-100">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-700 dark:text-sky-200" aria-hidden />
                <span>
                  Importing
                  {importProgress
                    ? ` ${importProgress.done.toLocaleString()} / ${importProgress.total.toLocaleString()} items…`
                    : '…'}
                </span>
              </div>
            ) : null}

            <p className="text-sm text-gray-600 dark:text-gray-300">
              Ready to import <strong className="text-gray-900 dark:text-white">{preview.rows.length}</strong>{' '}
              {preview.rows.length === 1 ? 'item' : 'items'}. Matching <strong>SKU</strong> rows update existing stock;
              new SKUs are created.
            </p>
          </div>
        </FormModalBody>
        <FormModalFooter>
          <button type="button" disabled={submitting} onClick={onClose} className={formModalSecondaryButtonClass}>
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting || mapping.name === null || preview.rows.length === 0}
            onClick={handleConfirm}
            className={formModalPrimaryButtonClass}
          >
            {submitting ? 'Importing…' : `Import ${preview.rows.length}`}
          </button>
        </FormModalFooter>
      </div>
    </div>
  )
}

type PosStockImportFieldKey = (typeof POS_STOCK_IMPORT_FIELDS)[number]['key']
