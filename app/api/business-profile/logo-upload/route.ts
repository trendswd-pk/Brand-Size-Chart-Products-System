import { NextRequest, NextResponse } from 'next/server'
import { getCookieName, verifySession } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase-server'

export const maxDuration = 60

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp'])
const MAX_FILE_BYTES = 2 * 1024 * 1024
const BUCKET_NAME = 'branding-assets'

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function sanitizeFilePart(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '-')
}

export async function POST(request: NextRequest) {
  const token = request.cookies.get(getCookieName())?.value
  if (!token) return unauthorized()
  const session = await verifySession(token)
  if (!session) return unauthorized()
  if (session.role !== 'admin') {
    return NextResponse.json({ error: 'Only admin can upload logo.' }, { status: 403 })
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Image file is required.' }, { status: 400 })
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Only PNG, JPG, JPEG, WEBP allowed.' }, { status: 400 })
  }
  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: 'Image max size is 2MB.' }, { status: 400 })
  }

  const admin = getSupabaseAdmin()
  const buckets = await admin.storage.listBuckets()
  if (buckets.error) {
    return NextResponse.json({ error: buckets.error.message }, { status: 500 })
  }
  const exists = (buckets.data ?? []).some((b) => b.name === BUCKET_NAME)
  if (!exists) {
    const create = await admin.storage.createBucket(BUCKET_NAME, {
      public: true,
      fileSizeLimit: `${MAX_FILE_BYTES}`,
      allowedMimeTypes: Array.from(ALLOWED_TYPES),
    })
    if (create.error) {
      return NextResponse.json({ error: create.error.message }, { status: 500 })
    }
  }

  const ext = (file.name.split('.').pop() || 'png').toLowerCase()
  const filePath = `business-logo/${Date.now()}-${sanitizeFilePart(session.userId)}.${sanitizeFilePart(ext)}`
  const bytes = await file.arrayBuffer()
  const upload = await admin.storage.from(BUCKET_NAME).upload(filePath, bytes, {
    upsert: false,
    contentType: file.type,
    cacheControl: '3600',
  })
  if (upload.error) {
    return NextResponse.json({ error: upload.error.message }, { status: 500 })
  }

  const publicUrl = admin.storage.from(BUCKET_NAME).getPublicUrl(filePath).data.publicUrl
  if (!publicUrl) {
    return NextResponse.json({ error: 'Failed to build logo URL' }, { status: 500 })
  }
  return NextResponse.json({ logoUrl: publicUrl })
}
