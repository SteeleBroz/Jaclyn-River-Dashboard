import { NextRequest, NextResponse } from 'next/server'
import { LOCK_COOKIE, lockToken } from '@/lib/lock'

export async function POST(req: NextRequest) {
  const form = await req.formData()
  const given = String(form.get('passcode') || '').trim()
  const passcode = (process.env.DASHBOARD_PASSCODE || '').trim()
  const secret = (process.env.DASHBOARD_LOCK_SECRET || '').trim()
  const base = new URL(req.url)
  if (!passcode || !secret || given.toLowerCase() !== passcode.toLowerCase()) {
    await new Promise(r => setTimeout(r, 800))
    return NextResponse.redirect(new URL('/unlock?wrong=1', base), 303)
  }
  const res = NextResponse.redirect(new URL('/', base), 303)
  res.cookies.set(LOCK_COOKIE, await lockToken(passcode, secret), {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365,
  })
  return res
}
