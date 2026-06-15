import { Suspense } from 'react'
import SizeChartListPage from '@/components/size-chart/SizeChartListPage'
import { SIZE_CHART_CATEGORY } from '@/lib/sizeCharts'

export default function KidsSizeChartPage() {
  return (
    <Suspense fallback={<div className="p-4 lg:p-8 text-gray-600 dark:text-gray-300">Loading…</div>}>
      <SizeChartListPage
        pageKey="kids-size-chart"
        category={SIZE_CHART_CATEGORY.kids}
        title="Kids Size Chart"
        exportTitle="Kids Dress Size Chart"
        exportLayout="kids"
      />
    </Suspense>
  )
}
