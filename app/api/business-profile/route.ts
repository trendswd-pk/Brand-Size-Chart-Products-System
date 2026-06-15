import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 60

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
}

type BusinessProfileRow = {
  id: number
  business_name: string
  logo_url: string
  updated_at: string
}

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE_HEADERS })
}

function serverError(message: string, status = 500) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE_HEADERS })
}

async function getSession(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return null
  return verifySession(token)
}

async function resolveUpdatedByUserId(userId: string): Promise<string | null> {
  try {
    const admin = getSupabaseAdmin()
    const { data, error } = await admin.from('app_users').select('id').eq('id', userId).maybeSingle()
    if (error || !data?.id) return null
    return String(data.id)
  } catch {
    return null
  }
}

export async function GET() {
  try {
    const admin = getSupabaseAdmin()
    const { data, error } = await admin
      .from('app_business_profile')
      .select('id, business_name, logo_url, updated_at')
      .eq('id', 1)
      .single()

    if (error) {
      return serverError(error.message)
    }

    const row = data as BusinessProfileRow
    return NextResponse.json(
      {
        businessName: row.business_name,
        logoUrl: row.logo_url,
        updatedAt: row.updated_at,
      },
      { headers: NO_STORE_HEADERS }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load business profile'
    return serverError(message)
  }
}

async function updateBusinessProfile(request: NextRequest) {
  const session = await getSession(request)
  if (!session) return unauthorized()
  if (session.role !== 'admin') {
    return NextResponse.json(
      { error: 'Only admin can update business profile.' },
      { status: 403, headers: NO_STORE_HEADERS }
    )
  }

  const body = (await request.json().catch(() => null)) as
    | { businessName?: string; logoUrl?: string }
    | null
  const businessName = String(body?.businessName ?? '').trim()
  const logoUrl = String(body?.logoUrl ?? '').trim()

  if (!businessName) {
    return NextResponse.json(
      { error: 'Business Name is required.' },
      { status: 400, headers: NO_STORE_HEADERS }
    )
  }

  try {
    const admin = getSupabaseAdmin()

    const { data: existing, error: readError } = await admin
      .from('app_business_profile')
      .select('logo_url')
      .eq('id', 1)
      .maybeSingle()

    if (readError) {
      return serverError(readError.message)
    }

    const finalLogoUrl = logoUrl || String(existing?.logo_url ?? '').trim()
    if (!finalLogoUrl) {
      return NextResponse.json(
        { error: 'Business Image/Logo URL is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }

    const updatedBy = await resolveUpdatedByUserId(session.userId)
    const fields = {
      business_name: businessName,
      logo_url: finalLogoUrl,
      updated_by: updatedBy,
    }

    if (existing) {
      const { error: updateError } = await admin.from('app_business_profile').update(fields).eq('id', 1)
      if (updateError) {
        return serverError(updateError.message)
      }
    } else {
      const { error: insertError } = await admin.from('app_business_profile').insert({ id: 1, ...fields })
      if (insertError) {
        return serverError(insertError.message)
      }
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update business profile'
    return serverError(message)
  }
}

export async function POST(request: NextRequest) {
  return updateBusinessProfile(request)
}

export async function PUT(request: NextRequest) {
  return updateBusinessProfile(request)
}
