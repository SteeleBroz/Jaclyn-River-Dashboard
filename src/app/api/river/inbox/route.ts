import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// Read and update River items for the dashboard. Protected by the passcode lock (middleware).
export const dynamic = 'force-dynamic'
const dbSecret = () => (process.env.RIVER_DB_SECRET || '').trim()

export async function GET() {
  const { data, error } = await supabase.rpc('river_list', { p_secret: dbSecret() })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ items: data || [] }, { headers: { 'cache-control': 'no-store' } })
}

export async function PATCH(req: NextRequest) {
  const { id, done } = await req.json().catch(() => ({}))
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const { error } = await supabase.rpc('river_set_done', { p_secret: dbSecret(), p_id: id, p_done: !!done })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
