/**
 * OIDC Authorization Code + PKCE for the console's public client (Keycloak realm `governance`,
 * client `governance-console`). The governance service validates the resulting access token on
 * every /v1 call; nothing here grants access by itself.
 */

export const DEFAULT_CLIENT_ID = 'governance-console'

const PENDING_KEY = 'aegis.oidc.pending'
const PENDING_TTL_MS = 10 * 60 * 1000

type Discovery = { issuer: string; authorization_endpoint: string; token_endpoint: string; end_session_endpoint?: string }

type Pending = {
  state: string
  nonce: string
  verifier: string
  issuer: string
  clientId: string
  serviceUrl: string
  tokenEndpoint: string
  endSession: string | null
  redirectUri: string
  startedAt: number
}

export type OidcSession = {
  serviceUrl: string
  token: string
  idToken: string | null
  expiresAt: number | null
  endSession: string | null
  clientId: string
}

const trim = (u: string) => u.trim().replace(/\/+$/, '')

/** Exact redirect URI registered for the console client: origin + path, no query or hash. */
export function redirectUri() {
  return `${window.location.origin}${window.location.pathname}`
}

function b64url(bytes: Uint8Array) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function random(bytes: number) {
  const a = new Uint8Array(bytes)
  crypto.getRandomValues(a)
  return b64url(a)
}

function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(decodeURIComponent(escape(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')))))
  } catch {
    return null
  }
}

async function discover(issuer: string): Promise<Discovery> {
  const base = trim(issuer)
  let res: Response
  try {
    res = await fetch(`${base}/.well-known/openid-configuration`)
  } catch {
    throw new Error('ارائه‌دهندهٔ هویت در دسترس نیست. آدرس صادرکننده (Issuer) و دسترسی شبکه را بررسی کنید.')
  }
  if (!res.ok) throw new Error(`پیکربندی OIDC از صادرکننده خوانده نشد (خطای ${res.status}).`)
  const d = (await res.json()) as Discovery
  if (trim(d.issuer ?? '') !== base) throw new Error('صادرکنندهٔ اعلام‌شده با آدرس واردشده یکسان نیست.')
  return d
}

/** Redirects the browser to the identity provider. */
export async function beginLogin(o: { issuer: string; clientId: string; serviceUrl: string }) {
  if (!window.isSecureContext || !crypto.subtle) throw new Error('ورود سازمانی فقط روی HTTPS (یا localhost) ممکن است.')
  const d = await discover(o.issuer)
  const verifier = random(48)
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  const pending: Pending = {
    state: random(24),
    nonce: random(24),
    verifier,
    issuer: trim(d.issuer),
    clientId: o.clientId.trim(),
    serviceUrl: trim(o.serviceUrl),
    tokenEndpoint: d.token_endpoint,
    endSession: d.end_session_endpoint ?? null,
    redirectUri: redirectUri(),
    startedAt: Date.now(),
  }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: pending.clientId,
    redirect_uri: pending.redirectUri,
    scope: 'openid profile email',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state: pending.state,
    nonce: pending.nonce,
  })
  window.location.assign(`${d.authorization_endpoint}?${q}`)
}

/** Whether the current URL is an identity-provider callback. */
export function isCallback() {
  const q = new URLSearchParams(window.location.search)
  return q.has('state') && (q.has('code') || q.has('error'))
}

/** Completes a callback: verifies state, exchanges the code, and cleans the URL. Throws user-facing errors. */
export async function completeLogin(): Promise<OidcSession | null> {
  if (!isCallback()) return null
  const url = new URL(window.location.href)
  const p = url.searchParams
  const code = p.get('code')
  const state = p.get('state')
  const error = p.get('error')
  const errorDescription = p.get('error_description')
  const iss = p.get('iss')
  for (const k of ['code', 'state', 'session_state', 'iss', 'error', 'error_description']) p.delete(k)
  const rest = p.toString()
  history.replaceState(null, '', `${url.pathname}${rest ? `?${rest}` : ''}#/overview`)

  const raw = sessionStorage.getItem(PENDING_KEY)
  sessionStorage.removeItem(PENDING_KEY)
  const pending = raw ? (JSON.parse(raw) as Pending) : null
  if (!pending || pending.state !== state || Date.now() - pending.startedAt > PENDING_TTL_MS) {
    throw new Error('درخواست ورود معتبر نیست یا منقضی شده است. دوباره وارد شوید.')
  }
  if (error) throw new Error(`ورود سازمانی انجام نشد: ${errorDescription || error}`)
  if (iss && trim(iss) !== pending.issuer) throw new Error('پاسخ ورود از صادرکنندهٔ دیگری آمده است و پذیرفته نشد.')

  let res: Response
  try {
    res = await fetch(pending.tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: code ?? '',
        redirect_uri: pending.redirectUri,
        client_id: pending.clientId,
        code_verifier: pending.verifier,
      }),
    })
  } catch {
    throw new Error('ارتباط با ارائه‌دهندهٔ هویت برای دریافت توکن برقرار نشد.')
  }
  const t = (await res.json().catch(() => null)) as { access_token?: string; id_token?: string; expires_in?: number; error_description?: string } | null
  if (!res.ok || !t?.access_token) throw new Error(`دریافت توکن ناموفق بود${t?.error_description ? `: ${t.error_description}` : '.'}`)

  // Defence in depth; the service verifies the access token's signature, issuer, and audience.
  if (t.id_token) {
    const claims = decodeJwt(t.id_token)
    const aud = claims?.aud
    const audOk = Array.isArray(aud) ? aud.includes(pending.clientId) : aud === pending.clientId
    if (!claims || claims.nonce !== pending.nonce || trim(String(claims.iss ?? '')) !== pending.issuer || !audOk) {
      throw new Error('توکن هویت با درخواست ورود هم‌خوانی ندارد و پذیرفته نشد.')
    }
  }

  return {
    serviceUrl: pending.serviceUrl,
    token: t.access_token,
    idToken: t.id_token ?? null,
    expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : null,
    endSession: pending.endSession,
    clientId: pending.clientId,
  }
}

/** Identity-provider logout URL, or null when the provider does not advertise one. */
export function logoutUrl(s: { endSession?: string | null; idToken?: string | null; clientId?: string }) {
  if (!s.endSession) return null
  const q = new URLSearchParams({ post_logout_redirect_uri: redirectUri() })
  if (s.idToken) q.set('id_token_hint', s.idToken)
  if (s.clientId) q.set('client_id', s.clientId)
  return `${s.endSession}?${q}`
}
