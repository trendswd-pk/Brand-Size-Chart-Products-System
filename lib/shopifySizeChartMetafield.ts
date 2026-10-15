import {
  assertShopifyScope,
  clearShopifyOAuthTokenCache,
  getShopifyAccessToken,
} from '@/lib/shopify'

const SHOPIFY_API_VERSION = '2024-10'

/** Custom product metafield for the linked size chart image (Shopify Admin definition). */
export const SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD = {
  namespace: 'custom',
  key: 'products_size_chart',
  type: 'file_reference',
} as const

const STAGED_UPLOADS_CREATE = `
  mutation StagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters {
          name
          value
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`

const FILE_CREATE = `
  mutation FileCreate($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        id
        fileStatus
        ... on MediaImage {
          id
          image {
            url
          }
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`

const FILE_STATUS_QUERY = `
  query FileStatus($id: ID!) {
    node(id: $id) {
      ... on File {
        id
        fileStatus
        ... on MediaImage {
          image {
            url
          }
        }
      }
    }
  }
`

const METAFIELDS_SET = `
  mutation MetafieldsSet($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
      }
      userErrors {
        field
        message
        code
      }
    }
  }
`

type StagedUploadsCreateResponse = {
  stagedUploadsCreate?: {
    stagedTargets?: Array<{
      url?: string | null
      resourceUrl?: string | null
      parameters?: Array<{ name?: string | null; value?: string | null }> | null
    } | null> | null
    userErrors?: Array<{ field?: string[] | null; message?: string | null }> | null
  }
}

type FileCreateResponse = {
  fileCreate?: {
    files?: Array<{
      id?: string | null
      fileStatus?: string | null
      image?: { url?: string | null } | null
    } | null> | null
    userErrors?: Array<{ field?: string[] | null; message?: string | null }> | null
  }
}

type FileStatusResponse = {
  node?: {
    id?: string | null
    fileStatus?: string | null
    image?: { url?: string | null } | null
  } | null
}

type MetafieldsSetResponse = {
  metafieldsSet?: {
    metafields?: Array<{ id?: string | null; namespace?: string | null; key?: string | null }> | null
    userErrors?: Array<{ field?: string[] | null; message?: string | null; code?: string | null }> | null
  }
}

export type ShopifySizeChartImageInput = {
  /** Raw base64 PNG (no data-URL prefix). */
  base64: string
  filename?: string
  alt?: string
}

export type ShopifySizeChartMetafieldResult = {
  fileId: string
  imageUrl: string | null
}

function getShopifyStoreDomain(): string {
  const store = process.env.SHOPIFY_STORE_DOMAIN?.trim()
  if (!store) throw new Error('SHOPIFY_STORE_DOMAIN is not configured.')
  return store.replace(/^https?:\/\//, '').replace(/\/$/, '')
}

async function runShopifyGraphql<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const store = getShopifyStoreDomain()
  const token = await getShopifyAccessToken()
  const res = await fetch(`https://${store}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  })

  const payload = (await res.json().catch(() => ({}))) as {
    data?: T
    errors?: Array<{ message?: string }>
  }

  if (!res.ok) {
    throw new Error(`Shopify API error (${res.status}).`)
  }

  if (payload.errors?.length) {
    const message =
      payload.errors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify GraphQL error.'
    throw new Error(mapSizeChartShopifyAccessError(message))
  }

  if (!payload.data) {
    throw new Error('Shopify GraphQL returned no data.')
  }

  return payload.data
}

function isShopifyFilesAccessDenied(message: string): boolean {
  return /stagedUploadsCreate|fileCreate|write_files/i.test(message) && /access denied|ACCESS_DENIED/i.test(message)
}

function mapSizeChartShopifyAccessError(message: string): string {
  if (isShopifyFilesAccessDenied(message)) {
    return (
      'Shopify denied size chart file upload (stagedUploadsCreate / write_files). ' +
      'This is a server Shopify permission issue — not browser cache or product timing. ' +
      'Localhost and live each use their own SHOPIFY_CLIENT_ID env. ' +
      'On the live host: enable write_files for that app, reinstall/reauthorize on the store, redeploy/restart, then try again.'
    )
  }
  return message
}

function sanitizeFilename(raw: string | undefined): string {
  const safe = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!safe) return 'size-chart.png'
  return safe.toLowerCase().endsWith('.png') ? safe : `${safe}.png`
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitUntilFileReady(fileId: string): Promise<string | null> {
  const started = Date.now()
  const timeoutMs = 45_000

  while (Date.now() - started < timeoutMs) {
    const data = await runShopifyGraphql<FileStatusResponse>(FILE_STATUS_QUERY, { id: fileId })
    const status = String(data.node?.fileStatus ?? '').toUpperCase()
    if (status === 'READY') return data.node?.image?.url ?? null
    if (status === 'FAILED') {
      throw new Error('Shopify failed to process the size chart image.')
    }
    await sleep(700)
  }

  throw new Error('Timed out waiting for Shopify to finish processing the size chart image.')
}

type StagedUploadTarget = {
  url: string
  resourceUrl: string
  parameters?: Array<{ name?: string | null; value?: string | null }> | null
}

async function createStagedUploadTarget(filename: string, byteLength: number): Promise<StagedUploadTarget> {
  const stagedData = await runShopifyGraphql<StagedUploadsCreateResponse>(STAGED_UPLOADS_CREATE, {
    input: [
      {
        filename,
        mimeType: 'image/png',
        httpMethod: 'POST',
        resource: 'FILE',
        fileSize: String(byteLength),
      },
    ],
  })

  const stagedErrors = stagedData.stagedUploadsCreate?.userErrors ?? []
  if (stagedErrors.length > 0) {
    throw new Error(
      stagedErrors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify staged upload failed.'
    )
  }

  const target = stagedData.stagedUploadsCreate?.stagedTargets?.[0]
  if (!target?.url || !target.resourceUrl) {
    throw new Error('Shopify staged upload returned no upload target.')
  }
  return {
    url: target.url,
    resourceUrl: target.resourceUrl,
    parameters: target.parameters,
  }
}

async function uploadSizeChartPngToShopifyFiles(
  input: ShopifySizeChartImageInput
): Promise<ShopifySizeChartMetafieldResult> {
  const filename = sanitizeFilename(input.filename)
  const buffer = Buffer.from(input.base64, 'base64')
  if (buffer.byteLength < 32) {
    throw new Error('Size chart image payload is empty or invalid.')
  }

  let target: StagedUploadTarget
  try {
    target = await createStagedUploadTarget(filename, buffer.byteLength)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    // Stale client-credentials token often lacks newly added scopes (write_files).
    if (isShopifyFilesAccessDenied(message)) {
      clearShopifyOAuthTokenCache()
      target = await createStagedUploadTarget(filename, buffer.byteLength)
    } else {
      throw err
    }
  }

  const form = new FormData()
  for (const param of target.parameters ?? []) {
    if (!param?.name) continue
    form.append(param.name, param.value ?? '')
  }
  form.append('file', new Blob([buffer], { type: 'image/png' }), filename)

  const uploadRes = await fetch(target.url, { method: 'POST', body: form })
  if (!uploadRes.ok) {
    throw new Error(`Failed to upload size chart image to Shopify storage (${uploadRes.status}).`)
  }

  const fileData = await runShopifyGraphql<FileCreateResponse>(FILE_CREATE, {
    files: [
      {
        alt: input.alt?.trim() || 'Product size chart',
        contentType: 'IMAGE',
        originalSource: target.resourceUrl,
      },
    ],
  })

  const fileErrors = fileData.fileCreate?.userErrors ?? []
  if (fileErrors.length > 0) {
    throw new Error(fileErrors.map((entry) => entry.message).filter(Boolean).join(' ') || 'Shopify file create failed.')
  }

  const file = fileData.fileCreate?.files?.[0]
  const fileId = file?.id
  if (!fileId) throw new Error('Shopify file create returned no file id.')

  const readyImageUrl = await waitUntilFileReady(fileId)

  return {
    fileId,
    imageUrl: readyImageUrl || file.image?.url || null,
  }
}

async function setProductSizeChartMetafield(
  productId: string,
  uploaded: ShopifySizeChartMetafieldResult
): Promise<void> {
  const setFileReference = await runShopifyGraphql<MetafieldsSetResponse>(METAFIELDS_SET, {
    metafields: [
      {
        ownerId: productId,
        namespace: SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD.namespace,
        key: SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD.key,
        type: SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD.type,
        value: uploaded.fileId,
      },
    ],
  })

  const fileRefErrors = setFileReference.metafieldsSet?.userErrors ?? []
  if (!fileRefErrors.length && setFileReference.metafieldsSet?.metafields?.length) {
    return
  }

  // Fallback for stores that defined the metafield as URL instead of File.
  if (uploaded.imageUrl) {
    const setUrl = await runShopifyGraphql<MetafieldsSetResponse>(METAFIELDS_SET, {
      metafields: [
        {
          ownerId: productId,
          namespace: SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD.namespace,
          key: SHOPIFY_PRODUCT_SIZE_CHART_METAFIELD.key,
          type: 'url',
          value: uploaded.imageUrl,
        },
      ],
    })
    const urlErrors = setUrl.metafieldsSet?.userErrors ?? []
    if (!urlErrors.length && setUrl.metafieldsSet?.metafields?.length) {
      return
    }
    throw new Error(
      [...fileRefErrors, ...urlErrors].map((entry) => entry.message).filter(Boolean).join(' ') ||
        'Failed to set custom.products_size_chart metafield.'
    )
  }

  throw new Error(
    fileRefErrors.map((entry) => entry.message).filter(Boolean).join(' ') ||
      'Failed to set custom.products_size_chart metafield.'
  )
}

export async function attachSizeChartImageMetafield(options: {
  productId: string
  image: ShopifySizeChartImageInput
}): Promise<ShopifySizeChartMetafieldResult> {
  await assertShopifyScope('write_files')
  const uploaded = await uploadSizeChartPngToShopifyFiles(options.image)
  await setProductSizeChartMetafield(options.productId, uploaded)
  return uploaded
}

export type AttachSizeChartToProductsResult = ShopifySizeChartMetafieldResult & {
  updatedProductIds: string[]
  failed: Array<{ productId: string; error: string }>
}

/** Upload the size chart PNG once, then set `custom.products_size_chart` on each Shopify product. */
export async function attachSizeChartImageMetafieldToProducts(options: {
  productIds: string[]
  image: ShopifySizeChartImageInput
}): Promise<AttachSizeChartToProductsResult> {
  const uniqueIds = [
    ...new Set(
      options.productIds
        .map((id) => String(id ?? '').trim())
        .filter((id) => id.startsWith('gid://shopify/Product/'))
    ),
  ]
  if (!uniqueIds.length) {
    throw new Error('Select at least one Shopify product.')
  }

  await assertShopifyScope('write_files')
  const uploaded = await uploadSizeChartPngToShopifyFiles(options.image)
  const updatedProductIds: string[] = []
  const failed: Array<{ productId: string; error: string }> = []

  const concurrency = 5
  for (let i = 0; i < uniqueIds.length; i += concurrency) {
    const batch = uniqueIds.slice(i, i + concurrency)
    const results = await Promise.allSettled(
      batch.map(async (productId) => {
        await setProductSizeChartMetafield(productId, uploaded)
        return productId
      })
    )
    for (let j = 0; j < results.length; j++) {
      const result = results[j]
      const productId = batch[j]
      if (result.status === 'fulfilled') {
        updatedProductIds.push(result.value)
      } else {
        failed.push({
          productId,
          error: result.reason instanceof Error ? result.reason.message : 'Failed to update product.',
        })
      }
    }
  }

  if (!updatedProductIds.length) {
    throw new Error(
      failed.map((entry) => entry.error).filter(Boolean).join(' ') ||
        'Failed to update size chart on any selected Shopify product.'
    )
  }

  return {
    ...uploaded,
    updatedProductIds,
    failed,
  }
}
