// Reads and writes events in the Sports Schedule app's own table (steelebroz_events).
// The sports app code is not touched; it simply loads whatever is in its table for her setup code.
const url = () => (process.env.SPORTS_SUPABASE_URL || '').trim().replace(/\/$/, '')
const key = () => (process.env.SPORTS_SUPABASE_KEY || '').trim()
const code = () => (process.env.SPORTS_SETUP_CODE || '').trim()
const headers = () => ({ apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' })

export const SPORTS_FIELDS = ['child_name', 'sport', 'team_name', 'event_type', 'event_date', 'event_time', 'time_to_arrive', 'location', 'field_court',
  'uniform', 'game_details', 'game_1_time', 'game_2_time', 'game_3_time', 'event_link', 'hotel_link', 'chaperone'] as const

// Names exactly as the sports app already uses them, so its colors stay the same.
const NAME_MAP: Record<string, string> = { stryker: 'STRYKER', maverick: 'MAVERICK', mav: 'MAVERICK', cannon: 'Cannon', missile: 'MISSILE' }

export const sportsReady = () => !!(url() && key() && code())

export function cleanSportsEvent(input: any) {
  const out: Record<string, string> = {}
  for (const f of SPORTS_FIELDS) {
    const v = input?.[f]
    if (v === undefined || v === null) continue
    out[f] = String(v).trim()
  }
  if (out.child_name) out.child_name = NAME_MAP[out.child_name.toLowerCase()] || out.child_name
  if (out.event_time) {
    const m = out.event_time.match(/^(\d{1,2}):(\d{2})/)
    if (m) out.event_time = `${m[1].padStart(2, '0')}:${m[2]}`
  }
  return out
}

export async function listSports(from?: string | null, to?: string | null) {
  const q = new URLSearchParams({ setup_code: `eq.${code()}`, select: '*', order: 'event_date.asc,event_time.asc' })
  let qs = q.toString()
  if (from) qs += `&event_date=gte.${encodeURIComponent(from)}`
  if (to) qs += `&event_date=lte.${encodeURIComponent(to)}`
  const r = await fetch(`${url()}/rest/v1/steelebroz_events?${qs}`, { headers: headers(), cache: 'no-store' })
  if (!r.ok) throw new Error(`Sports read failed ${r.status}`)
  const rows = (await r.json()) as any[]
  return rows.filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.event_date || ''))
}

export async function createSports(input: any) {
  const ev = cleanSportsEvent(input)
  if (!ev.child_name || !/^\d{4}-\d{2}-\d{2}$/.test(ev.event_date || '')) throw new Error('Needs who and a date')
  const body = {
    ...ev,
    event_type: ev.event_type || 'Practice',
    chaperone: ev.chaperone || '',
    backend_id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    setup_code: code(),
    created_at: new Date().toISOString(),
  }
  const r = await fetch(`${url()}/rest/v1/steelebroz_events`, { method: 'POST', headers: { ...headers(), Prefer: 'return=representation' }, body: JSON.stringify(body) })
  if (!r.ok) throw new Error(`Sports save failed ${r.status} ${await r.text()}`)
  return ((await r.json()) as any[])[0]
}

export async function updateSports(backendId: string, input: any) {
  const ev = cleanSportsEvent(input)
  const r = await fetch(`${url()}/rest/v1/steelebroz_events?backend_id=eq.${encodeURIComponent(backendId)}&setup_code=eq.${code()}`, {
    method: 'PATCH', headers: { ...headers(), Prefer: 'return=representation' }, body: JSON.stringify({ ...ev, updated_at: new Date().toISOString() }),
  })
  if (!r.ok) throw new Error(`Sports update failed ${r.status} ${await r.text()}`)
  const rows = (await r.json()) as any[]
  if (!rows.length) throw new Error('That event is no longer in the sports app')
  return rows[0]
}
