/** POS Brand map for Products Details Item Codes. Keys are lowercase item codes. */
export async function fetchProductPosBrandsByItemCode(
  itemCodes: string[]
): Promise<Record<string, string>> {
  const names = [...new Set(itemCodes.map((code) => String(code ?? '').trim()).filter(Boolean))]
  if (names.length === 0) return {}

  const res = await fetch('/api/products/pos-brands', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names }),
  })
  const payload = (await res.json().catch(() => ({}))) as {
    brands?: Record<string, string>
    error?: string
  }
  if (!res.ok || !payload.brands || typeof payload.brands !== 'object') {
    throw new Error(payload.error || 'Failed to load product Brands.')
  }
  return payload.brands
}

export function productPosBrandForItemCode(
  itemCode: string,
  brandsByItemCode: Record<string, string>
): string {
  const key = String(itemCode ?? '').trim().toLowerCase()
  if (!key) return ''
  return String(brandsByItemCode[key] ?? '').trim()
}
