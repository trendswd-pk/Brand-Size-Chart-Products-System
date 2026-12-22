export type ShopifyStoreRow = {
  id: string
  domain: string
  shop_name: string
  is_default: boolean
  last_verified_at: string | null
  created_at: string
  updated_at: string
  matchedBrands?: string[]
}

const STORAGE_KEY = 'demo-shopify-stores'

export function normalizeShopifyStoreDomain(raw: string): string {
  let value = String(raw ?? '').trim().toLowerCase()
  if (!value) return ''
  value = value.replace(/^https?:\/\//, '')
  value = value.replace(/\/.*$/, '')
  const storePathMatch = String(raw ?? '')
    .trim()
    .toLowerCase()
    .match(/admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/)
  if (storePathMatch) return `${storePathMatch[1]}.myshopify.com`
  if (/^[a-z0-9][a-z0-9-]*$/.test(value)) return `${value}.myshopify.com`
  return value
}

export function isValidShopifyStoreDomain(domain: string): boolean {
  return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)
}

function seedStores(): ShopifyStoreRow[] {
  const now = new Date().toISOString()
  return [
    {
      id: 'demo-store-main',
      domain: 'trends-wd-main.myshopify.com',
      shop_name: 'Trends WD Main',
      is_default: true,
      last_verified_at: now,
      created_at: now,
      updated_at: now,
    },
    {
      id: 'demo-store-outlet',
      domain: 'trends-wd-outlet.myshopify.com',
      shop_name: 'Trends WD Outlet',
      is_default: false,
      last_verified_at: now,
      created_at: now,
      updated_at: now,
    },
  ]
}

export function listDemoShopifyStores(): ShopifyStoreRow[] {
  if (typeof window === 'undefined') return seedStores()
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = seedStores()
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw) as ShopifyStoreRow[]
    return Array.isArray(parsed) ? parsed : seedStores()
  } catch {
    return seedStores()
  }
}

function saveDemoShopifyStores(stores: ShopifyStoreRow[]): ShopifyStoreRow[] {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stores))
  return stores
}

export function connectDemoShopifyStore(rawDomain: string): ShopifyStoreRow[] {
  const domain = normalizeShopifyStoreDomain(rawDomain)
  if (!isValidShopifyStoreDomain(domain)) {
    throw new Error('Enter a Shopify store domain such as your-store.myshopify.com.')
  }
  const stores = listDemoShopifyStores()
  if (stores.some((store) => store.domain === domain)) {
    throw new Error(`${domain} is already connected.`)
  }
  const now = new Date().toISOString()
  const next: ShopifyStoreRow = {
    id: `demo-store-${Date.now()}`,
    domain,
    shop_name: domain.replace('.myshopify.com', '').replace(/-/g, ' '),
    is_default: stores.length === 0,
    last_verified_at: now,
    created_at: now,
    updated_at: now,
  }
  return saveDemoShopifyStores([...stores, next])
}

export function setDefaultDemoShopifyStore(id: string): ShopifyStoreRow[] {
  const stores = listDemoShopifyStores().map((store) => ({
    ...store,
    is_default: store.id === id,
    updated_at: new Date().toISOString(),
  }))
  if (!stores.some((store) => store.id === id)) throw new Error('Store not found.')
  return saveDemoShopifyStores(stores)
}

export function reverifyDemoShopifyStore(id: string): ShopifyStoreRow[] {
  const stores = listDemoShopifyStores()
  if (!stores.some((store) => store.id === id)) throw new Error('Store not found.')
  const now = new Date().toISOString()
  return saveDemoShopifyStores(
    stores.map((store) => (store.id === id ? { ...store, last_verified_at: now, updated_at: now } : store))
  )
}

export function resetDemoShopifyStores(): ShopifyStoreRow[] {
  if (typeof window === 'undefined') return seedStores()
  return saveDemoShopifyStores(seedStores())
}

export function disconnectDemoShopifyStore(id: string): ShopifyStoreRow[] {
  const stores = listDemoShopifyStores()
  const current = stores.find((store) => store.id === id)
  if (!current) throw new Error('Store not found.')
  let next = stores.filter((store) => store.id !== id)
  if (current.is_default && next[0]) {
    next = next.map((store, index) => ({ ...store, is_default: index === 0 }))
  }
  return saveDemoShopifyStores(next)
}
