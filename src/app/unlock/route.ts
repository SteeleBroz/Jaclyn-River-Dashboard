import { NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const wrong = req.nextUrl.searchParams.get('wrong') === '1'
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>STEELE LIFE</title><meta name="robots" content="noindex">
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1a1a2e;font-family:system-ui,-apple-system,sans-serif}
.card{background:#fffdf9;border-radius:24px;padding:32px 28px;width:min(340px,86vw);text-align:center}
h1{margin:0;font-size:18px;letter-spacing:.08em;color:#3d2c2c}
p{margin:6px 0 20px;font-size:14px;color:#b8958a}
input{width:100%;box-sizing:border-box;font-size:16px;padding:12px 14px;border:1px solid #f0d9d0;border-radius:14px;outline:none;color:#3d2c2c;text-align:center}
input:focus{border-color:#e8917a}
button{margin-top:12px;width:100%;font-size:15px;padding:12px;border:0;border-radius:14px;background:#e8917a;color:#fff;font-weight:600;cursor:pointer}
.err{color:#b42318;font-size:13px;margin:10px 0 0}
</style></head><body>
<form class="card" method="POST" action="/api/unlock">
<h1>STEELE LIFE</h1><p>Enter your passcode</p>
<input type="password" name="passcode" autocomplete="current-password" autofocus required>
<button type="submit">Open</button>
${wrong ? '<div class="err">That passcode didn\'t match, try again.</div>' : ''}
</form></body></html>`
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}
