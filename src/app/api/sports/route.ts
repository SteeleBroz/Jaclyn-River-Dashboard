import { NextRequest, NextResponse } from 'next/server'
import { listSports, createSports, updateSports, sportsReady } from '@/lib/sports'

// Dashboard access to the Sports Schedule app's events. Protected by the passcode lock (middleware).
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!sportsReady()) return NextResponse.json({ events: [], ready: false })
  try {
    const events = await listSports(req.nextUrl.searchParams.get('from'), req.nextUrl.searchParams.get('to'))
    return NextResponse.json({ events, ready: true }, { headers: { 'cache-control': 'no-store' } })
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  if (!sportsReady()) return NextResponse.json({ error: 'Sports app not connected' }, { status: 500 })
  const body = await req.json().catch(() => ({}))
  try {
    const event = body?.backend_id ? await updateSports(String(body.backend_id), body.event || {}) : await createSports(body.event || {})
    return NextResponse.json({ ok: true, event })
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }) }
}
