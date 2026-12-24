import { laamBrandFromKey, laamDummyImageUrlList, laamDummyImageUrls } from '@/lib/laam/catalog'
import { formatLaamImageField } from '@/lib/laam/formValidation'
import type { LaamBrandKey } from '@/lib/laam/types'
import { productToShopifyHandle } from '@/lib/productShopifyExport'
import { resolveStoreForPosBrand } from '@/lib/shopifyBrandMatch'
import {
  fetchShopifyProductImagesByHandle,
  fetchShopifyProductImagesByItemCode,
  type ShopifyProductImage,
} from '@/lib/shopifyProducts'
import { runWithShopifyStoreDomain } from '@/lib/shopifyStoreContext'
import { listShopifyStoresServer } from '@/lib/shopifyStoresServer'

export type LaamReviewImage = ShopifyProductImage

export type LaamReviewImages = {
  source: 'shopify' | 'dummy'
  title: string
  handle: string
  items: LaamReviewImage[]
  value: string
}

function dummyReviewImages(brand: LaamBrandKey, title: string, handle: string): LaamReviewImages {
  const urls = laamDummyImageUrlList(brand)
  return {
    source: 'dummy',
    title,
    handle,
    items: urls.map((url, index) => ({
      url,
      title: `${laamBrandFromKey(brand).label} image ${index + 1}`,
    })),
    value: laamDummyImageUrls(brand),
  }
}

function padReviewImages(brand: LaamBrandKey, images: ShopifyProductImage[]): ShopifyProductImage[] {
  const next = [...images]
  const seen = new Set(next.map((image) => image.url.toLowerCase()))
  for (const url of laamDummyImageUrlList(brand)) {
    if (next.length >= 3) break
    if (seen.has(url.toLowerCase())) continue
    seen.add(url.toLowerCase())
    next.push({ url, title: `${laamBrandFromKey(brand).label} image ${next.length + 1}` })
  }
  return next
}

/** Use Shopify product images when the brand store has this handle. Otherwise keep 3 different dummy brand URLs. */
export async function resolveLaamReviewImages(input: {
  brand: LaamBrandKey
  title: string
  itemCode: string
}): Promise<LaamReviewImages> {
  const title = input.title.trim()
  const itemCode = input.itemCode.trim()
  const handle = productToShopifyHandle(title, itemCode)
  const fallback = dummyReviewImages(input.brand, title, handle)

  try {
    const stores = await listShopifyStoresServer()
    const store = resolveStoreForPosBrand(laamBrandFromKey(input.brand).label, stores)
    if (!store) return fallback

    const found = await runWithShopifyStoreDomain(store.domain, async () => {
      const byHandle = await fetchShopifyProductImagesByHandle(handle)
      if (byHandle?.images.length) return byHandle
      return fetchShopifyProductImagesByItemCode(itemCode)
    })
    if (!found?.images.length) return fallback

    const items = padReviewImages(input.brand, found.images)
    return {
      source: 'shopify',
      title: found.title || title,
      handle: found.handle || handle,
      items,
      value: formatLaamImageField(items.map((image) => image.url).join('\n')),
    }
  } catch {
    return fallback
  }
}
