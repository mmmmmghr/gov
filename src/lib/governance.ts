import type {
  AdminChange,
  Approval,
  Attestation,
  ChargebackRow,
  CopilotMessage,
  Crud,
  EventFilter,
  Evaluation,
  FinanceSummary,
  GatekeeperConfig,
  GovEvent,
  Governance,
  IdentityConfig,
  IdentitySecrets,
  Invoice,
  KnowledgeSource,
  Level,
  Mapping,
  Project,
  Recipe,
  RoutingRule,
  CostCenter,
  FinBudget,
  LedgerEntry,
  Me,
  Policy,
  PolicyDraft,
  Rates,
  RevealResult,
  Simulation,
  SyncStatus,
} from './gov-types'
import { GatewayError } from './litellm'
import { consoleRoles, toConsoleRole } from './roles'

/* eslint-disable @typescript-eslint/no-explicit-any */

function message(body: any, status: number): string {
  if (status === 401) return 'نشست ورود سازمانی منقضی شده است. دوباره وارد شوید.'
  if (status === 403) return 'نقش شما اجازه این کار را ندارد.'
  if (status === 404) return 'این قابلیت در سرویس حکمرانی فعال نیست.'
  const e = body?.error ?? body?.detail ?? body?.message ?? body
  if (typeof e === 'string') return e.slice(0, 300)
  if (typeof e?.message === 'string') return e.message
  return `خطای ${status}`
}

/** Parses an SSE body line by line and hands each JSON payload to `onEvent`. */
export async function readSse(res: Response, onEvent: (data: any, event: string | null) => void) {
  if (!res.body) return
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event: string | null = null
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const raw of lines) {
      const line = raw.trim()
      if (!line) {
        event = null
        continue
      }
      if (line.startsWith('event:')) {
        event = line.slice(6).trim()
        continue
      }
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (!data || data === '[DONE]') continue
      try {
        onEvent(JSON.parse(data), event)
      } catch {
        /* ignore malformed chunk */
      }
    }
  }
}

/** Client for the governance service, authenticated with the SSO session token. */
export class HttpGovernance implements Governance {
  readonly demo = false
  private readonly base: string

  constructor(
    serviceUrl: string,
    private readonly token: string,
    private readonly onUnauthorized: () => void,
  ) {
    this.base = serviceUrl.trim().replace(/\/+$/, '')
  }

  private async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response
    try {
      res = await fetch(`${this.base}${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new GatewayError('اتصال به سرویس حکمرانی برقرار نشد. آدرس سرویس و دسترسی شبکه را بررسی کنید.', 0)
    }
    if (!res.ok) {
      const text = await res.text()
      let body: any = text
      try {
        body = JSON.parse(text)
      } catch {
        /* plain text */
      }
      if (res.status === 401) this.onUnauthorized()
      throw new GatewayError(message(body, res.status), res.status, typeof body?.error?.code === 'string' ? body.error.code : undefined)
    }
    return res
  }

  private async json<T = any>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetch(path, init)
    const text = await res.text()
    return (text ? JSON.parse(text) : null) as T
  }

  private send<T = any>(method: string, path: string, body?: unknown) {
    return this.json<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })
  }

  private items<T>(body: any): T[] {
    if (Array.isArray(body)) return body
    return body?.items ?? body?.data ?? []
  }

  private crud<T extends { id: string }>(path: string): Crud<T> {
    return {
      list: async () => this.items<T>(await this.json(path)),
      save: (item) => (item.id ? this.send<T>('PUT', `${path}/${encodeURIComponent(item.id)}`, item) : this.send<T>('POST', path, item)),
      remove: async (id) => {
        await this.send('DELETE', `${path}/${encodeURIComponent(id)}`)
      },
    }
  }

  /**
   * The service declares the console role (`role`); the console does not derive it. `roles[]`
   * only widens permissions with other roles the same account holds. No declared role means no access.
   */
  async me(): Promise<Me> {
    const raw = await this.json('/v1/me')
    const role = toConsoleRole(raw?.role)
    const roles = role ? [...new Set([role, ...consoleRoles(raw?.roles)])] : []
    const teamIds: string[] = Array.isArray(raw?.teamIds) ? raw.teamIds : raw?.teamId ? [raw.teamId] : []
    return {
      id: String(raw?.id ?? ''),
      name: raw?.name ?? raw?.displayName ?? raw?.email ?? '—',
      email: raw?.email ?? '',
      role,
      roles,
      levelId: raw?.levelId ?? raw?.level?.id ?? null,
      teamIds,
      managedTeamIds: Array.isArray(raw?.managedTeamIds) ? raw.managedTeamIds : [],
    }
  }
  async teams() {
    return this.items<{ id: string; name: string }>(await this.json('/v1/teams'))
  }
  async modelCatalog() {
    return this.items<{ id: string }>(await this.json('/v1/models')).map((m) => m.id)
  }

  levels = this.crud<Level>('/v1/levels')
  policies = this.crud<Policy>('/v1/policies')
  projects = this.crud<Project>('/v1/projects')
  routingRules = this.crud<RoutingRule>('/v1/routing/rules')
  recipes = this.crud<Recipe>('/v1/orchestration/recipes')
  costCenters = this.crud<CostCenter>('/v1/finance/cost-centers')
  finBudgets = this.crud<FinBudget>('/v1/finance/budgets')
  knowledge = this.crud<KnowledgeSource>('/v1/knowledge/sources')
  mappings = this.crud<Mapping>('/v1/identity/mappings')

  simulatePolicy(id: string, days: number) {
    return this.send<Simulation>('POST', `/v1/policies/${encodeURIComponent(id)}/simulate`, { days })
  }
  publishPolicy(id: string) {
    return this.send<Policy>('POST', `/v1/policies/${encodeURIComponent(id)}/publish`, {})
  }

  gatekeeper() {
    return this.json<GatekeeperConfig>('/v1/gate/config')
  }
  async saveGatekeeper(c: GatekeeperConfig) {
    await this.send('PUT', '/v1/gate/config', c)
  }
  evaluate(text: string, model: string) {
    return this.send<Evaluation>('POST', '/v1/gate/evaluate', { text, model, dryRun: true })
  }

  async approvals(scope: 'team' | 'all') {
    return this.items<Approval>(await this.json(`/v1/approvals?scope=${scope}`))
  }
  async decideApproval(id: string, decision: 'approve' | 'reject', note: string, expiresInHours: number | null) {
    await this.send('POST', `/v1/approvals/${encodeURIComponent(id)}/decision`, { decision, note, expiresInHours: expiresInHours ?? undefined })
  }
  async attestations() {
    return this.items<Attestation>(await this.json('/v1/attestations'))
  }
  async riskLedger(scope: 'user' | 'team') {
    return this.items<LedgerEntry>(await this.json(`/v1/risk-ledger?scope=${scope}`))
  }

  async events(f: EventFilter) {
    const q = new URLSearchParams({ days: String(f.days) })
    if (f.user) q.set('user', f.user)
    if (f.teamId) q.set('team', f.teamId)
    if (f.decision) q.set('decision', f.decision)
    if (f.minScore !== undefined) q.set('minScore', String(f.minScore))
    if (f.maxScore !== undefined) q.set('maxScore', String(f.maxScore))
    return this.items<GovEvent>(await this.json(`/v1/events?${q}`))
  }
  async reveal(id: string, reason: string): Promise<RevealResult> {
    try {
      const res = await this.fetch(`/v1/events/${encodeURIComponent(id)}/reveal`, { method: 'POST', body: JSON.stringify({ reason }) })
      if (res.status === 202) return { status: 'second_recorded' }
      const body = await res.json()
      return { status: 'revealed', prompt: String(body?.prompt ?? ''), response: body?.response ?? null }
    } catch (e) {
      if (e instanceof GatewayError && e.status === 409 && e.code === 'second_approval_required') return { status: 'pending_second' }
      throw e
    }
  }
  async adminChanges(days: number) {
    return this.items<AdminChange>(await this.json(`/v1/audit/admin-changes?days=${days}`))
  }

  financeSummary() {
    return this.json<FinanceSummary>('/v1/finance/summary')
  }
  rates() {
    return this.json<Rates>('/v1/finance/rates')
  }
  async saveRates(r: Rates) {
    await this.send('PUT', '/v1/finance/rates', r)
  }
  async chargeback(period: string) {
    return this.items<ChargebackRow>(await this.json(`/v1/finance/chargeback?period=${encodeURIComponent(period)}`))
  }
  async invoices() {
    return this.items<Invoice>(await this.json('/v1/finance/invoices'))
  }
  async issueInvoice(period: string) {
    await this.send('POST', '/v1/finance/invoices', { period })
  }

  async copilot(messages: CopilotMessage[], onDelta: (t: string) => void, onDraft: (p: PolicyDraft) => void, signal: AbortSignal) {
    const res = await this.fetch('/v1/copilot/chat', { method: 'POST', signal, body: JSON.stringify({ messages, stream: true }) })
    await readSse(res, (d, event) => {
      const type = d?.type ?? event
      if (type === 'policy_draft' && d.policy) return onDraft(d.policy)
      const text = d?.text ?? d?.delta ?? d?.choices?.[0]?.delta?.content
      if (typeof text === 'string') onDelta(text)
    })
  }

  identity() {
    return this.json<IdentityConfig>('/v1/identity/config')
  }
  async saveIdentity(c: IdentityConfig, secrets: IdentitySecrets) {
    await this.send('PUT', '/v1/identity/config', { ...c, secrets })
  }
  async rotateScimToken() {
    const r = await this.send<{ token: string }>('POST', '/v1/identity/scim/token', {})
    return r.token
  }
  syncStatus() {
    return this.json<SyncStatus>('/v1/identity/sync')
  }
  async runSync() {
    await this.send('POST', '/v1/identity/sync', {})
  }
}

/** Exact console address the service redirects back to; its origin must be in SSO_REDIRECT_ORIGINS. */
export function consoleRedirectUri() {
  return `${window.location.origin}${window.location.pathname}`
}

/**
 * Server-side sign-in: the service runs OIDC + PKCE with the identity provider and returns an opaque,
 * revocable session to `#sso_token=…&expires_in=…` (or `#sso_error=…`).
 */
export function ssoStartUrl(serviceUrl: string) {
  return `${serviceUrl.trim().replace(/\/+$/, '')}/v1/auth/sso/start?redirect_uri=${encodeURIComponent(consoleRedirectUri())}`
}

/**
 * Outcome of `POST /v1/auth/logout`. `revoked` is true only when the service explicitly answers
 * 2xx `{ revoked: true }`. A bare `{ ok: true }` only acknowledges the request: the service also
 * returns it for tokens it cannot revoke (anything that is not a `gs_` session). Network failure,
 * timeout, 401 and other statuses are unconfirmed too. This says nothing about the
 * identity-provider session, which the service does not end.
 */
export type LogoutOutcome = { revoked: true } | { revoked: false; reason: string }

const LOGOUT_TIMEOUT_MS = 8000
/** Prefix of the service's own revocable console sessions (contract v1). */
const SESSION_PREFIX = 'gs_'

export async function serviceLogout(serviceUrl: string, token: string): Promise<LogoutOutcome> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), LOGOUT_TIMEOUT_MS)
  try {
    const res = await fetch(`${serviceUrl.trim().replace(/\/+$/, '')}/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      signal: ctrl.signal,
    })
    const body = (await res.json().catch(() => null)) as { ok?: unknown; revoked?: unknown } | null
    if (res.ok && body?.revoked === true) return { revoked: true }
    if (!token.startsWith(SESSION_PREFIX)) return { revoked: false, reason: 'توکن واردشده نشست قابل ابطال سرویس نیست و تا زمان انقضای خود معتبر می‌ماند' }
    if (res.status === 401) return { revoked: false, reason: 'سرویس این نشست را نپذیرفت؛ شاید پیش‌تر منقضی یا باطل شده باشد، اما ابطال آن تأیید نشد' }
    if (res.ok && body?.revoked === false) return { revoked: false, reason: 'سرویس اعلام کرد نشستی برای ابطال نیافت' }
    if (res.ok) return { revoked: false, reason: 'سرویس فقط دریافت درخواست خروج را اعلام کرد، نه ابطال نشست' }
    return { revoked: false, reason: `سرویس خطای ${res.status} برگرداند` }
  } catch {
    return { revoked: false, reason: ctrl.signal.aborted ? `سرویس در ${LOGOUT_TIMEOUT_MS / 1000} ثانیه پاسخ نداد` : 'ارتباط با سرویس برقرار نشد' }
  } finally {
    clearTimeout(timer)
  }
}
