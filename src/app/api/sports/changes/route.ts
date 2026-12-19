import { NextRequest, NextResponse } from 'next/server'
import { listSportsChanges, undoSportsChange, dismissSportsChange } from '@/lib/sportsChanges'

// Dashboard view of River's auto-applied sports changes. Protected by the passcode lock (middleware).
// GET list. POST { id } undo. DELETE ?id= clear from the list.
export const dynamic = 'force-dynamic'

export async function GET() {
  try { return NextResponse.json({ changes: await listSportsChanges() }, { headers: { 'cache-control': 'no-store' } }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
}
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  try { await undoSportsChange(String(body?.id || '')); return NextResponse.json({ ok: true }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }) }
}
export async function DELETE(req: NextRequest) {
  try { await dismissSportsChange(String(req.nextUrl.searchParams.get('id') || '')); return NextResponse.json({ ok: true }) }
  catch (e: any) { return NextResponse.json({ error: e.message }, { status: 400 }) }
}
