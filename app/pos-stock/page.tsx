import { Suspense } from 'react'
import PosStockPageClient from '@/components/pos-stock/PosStockPageClient'

export default function PosStockPage() {
  return (
    <Suspense fallback={<div className="p-4 text-gray-600 dark:text-gray-300 lg:p-8">Loading…</div>}>
      <PosStockPageClient />
    </Suspense>
  )
}
