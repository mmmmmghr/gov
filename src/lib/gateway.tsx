import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DemoGateway } from './demo'
import { DemoGovernance, setDemoRole } from './gov-demo'
import type { Governance, Me, Role } from './gov-types'
import { dateTime } from './format'
import { HttpGovernance, serviceLogout, type LogoutOutcome } from './governance'
import { LiteLLMGateway } from './litellm'
import { gatewayRoles, hasAnyRole, primaryRole } from './roles'
import type { Gateway } from './types'

/**
 * The console only ever holds an opaque, revocable service session issued by the governance
 * service's server-side sign-in. Gateway admin calls go through the service's /v1/admin/gateway
 * proxy, so the backend master key never reaches the browser in any build or mode.
 */
export type Connection = { mode: 'service'; serviceUrl: string; token: string; expiresAt: number | null; email?: string | null }

export type Preferences = {
  /** Toman per USD; 0 shows USD. */
  rate: number
  orgName: string
}

/** App-level notice; survives page changes such as the reload after sign-out. */
export type Notice = { tone: 'ok' | 'danger'; text: string }

const SESSION_KEY = 'aegis.session'
const SERVICE_URL_KEY = 'aegis.serviceUrl'
const PREF_KEY = 'aegis.preferences'
/** Where earlier versions kept the backend master key. */
const LEGACY_KEY = 'aegis.connection'
const EXPIRED: Notice = { tone: 'danger', text: 'نشست ورود سازمانی منقضی شد. دوباره وارد شوید.' }
// The service ends only its own session; the organisation's identity-provider session is separate.
const IDP_NOTE = 'ورود شما در سامانهٔ هویت سازمانی جداست و با این کار بسته نمی‌شود؛ روی دستگاه مشترک از آن سامانه هم خارج شوید.'

function signOutNotice(outcome: LogoutOutcome, expiresAt: number | null): Notice {
  if (outcome.revoked) return { tone: 'ok', text: `از کنسول خارج شدید و سرویس حکمرانی ابطال این نشست را تأیید کرد. ${IDP_NOTE}` }
  const until = expiresAt ? `تا ${dateTime(new Date(expiresAt).toISOString())}` : 'تا زمان انقضا'
  return {
    tone: 'danger',
    text: `نشست این مرورگر پاک شد، اما سرویس حکمرانی ابطال آن را تأیید نکرد (${outcome.reason}). ممکن است این نشست در سرویس ${until} معتبر بماند؛ اگر احتمال افشای آن هست، از مدیر پلتفرم بخواهید نشست‌های شما را باطل کند. ${IDP_NOTE}`,
  }
}

export function savedServiceUrl() {
  return localStorage.getItem(SERVICE_URL_KEY) ?? ''
}
export function rememberServiceUrl(url: string) {
  localStorage.setItem(SERVICE_URL_KEY, url.trim().replace(/\/+$/, ''))
}

function ssoErrorText(code: string) {
  if (code === 'no console role') return 'ورود انجام شد، اما حساب شما نقشی در کنسول حکمرانی ندارد. برای دریافت نقش با مدیر پلتفرم تماس بگیرید.'
  return `ورود سازمانی انجام نشد (${code.slice(0, 120)}). دوباره تلاش کنید.`
}

/**
 * Runs once at module load (StrictMode-safe): drops any master key an earlier version stored and
 * asks for its rotation, then consumes the service's sign-in redirect fragment.
 */
function bootstrap(): Notice | null {
  const notices: string[] = []
  if (localStorage.getItem(LEGACY_KEY) !== null || sessionStorage.getItem(LEGACY_KEY) !== null) {
    localStorage.removeItem(LEGACY_KEY)
    sessionStorage.removeItem(LEGACY_KEY)
    notices.push('یک کلید دسترسی درگاه مدل‌ها که نسخهٔ قبلی کنسول در این مرورگر نگه داشته بود پاک شد. اگر کلید اصلی بوده، همین حالا آن را در درگاه مدل‌ها بچرخانید.')
  }
  const hash = window.location.hash.replace(/^#/, '')
  if (hash.includes('sso_token=') || hash.includes('sso_error=')) {
    const q = new URLSearchParams(hash)
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/overview`)
    const error = q.get('sso_error')
    const token = q.get('sso_token')
    const serviceUrl = savedServiceUrl()
    if (error) notices.push(ssoErrorText(error))
    else if (!token || !serviceUrl) notices.push('پاسخ ورود ناقص بود. دوباره وارد شوید.')
    else {
      const exp = Number(q.get('expires_in'))
      const c: Connection = { mode: 'service', serviceUrl, token, expiresAt: Number.isFinite(exp) && exp > 0 ? Date.now() + exp * 1000 : null }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(c))
    }
  }
  return notices.length ? { tone: 'danger', text: notices.join(' ') } : null
}
const bootNotice = bootstrap()

function loadConnection(): Connection | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const c = JSON.parse(raw) as Connection
    if (c.mode !== 'service' || !c.token || (c.expiresAt && c.expiresAt < Date.now())) {
      sessionStorage.removeItem(SESSION_KEY)
      return null
    }
    return c
  } catch {
    return null
  }
}

function loadPrefs(): Preferences {
  try {
    const raw = localStorage.getItem(PREF_KEY)
    if (raw) return { rate: 0, orgName: 'سازمان نمونه', ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return { rate: 0, orgName: 'سازمان نمونه' }
}

type Ctx = {
  gateway: Gateway
  governance: Governance
  connection: Connection | null
  connect: (c: Connection) => void
  disconnect: (notice?: Notice) => void
  /**
   * Always clears the local session; asks the service to revoke it and reports whether the service
   * confirmed. Never ends, or claims to end, the identity-provider session.
   */
  signOut: () => Promise<LogoutOutcome | null>
  sessionNotice: Notice | null
  me: Me | null
  /** Why the profile could not be loaded from the governance service, if it failed. */
  meError: string | null
  /** False until the first profile request settles. */
  meLoaded: boolean
  /** Console role declared by the service; null means no console access. */
  role: Role | null
  roles: Role[]
  switchDemoRole: (r: Role) => void
  prefs: Preferences
  setPrefs: (p: Preferences) => void
  /** Increments after mutations so pages refetch. */
  version: number
  refresh: () => void
}

const GatewayContext = createContext<Ctx | null>(null)

export function GatewayProvider({ children }: { children: ReactNode }) {
  const [connection, setConnection] = useState<Connection | null>(loadConnection)
  const [prefs, setPrefsState] = useState<Preferences>(loadPrefs)
  const [version, setVersion] = useState(0)
  const [me, setMe] = useState<Me | null>(null)
  const [meError, setMeError] = useState<string | null>(null)
  const [meLoaded, setMeLoaded] = useState(false)
  const [sessionNotice, setSessionNotice] = useState<Notice | null>(bootNotice)
  const demoRef = useRef<DemoGateway>(new DemoGateway())
  const demoGovRef = useRef<DemoGovernance>(new DemoGovernance())

  const disconnect = useCallback((notice?: Notice) => {
    sessionStorage.removeItem(SESSION_KEY)
    setConnection(null)
    setSessionNotice(notice ?? null)
    setVersion((v) => v + 1)
  }, [])

  const signOut = useCallback(async () => {
    if (!connection) {
      disconnect()
      return null
    }
    // Drop the stored token first so it is gone even if the tab closes mid-request.
    sessionStorage.removeItem(SESSION_KEY)
    const outcome = await serviceLogout(connection.serviceUrl, connection.token)
    disconnect(signOutNotice(outcome, connection.expiresAt))
    return outcome
  }, [connection, disconnect])

  const connect = useCallback((c: Connection) => {
    rememberServiceUrl(c.serviceUrl)
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(c))
    setSessionNotice(null)
    setConnection(c)
    setVersion((v) => v + 1)
  }, [])

  const gateway = useMemo<Gateway>(
    () => (connection ? new LiteLLMGateway(`${connection.serviceUrl}/v1/admin/gateway`, connection.token) : demoRef.current),
    [connection],
  )

  const governance = useMemo<Governance>(
    () => (connection ? new HttpGovernance(connection.serviceUrl, connection.token, () => disconnect(EXPIRED)) : demoGovRef.current),
    [connection, disconnect],
  )

  // A new identity must never reuse the previous profile, even briefly.
  useEffect(() => {
    setMe(null)
    setMeError(null)
    setMeLoaded(false)
  }, [governance])

  useEffect(() => {
    let cancelled = false
    governance
      .me()
      .then((m) => {
        if (cancelled) return
        setMe(m)
        setMeError(null)
      })
      .catch((e: Error) => {
        if (cancelled) return
        setMe(null)
        setMeError(governance.demo ? null : e.message || 'پروفایل کاربر از سرویس حکمرانی دریافت نشد.')
      })
      .finally(() => {
        if (!cancelled) setMeLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [governance, version])

  useEffect(() => {
    if (!connection?.expiresAt) return
    const id = setTimeout(() => disconnect(EXPIRED), Math.max(0, connection.expiresAt - Date.now()))
    return () => clearTimeout(id)
  }, [connection, disconnect])

  const switchDemoRole = useCallback((r: Role) => {
    setDemoRole(r)
    setVersion((v) => v + 1)
  }, [])

  const setPrefs = useCallback((p: Preferences) => {
    localStorage.setItem(PREF_KEY, JSON.stringify(p))
    setPrefsState(p)
  }, [])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  // Fail closed: no profile or no declared console role means no console access.
  const roles = useMemo<Role[]>(() => me?.roles ?? [], [me])
  const role = me?.role ?? primaryRole(roles)

  const value = useMemo(
    () => ({ gateway, governance, connection, connect, disconnect, signOut, sessionNotice, me, meError, meLoaded, role, roles, switchDemoRole, prefs, setPrefs, version, refresh }),
    [gateway, governance, connection, connect, disconnect, signOut, sessionNotice, me, meError, meLoaded, role, roles, switchDemoRole, prefs, setPrefs, version, refresh],
  )
  return <GatewayContext.Provider value={value}>{children}</GatewayContext.Provider>
}

export function useGateway() {
  const ctx = useContext(GatewayContext)
  if (!ctx) throw new Error('useGateway must be used inside GatewayProvider')
  return ctx
}

/** Whether the current role may change data on the current page; set by the app shell. */
export const WritableContext = createContext(true)
export function useWritable() {
  return useContext(WritableContext)
}

export type AsyncState<T> = { data: T | null; error: string | null; loading: boolean; reload: () => void }

function useLoader<S, T>(source: S, load: (s: S) => Promise<T>, deps: unknown[], pollMs: number): AsyncState<T> {
  const { version } = useGateway()
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)
  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    let cancelled = false
    setState((s) => ({ ...s, loading: true }))
    loadRef
      .current(source)
      .then((data) => !cancelled && setState({ data, error: null, loading: false }))
      .catch((e: Error) => !cancelled && setState((s) => ({ data: s.data, error: e.message || 'خطای ناشناخته', loading: false })))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, version, tick, ...deps])

  useEffect(() => {
    if (!pollMs) return
    const id = setInterval(() => setTick((t) => t + 1), pollMs)
    return () => clearInterval(id)
  }, [pollMs])

  return { ...state, reload: () => setTick((t) => t + 1) }
}

/** Loads gateway data and refetches on connection change, mutations, and an optional interval. */
export function useGatewayData<T>(load: (g: Gateway) => Promise<T>, deps: unknown[] = [], pollMs = 0): AsyncState<T> {
  return useLoader(useGateway().gateway, load, deps, pollMs)
}

/** Loads governance-service data with the same refresh semantics. */
export function useGovData<T>(load: (g: Governance) => Promise<T>, deps: unknown[] = [], pollMs = 0): AsyncState<T> {
  return useLoader(useGateway().governance, load, deps, pollMs)
}

/** Chat-capable model names: from the gateway for platform roles, otherwise from the governance catalog. */
export function useModelNames(): string[] {
  const { roles } = useGateway()
  const direct = hasAnyRole(roles, gatewayRoles)
  const gw = useGatewayData((g) => (direct ? g.models() : Promise.resolve([])), [direct])
  const cat = useGovData((g) => (direct ? Promise.resolve([]) : g.modelCatalog()), [direct])
  return direct ? [...new Set((gw.data ?? []).filter((m) => !m.mode || m.mode === 'chat').map((m) => m.name))] : (cat.data ?? [])
}

/** Runs a mutation with shared busy/error state, enforces read-only roles, and refreshes data. */
export function useAction() {
  const { refresh } = useGateway()
  const writable = useWritable()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const run = useCallback(
    async <T,>(action: () => Promise<T>, success?: string): Promise<{ ok: true; value: T } | { ok: false }> => {
      if (!writable) {
        setError('نقش شما در این بخش فقط دسترسی مشاهده دارد.')
        return { ok: false }
      }
      setBusy(true)
      setError(null)
      try {
        const result = await action()
        if (success) setNotice(success)
        refresh()
        return { ok: true, value: result }
      } catch (e) {
        setError((e as Error).message || 'خطای ناشناخته')
        return { ok: false }
      } finally {
        setBusy(false)
      }
    },
    [refresh, writable],
  )

  const confirmRun = useCallback(
    (message: string, action: () => Promise<unknown>, success: string) => {
      if (window.confirm(message)) void run(action, success)
    },
    [run],
  )

  return { busy, error, setError, notice, setNotice, run, confirmRun }
}
