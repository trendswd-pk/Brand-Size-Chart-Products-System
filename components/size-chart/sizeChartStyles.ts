/** Shared dark-theme table styles for Size Chart list + entry form. */

import { formModalOverlayClass, formModalPanelClass } from '@/components/FormModal'

/** Full viewport-height modal — only for Size Chart add/edit form */
export const sizeChartFormOverlayClass = `${formModalOverlayClass} sm:p-4`

export const sizeChartFormPanelClass = `${formModalPanelClass} max-w-6xl h-[92dvh] sm:h-[90vh] sm:my-2`

export const sizeChartFormBodyClass = 'flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto'

export const sizeChartGarmentDropdownClass =
  'absolute left-0 right-0 z-20 mt-1 max-h-[min(36rem,calc(92dvh-11rem))] overflow-y-auto rounded-md border border-gray-200 bg-white py-2 shadow-lg dark:border-gray-500 dark:bg-gray-700'

export const sizeChartTabListClass =
  'flex shrink-0 gap-1 overflow-x-auto border-b border-gray-200 dark:border-gray-600'

const sizeChartTabButtonBaseClass =
  'shrink-0 rounded-t-md border border-b-0 px-4 py-2.5 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1 dark:focus:ring-offset-gray-800'

export function sizeChartTabButtonClass(active: boolean): string {
  return active
    ? `${sizeChartTabButtonBaseClass} border-primary-600 bg-primary-50 text-primary-800 dark:border-primary-500 dark:bg-primary-900/40 dark:text-primary-100`
    : `${sizeChartTabButtonBaseClass} border-transparent bg-transparent text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-700/50 dark:hover:text-gray-100`
}

export const sizeChartTabPanelClass = 'min-h-0 flex-1 overflow-y-auto pt-4'

export const sizeChartCardClass =
  'rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800'

/** COD Shipments–style list table shell on Women/Kids size chart pages */
export const sizeChartListTableWrapperClass =
  'lg:rounded-xl lg:border lg:border-gray-100 lg:bg-white lg:shadow-md lg:dark:border-gray-700 lg:dark:bg-gray-800 lg:overflow-hidden'

export const sizeChartListTableScrollClass = 'max-h-[min(70vh,56rem)] overflow-auto'

export const SIZE_CHART_TABLE_PAGE_SIZE_OPTIONS = [25, 50] as const
export const DEFAULT_SIZE_CHART_PAGE_SIZE = 50

export const SIZE_CHART_STICKY_ARTICLE_WIDTH_PX = 140
export const SIZE_CHART_STICKY_ACTION_WIDTH_PX = 110

export const sizeChartListPaginationBarClass =
  'mt-4 lg:mt-0 flex flex-col sm:flex-row items-center justify-between gap-4 py-4 px-4 rounded-xl border border-gray-100 bg-white shadow-md dark:border-gray-700 dark:bg-gray-800 lg:rounded-none lg:border-0 lg:border-t lg:border-gray-200 lg:dark:border-gray-700 lg:shadow-none lg:bg-transparent lg:dark:bg-transparent'

export const sizeChartTableShellClass =
  'overflow-x-auto rounded-lg border border-gray-200 bg-white dark:border-gray-600 dark:bg-gray-800'

export const sizeChartTableClass = 'min-w-full border-collapse text-sm'

export const sizeChartTheadRowClass = 'bg-gray-50 dark:bg-gray-700'

export const sizeChartThClass =
  'border-b border-gray-200 px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-gray-600 dark:border-gray-600 dark:text-gray-200'

export const sizeChartStickyThClass =
  'sticky left-0 z-10 min-w-[10rem] border-b border-r border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-200'

export function sizeChartBodyRowClass(rowIdx: number): string {
  return rowIdx % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-700/55'
}

export function sizeChartStickyMeasureClass(rowIdx: number): string {
  const bg = rowIdx % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50 dark:bg-gray-700/55'
  return `sticky left-0 z-10 border-r border-gray-200 px-3 py-2 text-left text-xs font-medium text-gray-800 dark:border-gray-600 dark:text-gray-100 ${bg}`
}

export const sizeChartListTheadClass =
  'border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-600 dark:border-gray-700 dark:bg-gray-700 dark:text-gray-200'

export const sizeChartListTbodyClass = 'divide-y divide-gray-200 bg-white dark:divide-gray-600 dark:bg-gray-800'

export const sizeChartListRowClass =
  'border-b border-gray-100 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-700/50'

export const sizeChartInputClass =
  'w-full min-w-[4.5rem] px-2 py-1.5 text-center text-sm bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md text-gray-900 dark:text-gray-100 placeholder:text-gray-400 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

export const sizeChartInputErrorClass =
  'border-red-500 bg-red-50 text-red-900 ring-2 ring-red-500/30 focus:border-red-500 focus:ring-red-500/40 dark:border-red-500 dark:bg-red-950/30 dark:text-red-100 dark:focus:border-red-400 dark:focus:ring-red-500/40'

export const sizeChartFieldInputClass =
  'box-border h-10 w-full max-w-md px-3 py-2 bg-white dark:bg-gray-600 border border-gray-300 dark:border-gray-500 rounded-md text-sm leading-5 text-gray-900 dark:text-gray-100 uppercase placeholder:normal-case placeholder:text-gray-400 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500'

export const sizeChartCheckboxClass =
  'h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500 dark:border-gray-500 dark:bg-gray-600 dark:checked:bg-primary-500'

export const sizeChartSizeBadgeClass =
  'inline-flex rounded-md border border-primary-200 bg-primary-50 px-2.5 py-1 text-sm font-semibold uppercase tracking-wide text-primary-800 dark:border-primary-700 dark:bg-primary-900/50 dark:text-primary-100'

/** List page toolbar — search + Add share the same 40px control height */
export const sizeChartToolbarRowClass =
  'flex w-full items-center justify-end gap-2 sm:w-auto'

export const sizeChartToolbarSearchClass =
  'box-border h-10 min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 dark:placeholder:text-gray-500 sm:min-w-[200px] sm:max-w-[280px] sm:flex-none'

export const sizeChartToolbarStatusClass =
  'box-border h-10 shrink-0 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100 sm:min-w-[160px]'

export const sizeChartToolbarAddButtonClass =
  'inline-flex box-border h-10 w-10 shrink-0 items-center justify-center rounded-md border border-transparent bg-primary-600 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 disabled:opacity-50 dark:focus:ring-offset-gray-900 sm:w-auto sm:gap-1.5 sm:px-4'

const sizeChartFormFooterButtonBaseClass =
  'inline-flex box-border h-10 shrink-0 items-center justify-center rounded-md px-4 text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-white/50 disabled:cursor-not-allowed disabled:opacity-50'

export const sizeChartFormFooterActionsClass = 'items-center justify-end'

export const sizeChartFormFooterSecondaryButtonClass =
  `${sizeChartFormFooterButtonBaseClass} border border-white/30 bg-white/15 text-white hover:bg-white/25`

export const sizeChartFormFooterPrimaryButtonClass =
  `${sizeChartFormFooterButtonBaseClass} bg-white text-primary-700 hover:bg-primary-50`
