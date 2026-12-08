import { NextRequest, NextResponse } from 'next/server'
import { listSports, sportsReady } from '@/lib/sports'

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
