import { supabase } from '@/lib/supabase'
import { listSports, updateSports, cleanSportsEvent } from '@/lib/sports'

// River's auto-applied sports changes: only a new time or place for one event it can match exactly.
// Every change is logged with its old values so the dashboard can undo it. Each external_id applies once, no retries.
const dbSecret = () => (process.env.RIVER_DB_SECRET || '').trim()
export const CHANGE_FIELDS = ['event_time', 'time_to_arrive', 'location', 'field_court', 'game_1_time', 'game_2_time', 'game_3_time'] as const

export async function applySportsChange(body: any) {
  const changes: Record<string, string> = {}
  for (const f of CHANGE_FIELDS) if (body?.changes?.[f] !== undefined && body.changes[f] !== null) changes[f] = String(body.changes[f]).trim()
  const extra = Object.keys(body?.changes || {}).filter(k => !(CHANGE_FIELDS as readonly string[]).includes(k))
  if (extra.length) return { ok: false, status: 400, error: `Only time or place can be auto-applied, not ${extra.join(', ')}. Send it as a suggestion instead.` }
  if (!Object.keys(changes).length) return { ok: false, status: 400, error: 'No time or place change given' }
  const date = String(body?.event_date || '')
  const who = cleanSportsEvent({ child_name: body?.child_name || '' }).child_name || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !who) return { ok: false, status: 400, error: 'Needs child_name and event_date' }
  if (!body?.external_id) return { ok: false, status: 400, error: 'Needs external_id' }
  const team = String(body?.team_name || '').trim().toLowerCase()
  const events = await listSports(date, date)
  let matches = events.filter((e: any) => (e.child_name || '').toLowerCase() === who.toLowerCase() && (!team || (e.team_name || '').trim().toLowerCase() === team))
  if (body?.backend_id) matches = matches.filter((e: any) => e.backend_id === String(body.backend_id))
  if (matches.length !== 1) return { ok: false, status: 409, error: `Found ${matches.length} matching events, not applied. Send it as a suggestion instead.` }
  const ev = matches[0]
  const clean = cleanSportsEvent(changes)
  const oldValues: Record<string, string> = {}
  for (const k of Object.keys(clean)) oldValues[k] = ev[k] ?? ''
  if (Object.keys(clean).every(k => (oldValues[k] || '') === clean[k])) return { ok: true, status: 200, unchanged: true }
  const summary = String(body?.summary || '').trim() || `Changed ${who.charAt(0) + who.slice(1).toLowerCase()}'s ${ev.event_type || 'event'}`
  const { data, error } = await supabase.rpc('sports_change_start', { p_secret: dbSecret(), p_backend_id: ev.backend_id, p_child: who, p_summary: summary, p_old: oldValues, p_new: clean, p_external_id: String(body.external_id) })
  if (error) return { ok: false, status: 500, error: error.message }
  const row = (data || [])[0]
  if (!row) return { ok: true, status: 200, duplicate: true }
  try {
    await updateSports(ev.backend_id, clean)
    await supabase.rpc('sports_change_set', { p_secret: dbSecret(), p_id: row.id, p_status: 'applied' })
    return { ok: true, status: 200, change_id: row.id }
  } catch (e: any) {
    await supabase.rpc('sports_change_set', { p_secret: dbSecret(), p_id: row.id, p_status: 'failed' })
    return { ok: false, status: 500, error: e.message }
  }
}

export async function listSportsChanges() {
  const { data, error } = await supabase.rpc('sports_change_list', { p_secret: dbSecret() })
  if (error) throw new Error(error.message)
  return data || []
}

export async function undoSportsChange(id: string) {
  const { data, error } = await supabase.rpc('sports_change_claim_undo', { p_secret: dbSecret(), p_id: id })
  if (error) throw new Error(error.message)
  const row = (data || [])[0]
  if (!row) throw new Error('Already undone or too old to undo')
  try { await updateSports(row.backend_id, row.old_values); await supabase.rpc('sports_change_finish_undo', { p_secret: dbSecret(), p_id: id, p_ok: true }) }
  catch (e) { await supabase.rpc('sports_change_finish_undo', { p_secret: dbSecret(), p_id: id, p_ok: false }); throw e }
}

export async function dismissSportsChange(id: string) {
  const { error } = await supabase.rpc('sports_change_dismiss', { p_secret: dbSecret(), p_id: id })
  if (error) throw new Error(error.message)
}
