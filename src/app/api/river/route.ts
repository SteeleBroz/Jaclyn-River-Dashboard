import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// River posts important emails here. Auth: Authorization: Bearer <RIVER_API_SECRET>.
// Body: one item or { items: [...] }. Fields: subject, sender, summary, action
// (reply|pay|sign|read|schedule|fyi), due_date (YYYY-MM-DD), gmail_url, mailbox, received_at, external_id.
export async function POST(req: NextRequest) {
  const apiSecret = (process.env.RIVER_API_SECRET || '').trim()
  const dbSecret = (process.env.RIVER_DB_SECRET || '').trim()
  if (!apiSecret || req.headers.get('authorization') !== `Bearer ${apiSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }
  const items: any[] = Array.isArray(body?.items) ? body.items : [body]
  if (!items.length || items.length > 50) return NextResponse.json({ error: 'Send 1 to 50 items' }, { status: 400 })
  const ids: string[] = []
  for (const it of items) {
    if (!it || typeof it.subject !== 'string' || !it.subject.trim()) return NextResponse.json({ error: 'Each item needs a subject', saved: ids }, { status: 400 })
    const { data, error } = await supabase.rpc('river_add', { p_secret: dbSecret, p: it })
    if (error) return NextResponse.json({ error: error.message, saved: ids }, { status: 500 })
    ids.push(data as string)
  }
  return NextResponse.json({ ok: true, saved: ids })
}
