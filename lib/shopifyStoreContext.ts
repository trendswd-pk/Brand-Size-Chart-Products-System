import { AsyncLocalStorage } from 'node:async_hooks'

type ShopifyStoreContextValue = {
  domain: string
}

const shopifyStoreContext = new AsyncLocalStorage<ShopifyStoreContextValue>()

export function getShopifyStoreContextDomain(): string | undefined {
  return shopifyStoreContext.getStore()?.domain
}

export function runWithShopifyStoreDomain<T>(domain: string, fn: () => Promise<T>): Promise<T> {
  return shopifyStoreContext.run({ domain }, fn)
}
