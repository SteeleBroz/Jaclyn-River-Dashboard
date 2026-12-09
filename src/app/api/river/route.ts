import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { nyToIso } from '@/lib/reminders'

// River's endpoint. Auth: Authorization: Bearer <RIVER_API_SECRET>.
// POST body (any combination):
//   items:   [{ subject, sender, summary, action, due_date, gmail_url, mailbox, received_at, external_id,
//              kind: 'todo'|'coming_up'|'sorted', priority: 'urgent'|'week'|'anytime', event_date, folder }]
//   folders: ['School', 'Sports', ...]   replaces the folder drop-down list
//   applied: [ids]                       folder moves River has made in Gmail
//   unsubscribed: [ids]                  unsubscribes River has finished
//   (a single item object at the top level also works)
//   reminders: [{ text, remind_at (New York time, like 2026-12-09T19:00), external_id, item_id? }]
//              items with kind 'reminder' also work. Each one posts to the River Reminders GroupMe at that time.
// GET ?since=<ISO>: folder changes and unsubscribe requests Jaclyn picked, items she ticked done since that time,
//   and 'reviewed': sorted emails she checked and cleared with Finished sorting (folder = final folder).
const auth = (req: NextRequest) => {
  const apiSecret = (process.env.RIVER_API_SECRET || '').trim()
  return !!apiSecret && req.headers.get('authorization') === `Bearer ${apiSecret}`
}
const dbSecret = () => (process.env.RIVER_DB_SECRET || '').trim()

export async function GET(req: NextRequest) {
  if (!auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const since = req.nextUrl.searchParams.get('since')
  const { data, error } = await supabase.rpc('river_changes', { p_secret: dbSecret(), p_since: since || null })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(req: NextRequest) {
  if (!auth(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  const out: any = { ok: true }
  if (Array.isArray(body?.folders)) {
    const names = body.folders.map((f: any) => String(f || '').trim()).filter(Boolean).slice(0, 100)
    const { error } = await supabase.rpc('river_set_folders', { p_secret: dbSecret(), p_names: names })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    out.folders = names.length
  }
  if (Array.isArray(body?.applied) && body.applied.length) {
    const { data, error } = await supabase.rpc('river_mark_applied', { p_secret: dbSecret(), p_ids: body.applied })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    out.applied = data
  }
  if (Array.isArray(body?.unsubscribed) && body.unsubscribed.length) {
    const { data, error } = await supabase.rpc('river_mark_unsubscribed', { p_secret: dbSecret(), p_ids: body.unsubscribed })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    out.unsubscribed = data
  }
  const all: any[] = Array.isArray(body?.items) ? body.items : (body?.subject || body?.kind === 'reminder' ? [body] : [])
  const rems: any[] = [...(Array.isArray(body?.reminders) ? body.reminders : []), ...all.filter(i => i?.kind === 'reminder')]
  const items = all.filter(i => i?.kind !== 'reminder')
  if (rems.length) {
    const rids: string[] = []
    for (const r of rems.slice(0, 50)) {
      const text = String(r?.text || r?.subject || '').trim()
      const at = nyToIso(String(r?.remind_at || ''))
      if (!text || !at) return NextResponse.json({ error: 'Each reminder needs text and remind_at', reminders_saved: rids }, { status: 400 })
      const { data, error } = await supabase.rpc('reminder_add', { p_secret: dbSecret(), p: { text, remind_at: at, external_id: r?.external_id || '', item_id: r?.item_id || '', created_by: 'river' } })
      if (error) return NextResponse.json({ error: error.message, reminders_saved: rids }, { status: 500 })
      rids.push(data as string)
    }
    out.reminders = rids
  }
  if (items.length > 200) return NextResponse.json({ error: 'Send up to 200 items at a time' }, { status: 400 })
  const ids: string[] = []
  for (const it of items) {
    if (!it || typeof it.subject !== 'string' || !it.subject.trim()) return NextResponse.json({ error: 'Each item needs a subject', saved: ids }, { status: 400 })
    const { data, error } = await supabase.rpc('river_add', { p_secret: dbSecret(), p: it })
    if (error) return NextResponse.json({ error: error.message, saved: ids }, { status: 500 })
    ids.push(data as string)
  }
  if (items.length) out.saved = ids
  if (!items.length && !rems.length && out.folders === undefined && out.applied === undefined && out.unsubscribed === undefined) return NextResponse.json({ error: 'Nothing to save' }, { status: 400 })
  return NextResponse.json(out)
}
