'use client'

import { ArrowDownAZ, ArrowUpAZ, ArrowDown01, ArrowUp10, ListFilter, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import {
  isPosStockNumericColumn,
  type PosStockColumnKey,
} from '@/lib/posStockTableColumns'

type PosStockColumnHeaderMenuProps = {
  columnKey: PosStockColumnKey
  columnLabel: string
  headerClassName: string
  headerStyle?: React.CSSProperties
  filterValue: string
  sortDirection: 'asc' | 'desc' | null
  isOpen: boolean
  menuPos: { top: number; left: number } | null
  onOpen: (event: React.MouseEvent<HTMLButtonElement>) => void
  onClose: () => void
  onFilterChange: (value: string) => void
  onSort: (direction: 'asc' | 'desc') => void
  onClear: () => void
}

const menuPanelClass =
  'fixed z-[101] w-60 rounded-lg border border-gray-200 bg-white p-3 shadow-lg dark:border-gray-600 dark:bg-gray-800'

const menuInputClass =
  'box-border h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100'

const menuActionClass =
  'flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700/50'

export default function PosStockColumnHeaderMenu({
  columnKey,
  columnLabel,
  headerClassName,
  headerStyle,
  filterValue,
  sortDirection,
  isOpen,
  menuPos,
  onOpen,
  onClose,
  onFilterChange,
  onSort,
  onClear,
}: PosStockColumnHeaderMenuProps) {
  const isNumeric = isPosStockNumericColumn(columnKey)
  const isActive = Boolean(filterValue.trim()) || sortDirection !== null

  return (
    <>
      <th className={headerClassName} style={headerStyle}>
        <div className="flex min-w-0 items-center gap-1">
          <span className="min-w-0 truncate">{columnLabel}</span>
          <button
            type="button"
            onClick={onOpen}
            className={`inline-flex shrink-0 rounded p-0.5 transition-colors hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/40 ${
              isActive ? 'bg-white/25 text-white' : 'text-white/80'
            }`}
            aria-label={`Filter and sort ${columnLabel}`}
            aria-expanded={isOpen}
            title={`Filter ${columnLabel}`}
          >
            <ListFilter className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </th>

      {typeof document !== 'undefined' &&
        isOpen &&
        menuPos &&
        createPortal(
          <>
            <div className="fixed inset-0 z-[100]" onClick={onClose} aria-hidden />
            <div
              className={menuPanelClass}
              style={{ left: menuPos.left, top: menuPos.top }}
              role="dialog"
              aria-label={`${columnLabel} filter`}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{columnLabel}</p>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                  aria-label={`Close ${columnLabel} filter`}
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>

              <input
                type="search"
                value={filterValue}
                onChange={(event) => onFilterChange(event.target.value)}
                placeholder="Search…"
                className={menuInputClass}
                autoFocus
              />

              <div className="mt-3 border-t border-gray-200 pt-2 dark:border-gray-600">
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  Sort
                </p>
                <button
                  type="button"
                  onClick={() => onSort('asc')}
                  className={`${menuActionClass}${sortDirection === 'asc' ? ' bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300' : ''}`}
                >
                  {isNumeric ? <ArrowUp10 className="h-4 w-4 shrink-0" aria-hidden /> : <ArrowUpAZ className="h-4 w-4 shrink-0" aria-hidden />}
                  {isNumeric ? 'Low to high' : 'A to Z'}
                </button>
                <button
                  type="button"
                  onClick={() => onSort('desc')}
                  className={`${menuActionClass}${sortDirection === 'desc' ? ' bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300' : ''}`}
                >
                  {isNumeric ? <ArrowDown01 className="h-4 w-4 shrink-0" aria-hidden /> : <ArrowDownAZ className="h-4 w-4 shrink-0" aria-hidden />}
                  {isNumeric ? 'High to low' : 'Z to A'}
                </button>
              </div>

              {isActive ? (
                <button
                  type="button"
                  onClick={onClear}
                  className="mt-3 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700/50"
                >
                  Clear filter
                </button>
              ) : null}
            </div>
          </>,
          document.body
        )}
    </>
  )
}
