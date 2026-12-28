import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DemoGateway } from './demo'
import { DemoGovernance, setDemoRole } from './gov-demo'
import type { Governance, Me, Role } from './gov-types'
import { HttpGovernance } from './governance'
import { LiteLLMGateway } from './litellm'
import type { Gateway } from './types'

/**
 * service: organizational SSO session against the governance service; gateway admin calls go
 *          through its /v1/admin/gateway proxy so the backend master key never reaches the browser.
 * direct:  development only — master key held in memory for this tab, never persisted.
 */
export type Connection =
  | { mode: 'service'; serviceUrl: string; token: string; expiresAt: number | null; email?: string | null }
  | { mode: 'direct'; baseUrl: string; apiKey: string }

export type Preferences = {
  /** Toman per USD; 0 shows USD. */
  rate: number
  orgName: string
}

const SESSION_KEY = 'aegis.session'
const SERVICE_URL_KEY = 'aegis.serviceUrl'
const PREF_KEY = 'aegis.preferences'
const LEGACY_KEY = 'aegis.connection'

export function savedServiceUrl() {
  return localStorage.getItem(SERVICE_URL_KEY) ?? ''
}
export function rememberServiceUrl(url: string) {
  localStorage.setItem(SERVICE_URL_KEY, url.trim().replace(/\/+$/, ''))
}

/** Reads the SSO redirect fragment (#sso_token=…&expires_in=…) once, then cleans the URL. */
function takeSsoRedirect(): Connection | null {
  const hash = window.location.hash.replace(/^#/, '')
  if (!hash.includes('sso_token=')) return null
  const q = new URLSearchParams(hash)
  const token = q.get('sso_token')
  const serviceUrl = savedServiceUrl()
  history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/overview`)
  if (!token || !serviceUrl) return null
  const exp = Number(q.get('expires_in'))
  const c: Connection = { mode: 'service', serviceUrl, token, expiresAt: Number.isFinite(exp) && exp > 0 ? Date.now() + exp * 1000 : null }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(c))
  return c
}

function loadConnection(): Connection | null {
  // Earlier versions persisted the master key; drop it.
  localStorage.removeItem(LEGACY_KEY)
  sessionStorage.removeItem(LEGACY_KEY)
  const redirected = takeSsoRedirect()
  if (redirected) return redirected
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const c = JSON.parse(raw) as Connection
    if (c.mode !== 'service' || (c.expiresAt && c.expiresAt < Date.now())) {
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
  disconnect: (notice?: string) => void
  sessionNotice: string | null
  me: Me | null
  /** False until the first profile request settles. */
  meLoaded: boolean
  role: Role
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
  const [meLoaded, setMeLoaded] = useState(false)
  const [sessionNotice, setSessionNotice] = useState<string | null>(null)
  const demoRef = useRef<DemoGateway>(new DemoGateway())
  const demoGovRef = useRef<DemoGovernance>(new DemoGovernance())

  const disconnect = useCallback((notice?: string) => {
    sessionStorage.removeItem(SESSION_KEY)
    setConnection(null)
    setSessionNotice(notice ?? null)
    setVersion((v) => v + 1)
  }, [])

  const gateway = useMemo<Gateway>(() => {
    if (connection?.mode === 'service') return new LiteLLMGateway(`${connection.serviceUrl}/v1/admin/gateway`, connection.token)
    if (connection?.mode === 'direct') return new LiteLLMGateway(connection.baseUrl, connection.apiKey)
    return demoRef.current
  }, [connection])

  const governance = useMemo<Governance>(
    () =>
      connection?.mode === 'service'
        ? new HttpGovernance(connection.serviceUrl, connection.token, () => disconnect('نشست ورود سازمانی منقضی شد. دوباره وارد شوید.'))
        : demoGovRef.current,
    [connection, disconnect],
  )

  useEffect(() => {
    let cancelled = false
    governance
      .me()
      .then((m) => {
        if (!cancelled) setMe(m)
      })
      .catch(() => {
        if (!cancelled) setMe(null)
      })
      .finally(() => {
        if (!cancelled) setMeLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [governance, version])

  useEffect(() => {
    if (connection?.mode !== 'service' || !connection.expiresAt) return
    const ms = connection.expiresAt - Date.now()
    const id = setTimeout(() => disconnect('نشست ورود سازمانی منقضی شد. دوباره وارد شوید.'), Math.max(0, ms))
    return () => clearTimeout(id)
  }, [connection, disconnect])

  const connect = useCallback((c: Connection) => {
    sessionStorage.removeItem(SESSION_KEY)
    if (c.mode === 'service') {
      rememberServiceUrl(c.serviceUrl)
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(c))
    }
    setSessionNotice(null)
    setConnection(c)
    setVersion((v) => v + 1)
  }, [])

  const switchDemoRole = useCallback((r: Role) => {
    setDemoRole(r)
    setVersion((v) => v + 1)
  }, [])

  const setPrefs = useCallback((p: Preferences) => {
    localStorage.setItem(PREF_KEY, JSON.stringify(p))
    setPrefsState(p)
  }, [])

  const refresh = useCallback(() => setVersion((v) => v + 1), [])
  const role: Role = me?.role ?? (connection?.mode === 'direct' ? 'platform_admin' : 'auditor')

  const value = useMemo(
    () => ({ gateway, governance, connection, connect, disconnect, sessionNotice, me, meLoaded, role, switchDemoRole, prefs, setPrefs, version, refresh }),
    [gateway, governance, connection, connect, disconnect, sessionNotice, me, meLoaded, role, switchDemoRole, prefs, setPrefs, version, refresh],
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
  const { role } = useGateway()
  const direct = role === 'owner' || role === 'platform_admin'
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
