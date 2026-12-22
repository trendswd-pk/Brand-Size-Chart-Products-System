import { getSupabaseAdmin } from '@/lib/supabase-server'
import { getShopifyStoreContextDomain } from '@/lib/shopifyStoreContext'
import {
  envShopifyStoreDomainFallback,
  isValidShopifyStoreDomain,
  normalizeShopifyStoreDomain,
  setCachedDefaultShopifyStoreDomain,
  type ShopifyStoreRow,
} from '@/lib/shopifyStores'

const SHOPIFY_API_VERSION = '2024-10'

const STORE_COLUMNS =
  'id, domain, shop_name, is_default, last_verified_at, created_at, updated_at'

function mapStore(row: Record<string, unknown>): ShopifyStoreRow {
  return {
    id: String(row.id),
    domain: String(row.domain ?? ''),
    shop_name: String(row.shop_name ?? ''),
    is_default: !!row.is_default,
    last_verified_at: row.last_verified_at ? String(row.last_verified_at) : null,
    created_at: String(row.created_at ?? ''),
    updated_at: String(row.updated_at ?? ''),
  }
}

function isMissingTableError(error: { message?: string; code?: string } | null): boolean {
  const message = String(error?.message ?? '').toLowerCase()
  return error?.code === '42P01' || message.includes('shopify_stores') || message.includes('does not exist')
}

export async function listShopifyStoresServer(): Promise<ShopifyStoreRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('shopify_stores')
    .select(STORE_COLUMNS)
    .order('is_default', { ascending: false })
    .order('shop_name', { ascending: true })
    .order('domain', { ascending: true })

  if (error) {
    if (isMissingTableError(error)) {
      throw new Error(
        'Shopify stores table is missing. Run database/migrations/2026-12-22-shopify-stores.sql in Supabase SQL Editor.'
      )
    }
    throw new Error(error.message)
  }

  return (data ?? []).map((row) => mapStore(row as Record<string, unknown>))
}

export async function getShopifyStoreByIdServer(id: string): Promise<ShopifyStoreRow> {
  const stores = await listShopifyStoresServer()
  const store = stores.find((row) => row.id === id)
  if (!store) throw new Error('Selected Shopify store is not connected.')
  return store
}

export async function resolveShopifyStoreDomain(): Promise<string> {
  const selected = getShopifyStoreContextDomain()
  if (selected) return selected

  try {
    const stores = await listShopifyStoresServer()
    const preferred = stores.find((store) => store.is_default) ?? stores[0]
    if (preferred?.domain) {
      setCachedDefaultShopifyStoreDomain(preferred.domain)
      return preferred.domain
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (!message.includes('table is missing')) {
      throw error
    }
  }

  const envDomain = envShopifyStoreDomainFallback()
  if (envDomain) {
    setCachedDefaultShopifyStoreDomain(envDomain)
    return envDomain
  }

  throw new Error('No Shopify store is connected. Open Settings → Shopify Stores and connect a store domain.')
}

async function requestStoreAccessToken(domain: string): Promise<{ token: string; scopes: string[] }> {
  const clientId = process.env.SHOPIFY_CLIENT_ID?.trim()
  const clientSecret = process.env.SHOPIFY_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) {
    throw new Error(
      'Shopify app credentials missing. Set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET in .env.local / hosting env.'
    )
  }

  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    }),
  })

  const payload = (await res.json().catch(() => ({}))) as {
    access_token?: string
    scope?: string
    error?: string
    error_description?: string
  }

  if (!res.ok || !payload.access_token) {
    const detail = payload.error_description || payload.error || `HTTP ${res.status}`
    throw new Error(
      `This app is not installed on ${domain}, or the store domain is wrong. Shopify said: ${detail}`
    )
  }

  const scopes = String(payload.scope ?? '')
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  return { token: payload.access_token, scopes }
}

async function fetchShopProfile(
  domain: string,
  token: string
): Promise<{ name: string; myshopifyDomain: string }> {
  const res = await fetch(`https://${domain}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({
      query: `{ shop { name myshopifyDomain } }`,
    }),
  })

  const payload = (await res.json().catch(() => ({}))) as {
    data?: { shop?: { name?: string; myshopifyDomain?: string } }
    errors?: Array<{ message?: string }>
  }

  if (!res.ok) {
    throw new Error(`Could not read shop details from ${domain} (${res.status}).`)
  }
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.')
  }

  const name = String(payload.data?.shop?.name ?? '').trim()
  const myshopifyDomain = normalizeShopifyStoreDomain(String(payload.data?.shop?.myshopifyDomain ?? domain))
  return { name: name || domain, myshopifyDomain: myshopifyDomain || domain }
}

export async function verifyShopifyStoreInstall(rawDomain: string): Promise<{
  domain: string
  shopName: string
}> {
  const domain = normalizeShopifyStoreDomain(rawDomain)
  if (!isValidShopifyStoreDomain(domain)) {
    throw new Error('Enter a Shopify store domain such as your-store.myshopify.com.')
  }

  const { token } = await requestStoreAccessToken(domain)
  const shop = await fetchShopProfile(domain, token)
  return { domain: shop.myshopifyDomain || domain, shopName: shop.name }
}

export async function connectShopifyStoreServer(rawDomain: string): Promise<ShopifyStoreRow> {
  const verified = await verifyShopifyStoreInstall(rawDomain)
  const existing = await listShopifyStoresServer()
  const duplicate = existing.find((store) => store.domain === verified.domain)
  if (duplicate) {
    throw new Error(`${verified.domain} is already connected.`)
  }

  const { data, error } = await getSupabaseAdmin()
    .from('shopify_stores')
    .insert({
      domain: verified.domain,
      shop_name: verified.shopName,
      is_default: existing.length === 0,
      last_verified_at: new Date().toISOString(),
    })
    .select(STORE_COLUMNS)
    .single()

  if (error) throw new Error(error.message)
  const row = mapStore(data as Record<string, unknown>)
  if (row.is_default) setCachedDefaultShopifyStoreDomain(row.domain)
  return row
}

export async function reverifyShopifyStoreServer(id: string): Promise<ShopifyStoreRow> {
  const stores = await listShopifyStoresServer()
  const current = stores.find((store) => store.id === id)
  if (!current) throw new Error('Store not found.')

  const verified = await verifyShopifyStoreInstall(current.domain)
  const { data, error } = await getSupabaseAdmin()
    .from('shopify_stores')
    .update({
      domain: verified.domain,
      shop_name: verified.shopName,
      last_verified_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select(STORE_COLUMNS)
    .single()

  if (error) throw new Error(error.message)
  return mapStore(data as Record<string, unknown>)
}

export async function setDefaultShopifyStoreServer(id: string): Promise<ShopifyStoreRow> {
  const admin = getSupabaseAdmin()
  const stores = await listShopifyStoresServer()
  const current = stores.find((store) => store.id === id)
  if (!current) throw new Error('Store not found.')

  const { error: clearError } = await admin.from('shopify_stores').update({ is_default: false }).eq('is_default', true)
  if (clearError) throw new Error(clearError.message)

  const { data, error } = await admin
    .from('shopify_stores')
    .update({ is_default: true })
    .eq('id', id)
    .select(STORE_COLUMNS)
    .single()

  if (error) throw new Error(error.message)
  const row = mapStore(data as Record<string, unknown>)
  setCachedDefaultShopifyStoreDomain(row.domain)
  return row
}

export async function disconnectShopifyStoreServer(id: string): Promise<void> {
  const stores = await listShopifyStoresServer()
  const current = stores.find((store) => store.id === id)
  if (!current) throw new Error('Store not found.')

  const { error } = await getSupabaseAdmin().from('shopify_stores').delete().eq('id', id)
  if (error) throw new Error(error.message)

  if (current.is_default) {
    const remaining = stores.filter((store) => store.id !== id)
    if (remaining[0]) {
      await setDefaultShopifyStoreServer(remaining[0].id)
    } else {
      setCachedDefaultShopifyStoreDomain(null)
    }
  }
}
