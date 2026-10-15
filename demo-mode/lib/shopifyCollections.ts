export type ShopifyCollectionOption = {
  id: string
  handle: string
  title: string
}

const DEMO_COLLECTIONS: ShopifyCollectionOption[] = [
  { id: 'demo-col-1', handle: 'new-arrival', title: 'New Arrival' },
  { id: 'demo-col-2', handle: 'formal', title: 'Formal' },
  { id: 'demo-col-3', handle: 'frock', title: 'Frock' },
  { id: 'demo-col-4', handle: 'accessories', title: 'Accessories' },
  { id: 'demo-col-5', handle: 'kids-wear', title: 'Kids Wear' },
  { id: 'demo-col-6', handle: 'sale', title: 'Sale' },
]

/** Demo Mode: static collection list (no Shopify network). */
export async function fetchShopifyCollectionOptions(): Promise<ShopifyCollectionOption[]> {
  return [...DEMO_COLLECTIONS].sort((a, b) => a.title.localeCompare(b.title))
}
