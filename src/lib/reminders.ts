// Reminders that post to the River Reminders GroupMe group. Times are America/New_York.

// "2026-12-09T19:00" with no zone means New York time. Strings with Z or +hh:mm are used as is.
export function nyToIso(s: string): string | null {
  const v = String(s || '').trim()
  if (!v) return null
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(v)) { const d = new Date(v); return isNaN(+d) ? null : d.toISOString() }
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/)
  if (!m) return null
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  // find New York's offset at that moment, then adjust
  const off = (t: number) => {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t))
    const g = (k: string) => +(p.find(x => x.type === k)?.value || 0)
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - t
  }
  const t = guess - off(guess)
  return new Date(guess - off(t)).toISOString()
}

export async function postGroupMe(text: string) {
  const bot = (process.env.GROUPME_REMINDER_BOT_ID || '').trim()
  if (!bot) throw new Error('Reminder bot not set')
  const r = await fetch('https://api.groupme.com/v3/bots/post', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ bot_id: bot, text: text.slice(0, 990) }) })
  if (!r.ok) throw new Error(`GroupMe ${r.status}`)
}
