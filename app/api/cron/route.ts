import { NextRequest, NextResponse } from 'next/server'

/**
 * Vercel Cron entrypoint.
 * Invoked on the schedule in vercel.json; authorize with CRON_SECRET.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return NextResponse.json({
    ok: true,
    ranAt: new Date().toISOString(),
  })
}
