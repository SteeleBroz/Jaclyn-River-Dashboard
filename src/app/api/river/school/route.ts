import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// Read only. The boys' study app (Fast Forward) reads one kid's school items here.
// Auth: Authorization: Bearer <STUDY_READ_KEY>. GET ?kid=Stryker
export const dynamic = 'force-dynamic'
const KIDS = ['stryker', 'maverick', 'cannon', 'missile']

export async function GET(req: NextRequest) {
  const key = (process.env.STUDY_READ_KEY || '').trim()
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const kid = (req.nextUrl.searchParams.get('kid') || '').trim().toLowerCase()
  if (!KIDS.includes(kid)) return NextResponse.json({ error: 'Unknown kid' }, { status: 400 })
  const { data, error } = await supabase.rpc('river_list', { p_secret: (process.env.RIVER_DB_SECRET || '').trim() })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const items = ((data || []) as any[])
    .filter(i => i.kind === 'school' && (i.kid || '').toLowerCase() === kid)
    .map(i => ({ subject: i.subject, event_date: i.event_date, summary: i.summary || null, bring: i.bring || null, done: !!i.done, external_id: i.external_id || null }))
    .sort((a, b) => String(a.event_date || '').localeCompare(String(b.event_date || '')))
  return NextResponse.json({ kid, items }, { headers: { 'cache-control': 'no-store' } })
}
