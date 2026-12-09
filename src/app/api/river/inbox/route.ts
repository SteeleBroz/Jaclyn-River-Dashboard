import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// Read and update River items for the dashboard. Protected by the passcode lock (middleware).
export const dynamic = 'force-dynamic'
const dbSecret = () => (process.env.RIVER_DB_SECRET || '').trim()

export async function GET() {
  const [items, folders] = await Promise.all([
    supabase.rpc('river_list', { p_secret: dbSecret() }),
    supabase.rpc('river_folders_list', { p_secret: dbSecret() }),
  ])
  if (items.error) return NextResponse.json({ error: items.error.message }, { status: 500 })
  return NextResponse.json({ items: items.data || [], folders: (folders.data || []) as string[] }, { headers: { 'cache-control': 'no-store' } })
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  if (Array.isArray(body?.finish_sorting)) {
    const { data, error } = await supabase.rpc('river_finish_sorting', { p_secret: dbSecret(), p_ids: body.finish_sorting })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, cleared: data })
  }
  const { id } = body || {}
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  if ('unsubscribe' in body) {
    const { error } = await supabase.rpc('river_set_unsub', { p_secret: dbSecret(), p_id: id, p_on: !!body.unsubscribe })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if ('hidden' in body) {
    const { error } = await supabase.rpc('river_set_hidden', { p_secret: dbSecret(), p_id: id, p_hidden: !!body.hidden })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if ('calendar_ref' in body) {
    const { error } = await supabase.rpc('river_set_calendar', { p_secret: dbSecret(), p_id: id, p_ref: String(body.calendar_ref || '') })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  if ('move_to' in body) {
    const { error } = await supabase.rpc('river_set_move', { p_secret: dbSecret(), p_id: id, p_folder: String(body.move_to || '') })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }
  const { error } = await supabase.rpc('river_set_done', { p_secret: dbSecret(), p_id: id, p_done: !!body.done })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// Add a school test or due date by hand (kind 'school' only).
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const subject = String(b?.subject || '').trim()
  const date = String(b?.event_date || '').trim()
  if (!subject || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: 'Needs what and a date' }, { status: 400 })
  const p = {
    kind: 'school', action: 'fyi', subject, event_date: date,
    kid: String(b?.kid || '').trim() || null, summary: String(b?.summary || '').trim() || null, bring: String(b?.bring || '').trim() || null,
    sender: 'Added by you',
    // from_id: added from a River item with Add to calendar, so tapping twice updates the same one
    external_id: b?.from_id ? `cal-school-${String(b.from_id)}` : `manual-school-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  }
  const { data, error } = await supabase.rpc('river_add', { p_secret: dbSecret(), p })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, id: data })
}
