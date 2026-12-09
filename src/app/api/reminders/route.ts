import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { nyToIso } from '@/lib/reminders'

// Dashboard reminders. Protected by the passcode lock (middleware).
// GET list. POST { item_id?, text, remind_at }. PATCH { id, text?, remind_at? } or { id, cancel: true }.
export const dynamic = 'force-dynamic'
const dbSecret = () => (process.env.RIVER_DB_SECRET || '').trim()

export async function GET() {
  const { data, error } = await supabase.rpc('reminder_list', { p_secret: dbSecret() })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ reminders: data || [] }, { headers: { 'cache-control': 'no-store' } })
}

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  const text = String(b?.text || '').trim()
  const at = nyToIso(String(b?.remind_at || ''))
  if (!text || !at) return NextResponse.json({ error: 'Needs what and when' }, { status: 400 })
  const { data, error } = await supabase.rpc('reminder_add', { p_secret: dbSecret(), p: { item_id: b?.item_id || '', text, remind_at: at, external_id: `dash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, created_by: 'mom' } })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, id: data, remind_at: at })
}

export async function PATCH(req: NextRequest) {
  const b = await req.json().catch(() => ({}))
  if (!b?.id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const at = b.remind_at ? nyToIso(String(b.remind_at)) : null
  if (b.remind_at && !at) return NextResponse.json({ error: 'Bad time' }, { status: 400 })
  const { error } = await supabase.rpc('reminder_update', { p_secret: dbSecret(), p_id: b.id, p_text: String(b.text || ''), p_at: at, p_cancel: !!b.cancel })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, remind_at: at })
}
