import { NextRequest, NextResponse } from 'next/server'
import { LOCK_COOKIE, lockToken } from './lib/lock'

// Paths that must stay reachable without the passcode.
const OPEN = ['/unlock', '/api/unlock', '/api/tasks/instagram-engagement/cron', '/api/auth/callback']
// Exact paths only (River's own Bearer secret protects this one).
const OPEN_EXACT = ['/api/river', '/api/river/sports', '/api/river/school', '/api/reminders/run']

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  if (OPEN_EXACT.includes(pathname)) return NextResponse.next()
  if (OPEN.some(p => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next()
  const passcode = process.env.DASHBOARD_PASSCODE?.trim()
  const secret = process.env.DASHBOARD_LOCK_SECRET?.trim()
  if (!passcode || !secret) return NextResponse.next()
  const cookie = req.cookies.get(LOCK_COOKIE)?.value
  if (cookie && cookie === await lockToken(passcode, secret)) return NextResponse.next()
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: 'Locked' }, { status: 401 })
  const url = req.nextUrl.clone()
  url.pathname = '/unlock'
  url.search = ''
  return NextResponse.redirect(url)
}

export const config = {
  matcher: ['/((?!favicon.ico).*)'],
}
