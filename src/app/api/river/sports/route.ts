import { NextRequest, NextResponse } from 'next/server'
import { listSports, sportsReady } from '@/lib/sports'
import { applySportsChange } from '@/lib/sportsChanges'

// River reads the sports app's events here so it can suggest changes to existing ones.
// Auth: Authorization: Bearer <RIVER_API_SECRET>. GET ?from=YYYY-MM-DD&to=YYYY-MM-DD
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const apiSecret = (process.env.RIVER_API_SECRET || '').trim()
  if (!apiSecret || req.headers.get('authorization') !== `Bearer ${apiSecret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!sportsReady()) return NextResponse.json({ error: 'Sports app not connected' }, { status: 500 })
  try {
    const events = await listSports(req.nextUrl.searchParams.get('from'), req.nextUrl.searchParams.get('to'))
    return NextResponse.json({ events }, { headers: { 'cache-control': 'no-store' } })
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
}

// River auto-applies a simple change: a new time or place for one event it can match exactly.
// POST { child_name, event_date, team_name?, backend_id?, changes: { event_time?, time_to_arrive?, location?, field_court?, game_1_time?, game_2_time?, game_3_time? }, summary, external_id }
// Refuses (409) unless exactly one event matches. Same external_id never applies twice. The dashboard shows it with tap to undo.
export async function POST(req: NextRequest) {
  const apiSecret = (process.env.RIVER_API_SECRET || '').trim()
  if (!apiSecret || req.headers.get('authorization') !== `Bearer ${apiSecret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!sportsReady()) return NextResponse.json({ error: 'Sports app not connected' }, { status: 500 })
  const body = await req.json().catch(() => ({}))
  try { const { status, ...out } = await applySportsChange(body); return NextResponse.json(out, { status }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
}
