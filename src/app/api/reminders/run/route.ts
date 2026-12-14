import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { postGroupMe } from '@/lib/reminders'

// Called every minute by Supabase pg_cron, only when a reminder is due. Auth: x-cron-key header.
export const dynamic = 'force-dynamic'
const dbSecret = () => (process.env.RIVER_DB_SECRET || '').trim()

export async function GET(req: NextRequest) {
  const key = (process.env.REMINDER_CRON_KEY || '').trim()
  if (!key || req.headers.get('x-cron-key') !== key) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await supabase.rpc('reminder_claim_due', { p_secret: dbSecret() })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  let sent = 0
  for (const r of (data || []) as any[]) {
    // Send at most once. Once claimed it stays marked sent, even if GroupMe reports an error,
    // because GroupMe can deliver the message and still return an error, which caused repeats.
    try { await postGroupMe(`Reminder: ${r.text}`); sent++ } catch { /* no retry */ }
  }
  return NextResponse.json({ ok: true, sent })
}
