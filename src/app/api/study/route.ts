import { NextRequest, NextResponse } from 'next/server'

// Dashboard link to the Fast Forward app's study guides. Protected by the passcode lock (middleware).
// The Fast Forward database only accepts these calls with the dashboard's secret, and only for Jaclyn's own account.
export const dynamic = 'force-dynamic'

const url = () => (process.env.FF_SUPABASE_URL || '').trim().replace(/\/$/, '')
const key = () => (process.env.FF_SUPABASE_KEY || '').trim()
const secret = () => (process.env.FF_DASH_SECRET || '').trim()
const ready = () => !!(url() && key() && secret())

async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(`${url()}/rest/v1/rpc/${name}`, {
    method: 'POST', cache: 'no-store',
    headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_secret: secret(), ...args }),
  })
  const text = await r.text()
  if (!r.ok) { let m = text; try { m = JSON.parse(text).message || text } catch {} throw new Error(m) }
  return text ? JSON.parse(text) : null
}

export async function GET() {
  if (!ready()) return NextResponse.json({ learners: [], packs: [], ready: false })
  try { return NextResponse.json({ ...(await rpc('dash_study_list', {})), ready: true }, { headers: { 'cache-control': 'no-store' } }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  if (!ready()) return NextResponse.json({ error: 'Fast Forward not connected' }, { status: 500 })
  const body = await req.json().catch(() => ({}))
  if (!body?.learner_id || !body?.payload) return NextResponse.json({ error: 'Missing who or the guide' }, { status: 400 })
  try { return NextResponse.json({ ok: true, id: await rpc('dash_study_import', { p_learner_id: body.learner_id, p_data: body.payload }) }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }) }
}

export async function DELETE(req: NextRequest) {
  if (!ready()) return NextResponse.json({ error: 'Fast Forward not connected' }, { status: 500 })
  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  try { await rpc('dash_study_delete', { p_pack_id: id }); return NextResponse.json({ ok: true }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }) }
}
