import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { getLaamCatalog, laamExportOptionsPayload } from '@/lib/laam/catalog'
import {
  applyLaamFormOverrides,
  buildMappedLaamExport,
  parseLaamExportIds,
  parseLaamExportOptions,
} from '@/lib/laam/exportBuild'
import { buildLaamCsv, buildLaamWorkbook, laamExportFilename } from '@/lib/laam/exportFile'
import type { LaamBrandKey, LaamCategory } from '@/lib/laam/types'
import { attachmentContentDisposition } from '@/lib/productColorExport'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const runtime = 'nodejs'
export const maxDuration = 60

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

const PRODUCTS_DETAILS_PAGE_KEY = 'products-details'

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
}

function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE_HEADERS })
}

function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS })
}

async function getSession(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

async function canViewProductsDetails(userId: string, role: string): Promise<boolean> {
  if (role === 'admin') return true
  const { data } = await getSupabaseAdmin()
    .from('user_permissions')
    .select('can_view, can_edit')
    .eq('user_id', userId)
    .eq('page_key', PRODUCTS_DETAILS_PAGE_KEY)
    .maybeSingle()
  return Boolean(data?.can_view || data?.can_edit)
}

function parseOptionalText(value: unknown): string {
  return String(value ?? '').trim()
}

function isCategory(value: unknown): value is LaamCategory {
  return value === 'Women' || value === 'Kids'
}

function isBrand(value: unknown): value is LaamBrandKey {
  return value === 'shaposh' || value === 'subrang'
}

export async function GET(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canViewProductsDetails(session.userId, session.role))) return forbidden()

  const category = request.nextUrl.searchParams.get('category')
  const brand = request.nextUrl.searchParams.get('brand')
  if (!isCategory(category) || !isBrand(brand)) {
    return badRequest('Select Women or Kids and SHAPOSH or SUBRANG.')
  }
  return NextResponse.json(laamExportOptionsPayload(category, brand), { headers: NO_STORE_HEADERS })
}

export async function POST(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (!(await canViewProductsDetails(session.userId, session.role))) return forbidden()

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const ids = parseLaamExportIds(body)
  if (typeof ids === 'string') return badRequest(ids)

  const options = parseLaamExportOptions(body, true)
  if (typeof options === 'string') return badRequest(options)
  const colorFilter = parseOptionalText(body.color)

  try {
    const mapped = await buildMappedLaamExport(ids, options, colorFilter)
    if (mapped.rows.length === 0) {
      if (colorFilter) {
        return badRequest(`No variants found for color ${colorFilter}.`)
      }
      return badRequest(
        `No products matched ${options.category} and ${options.brand === 'shaposh' ? 'SHAPOSH' : 'SUBRANG'}.`
      )
    }

    let exportRows = mapped.rows
    if (body.fields || body.variants) {
      if (ids.length !== 1 || mapped.exportedProducts !== 1) {
        return badRequest('Laam form edits can be downloaded for one product at a time.')
      }
      const overridden = applyLaamFormOverrides(mapped.rows, body.fields, body.variants, options, body.colors)
      if (typeof overridden === 'string') return badRequest(overridden)
      exportRows = overridden
    }

    const catalog = getLaamCatalog(options.category)
    if (exportRows.length > catalog.maxRows) {
      return badRequest(`This file allows up to ${catalog.maxRows} variant rows. Export fewer products.`)
    }

    const filename = laamExportFilename(options, {
      productTitle: mapped.exportedTitles.length === 1 ? mapped.exportedTitles[0] : undefined,
      color: colorFilter || undefined,
    })
    const summaryHeaders = {
      ...NO_STORE_HEADERS,
      'Content-Disposition': attachmentContentDisposition(filename),
      'X-Laam-Exported-Products': String(mapped.exportedProducts),
      'X-Laam-Exported-Rows': String(exportRows.length),
      'X-Laam-Skipped-Category': String(mapped.skippedCategory),
      'X-Laam-Skipped-Brand': String(mapped.skippedBrand),
      'X-Laam-Skipped-Missing': String(mapped.skippedMissing),
    }

    if (options.format === 'csv') {
      return new NextResponse(buildLaamCsv(exportRows, options), {
        status: 200,
        headers: {
          ...summaryHeaders,
          'Content-Type': 'text/csv; charset=utf-8',
        },
      })
    }

    const workbook = await buildLaamWorkbook(exportRows, options)
    return new NextResponse(new Uint8Array(workbook), {
      status: 200,
      headers: {
        ...summaryHeaders,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not build the Laam file.'
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS })
  }
}
