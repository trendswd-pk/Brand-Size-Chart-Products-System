export type ShopifyProductOption = {
  id: string
  title: string
  handle: string
  status: string
}

const DEMO_PRODUCTS: ShopifyProductOption[] = [
  {
    id: 'gid://shopify/Product/demo-1',
    title: 'Embroidered Lawn Shirt',
    handle: 'embroidered-lawn-shirt',
    status: 'ACTIVE',
  },
  {
    id: 'gid://shopify/Product/demo-2',
    title: 'Printed Cambric Trouser',
    handle: 'printed-cambric-trouser',
    status: 'ACTIVE',
  },
  {
    id: 'gid://shopify/Product/demo-3',
    title: 'Kids Cotton Frock',
    handle: 'kids-cotton-frock',
    status: 'ACTIVE',
  },
  {
    id: 'gid://shopify/Product/demo-4',
    title: 'Linen Kurta Set',
    handle: 'linen-kurta-set',
    status: 'DRAFT',
  },
  {
    id: 'gid://shopify/Product/demo-5',
    title: 'Organza Dupatta',
    handle: 'organza-dupatta',
    status: 'ACTIVE',
  },
]

/** Demo Mode: static Shopify product list (no network). */
export async function fetchShopifyProductOptions(search = ''): Promise<ShopifyProductOption[]> {
  const q = search.trim().toLowerCase()
  const rows = [...DEMO_PRODUCTS]
  if (!q) return rows
  return rows.filter(
    (row) =>
      row.title.toLowerCase().includes(q) ||
      row.handle.toLowerCase().includes(q) ||
      row.status.toLowerCase().includes(q)
  )
}
