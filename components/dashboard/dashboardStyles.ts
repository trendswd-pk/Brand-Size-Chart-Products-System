/**
 * Shared Tailwind class strings for the Trends WD dashboard (dark surfaces, filters, cards).
 * Keeps dashboard UI consistent and avoids copy-paste drift.
 */

export const dashboardSelectClass =
  'px-3 py-1.5 min-w-[120px] rounded-md border border-gray-300 dark:border-gray-600 ' +
  'bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm ' +
  'focus:outline-none focus:ring-2 focus:ring-primary-500'

/** Stat cards that link to COD Shipments */
export const dashboardStatCardClass =
  'relative flex flex-col rounded-xl border p-6 shadow-lg transition-all ' +
  'bg-gray-800/90 border-gray-700/90 text-gray-100 ' +
  'hover:border-primary-600/50 hover:bg-gray-800 hover:shadow-xl hover:cursor-pointer ' +
  'focus-within:ring-2 focus-within:ring-primary-500/40 focus-within:ring-offset-2 focus-within:ring-offset-gray-900'

/** Business Insights city / courier widgets (flex column + stretch in row for equal-height siblings) */
export const dashboardInsightCardClass =
  'flex h-full min-h-0 w-full flex-col rounded-xl border border-gray-700/90 bg-gray-800/90 p-4 shadow-lg text-gray-100 sm:p-5'

/** Monthly revenue chart card shell */
export const dashboardChartSectionClass =
  'mt-10 rounded-xl border border-gray-700/90 bg-gray-800/90 p-6 shadow-lg text-gray-100'
