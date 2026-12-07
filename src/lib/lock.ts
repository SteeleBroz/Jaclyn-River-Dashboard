// Shared helpers for the dashboard passcode lock (edge and node safe).
export const LOCK_COOKIE = 'sl_auth'

export async function lockToken(passcode: string, secret: string): Promise<string> {
  const data = new TextEncoder().encode(`${secret}:${passcode}`)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('')
}
