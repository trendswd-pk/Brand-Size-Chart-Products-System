import { Suspense } from 'react'
import SizeChartListPage from '@/components/size-chart/SizeChartListPage'
import { SIZE_CHART_CATEGORY } from '@/lib/sizeCharts'

export default function WomenSizeChartPage() {
  return (
    <Suspense fallback={<div className="p-4 lg:p-8 text-gray-600 dark:text-gray-300">Loading…</div>}>
      <SizeChartListPage
        pageKey="women-size-chart"
        category={SIZE_CHART_CATEGORY.women}
        title="Women Size Chart"
        exportTitle="Women's Dress Size Chart"
        exportLayout="women"
      />
    </Suspense>
  )
}
