export type ShopifyProductOption = {
  id: string
  title: string
  handle: string
  status: string
}

export type ShopifyProductWithCollections = ShopifyProductOption & {
  collection_handles: string[]
}

const DEMO_PRODUCTS: ShopifyProductWithCollections[] = [
  {
    id: 'gid://shopify/Product/demo-1',
    title: 'Embroidered Lawn Shirt',
    handle: 'embroidered-lawn-shirt',
    status: 'ACTIVE',
    collection_handles: ['formal', 'new-arrival'],
  },
  {
    id: 'gid://shopify/Product/demo-2',
    title: 'Printed Cambric Trouser',
    handle: 'printed-cambric-trouser',
    status: 'ACTIVE',
    collection_handles: ['bottoms', 'sale'],
  },
  {
    id: 'gid://shopify/Product/demo-3',
    title: 'Kids Cotton Frock',
    handle: 'kids-cotton-frock',
    status: 'ACTIVE',
    collection_handles: ['kids', 'frock'],
  },
  {
    id: 'gid://shopify/Product/demo-4',
    title: 'Linen Kurta Set',
    handle: 'linen-kurta-set',
    status: 'DRAFT',
    collection_handles: ['unstitched'],
  },
  {
    id: 'gid://shopify/Product/demo-5',
    title: 'Organza Dupatta',
    handle: 'organza-dupatta',
    status: 'ACTIVE',
    collection_handles: [],
  },
]

/** Demo Mode: static Shopify product list (no network). */
export async function fetchShopifyProductOptions(search = ''): Promise<ShopifyProductOption[]> {
  const q = search.trim().toLowerCase()
  const rows = DEMO_PRODUCTS.map(({ collection_handles: _c, ...row }) => row)
  if (!q) return rows
  return rows.filter(
    (row) =>
      row.title.toLowerCase().includes(q) ||
      row.handle.toLowerCase().includes(q) ||
      row.status.toLowerCase().includes(q)
  )
}

/** Demo Mode: search products that already have collections. */
export async function fetchShopifyProductsWithCollections(
  search = ''
): Promise<ShopifyProductWithCollections[]> {
  const q = search.trim().toLowerCase()
  if (!q) return []
  return DEMO_PRODUCTS.filter(
    (row) =>
      row.collection_handles.length > 0 &&
      (row.title.toLowerCase().includes(q) ||
        row.handle.toLowerCase().includes(q) ||
        row.collection_handles.some((handle) => handle.includes(q)))
  )
}
