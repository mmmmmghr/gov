import { activityFromLogs, emptyDays } from './activity'
import type {
  Activity,
  ApiKey,
  BudgetTemplate,
  ChatMessage,
  ChatOptions,
  ChatResult,
  Credential,
  Customer,
  Fallback,
  Integration,
  NewCredential,
  NewPassThrough,
  Observability,
  PassThrough,
  RerankHit,
  RouterConfig,
  Gateway,
  Guardrail,
  Health,
  KeyPatch,
  McpServer,
  ModelEntry,
  ModelHealth,
  NewGuardrail,
  NewKey,
  NewMcp,
  NewModel,
  NewTeam,
  NewUser,
  Organization,
  SpendLog,
  SystemHealth,
  Tag,
  Team,
  TeamMember,
  TeamPatch,
  User,
} from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any

export class GatewayError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Machine-readable `error.code` from the governance service, when present. */
    readonly code?: string,
  ) {
    super(message)
  }
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function nullableNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function ymd(d: Date) {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/** Extracts a list from the various envelope shapes LiteLLM endpoints return. */
function list(body: Raw, ...keys: string[]): Raw[] {
  if (Array.isArray(body)) return body
  for (const k of keys) if (Array.isArray(body?.[k])) return body[k]
  if (Array.isArray(body?.data)) return body.data
  return []
}

/** Drops undefined values so partial updates don't overwrite fields. */
function compact<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

function errorMessage(body: Raw, fallback: string): string {
  if (!body) return fallback
  if (typeof body === 'string') return body.slice(0, 300)
  const e = body.error ?? body.detail ?? body
  if (typeof e === 'string') return e
  if (Array.isArray(e)) return e.map((x) => x?.msg ?? JSON.stringify(x)).join('؛ ')
  if (typeof e?.message === 'string') return e.message
  if (typeof e?.error === 'string') return e.error
  return fallback
}

/** Direct client for the LiteLLM Proxy management and OpenAI-compatible APIs. */
export class LiteLLMGateway implements Gateway {
  readonly demo = false
  private readonly base: string

  constructor(
    baseUrl: string,
    private readonly apiKey: string,
  ) {
    this.base = baseUrl.trim().replace(/\/+$/, '')
  }

  private async request<T = Raw>(path: string, init: RequestInit & { key?: string | null } = {}): Promise<T> {
    const { key, ...rest } = init
    let res: Response
    try {
      res = await fetch(`${this.base}${path}`, {
        ...rest,
        headers: { Authorization: `Bearer ${key || this.apiKey}`, 'Content-Type': 'application/json', ...(rest.headers ?? {}) },
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new GatewayError('اتصال به سرویس حکمرانی برقرار نشد. آدرس سرویس، دسترسی شبکه و تنظیمات CORS سرویس را بررسی کنید.', 0)
    }
    const text = await res.text()
    let body: Raw = null
    try {
      body = text ? JSON.parse(text) : null
    } catch {
      body = text
    }
    if (!res.ok) {
      let msg = errorMessage(body, `خطای ${res.status}`)
      if (res.status === 401 || res.status === 403) msg = `کلید دسترسی نامعتبر است یا مجوز کافی ندارد. ${msg === `خطای ${res.status}` ? '' : `(${msg})`}`.trim()
      if (res.status === 404) msg = 'این قابلیت در نسخهٔ درگاه مدل‌ها در دسترس نیست یا یافت نشد.'
      throw new GatewayError(msg, res.status)
    }
    return body as T
  }

  /** Sends a non-JSON request (audio, multipart) and returns the raw response. */
  private async raw(path: string, init: RequestInit, key: string | null): Promise<Response> {
    let res: Response
    try {
      res = await fetch(`${this.base}${path}`, { ...init, headers: { Authorization: `Bearer ${key || this.apiKey}`, ...(init.headers ?? {}) } })
    } catch {
      throw new GatewayError('اتصال به سرویس حکمرانی برقرار نشد.', 0)
    }
    if (!res.ok) {
      const text = await res.text()
      let body: Raw = text
      try {
        body = JSON.parse(text)
      } catch {
        /* plain text */
      }
      throw new GatewayError(errorMessage(body, `خطای ${res.status}`), res.status)
    }
    return res
  }

  private post(path: string, body: unknown, key?: string | null) {
    return this.request(path, { method: 'POST', body: JSON.stringify(body), key })
  }

  private del(path: string, body?: unknown) {
    return this.request(path, { method: 'DELETE', body: body === undefined ? undefined : JSON.stringify(body) })
  }

  /* ---------- Health ---------- */

  async health(): Promise<Health> {
    const info = await this.request('/health/readiness')
    // Readiness is unauthenticated; confirm the key separately.
    await this.request('/key/list?page=1&size=1')
    return { ok: true, version: info?.litellm_version ?? null, db: info?.db ?? null }
  }

  async systemHealth(): Promise<SystemHealth> {
    const info = await this.request('/health/readiness')
    let cachePing: SystemHealth['cachePing'] = null
    try {
      const c = await this.request('/cache/ping')
      cachePing = { ok: c?.status === 'healthy', detail: c?.cache_type ?? c?.status ?? '—' }
    } catch (e) {
      cachePing = { ok: false, detail: (e as Error).message }
    }
    return {
      status: info?.status ?? 'unknown',
      version: info?.litellm_version ?? null,
      db: info?.db ?? null,
      cache: info?.cache ?? null,
      callbacks: info?.success_callbacks ?? [],
      cachePing,
    }
  }

  /* ---------- Models ---------- */

  async models(): Promise<ModelEntry[]> {
    const rows = list(await this.request('/model/info'))
    return rows.map((m, i) => {
      const params = m.litellm_params ?? {}
      const info = m.model_info ?? {}
      const underlying: string = params.model ?? m.model_name
      const provider: string = info.litellm_provider ?? (underlying.includes('/') ? underlying.split('/')[0] : 'openai')
      const inCost = nullableNum(params.input_cost_per_token ?? info.input_cost_per_token)
      const outCost = nullableNum(params.output_cost_per_token ?? info.output_cost_per_token)
      return {
        id: String(info.id ?? `${m.model_name}-${i}`),
        name: m.model_name,
        provider,
        underlying,
        mode: info.mode ?? 'chat',
        inputCostPerM: inCost === null ? null : inCost * 1e6,
        outputCostPerM: outCost === null ? null : outCost * 1e6,
        apiBase: params.api_base ?? null,
        tpm: nullableNum(params.tpm ?? info.tpm),
        rpm: nullableNum(params.rpm ?? info.rpm),
        inDb: Boolean(info.db_model),
      }
    })
  }

  async createModel(input: NewModel) {
    await this.post('/model/new', {
      model_name: input.name,
      litellm_params: compact({
        model: input.model,
        api_base: input.apiBase || undefined,
        api_key: input.apiKey || undefined,
        api_version: input.apiVersion || undefined,
        input_cost_per_token: input.inputCostPerM === null ? undefined : input.inputCostPerM / 1e6,
        output_cost_per_token: input.outputCostPerM === null ? undefined : input.outputCostPerM / 1e6,
        tpm: input.tpm ?? undefined,
        rpm: input.rpm ?? undefined,
      }),
      model_info: { mode: input.mode },
    })
  }

  async deleteModel(id: string) {
    await this.post('/model/delete', { id })
  }

  async checkModelHealth(model: string | null): Promise<ModelHealth> {
    const body = await this.request(`/health${model ? `?model=${encodeURIComponent(model)}` : ''}`)
    const name = (e: Raw) => e?.model_name ?? e?.litellm_params?.model ?? e?.model ?? '—'
    return {
      healthy: list(body, 'healthy_endpoints').map(name),
      unhealthy: (body?.unhealthy_endpoints ?? []).map((e: Raw) => ({ model: name(e), error: String(e?.error ?? 'نامشخص').split('\n')[0].slice(0, 240) })),
    }
  }

  /* ---------- Teams ---------- */

  async teams(): Promise<Team[]> {
    const rows = list(await this.request('/team/list'), 'teams')
    return rows.map((t) => ({
      id: t.team_id,
      alias: t.team_alias ?? t.team_id,
      models: t.models ?? [],
      maxBudget: nullableNum(t.max_budget),
      spend: num(t.spend),
      budgetDuration: t.budget_duration ?? null,
      blocked: Boolean(t.blocked),
      members: (t.members_with_roles ?? t.members ?? []).length,
      tpm: nullableNum(t.tpm_limit),
      rpm: nullableNum(t.rpm_limit),
      organizationId: t.organization_id ?? null,
      createdAt: t.created_at ?? null,
    }))
  }

  async createTeam(input: NewTeam) {
    await this.post('/team/new', compact({
      team_alias: input.alias,
      max_budget: input.maxBudget ?? undefined,
      models: input.models,
      budget_duration: input.budgetDuration ?? undefined,
      tpm_limit: input.tpm ?? undefined,
      rpm_limit: input.rpm ?? undefined,
      organization_id: input.organizationId ?? undefined,
    }))
  }

  async updateTeam(teamId: string, p: TeamPatch) {
    await this.post('/team/update', compact({ team_id: teamId, team_alias: p.alias, max_budget: p.maxBudget, models: p.models, tpm_limit: p.tpm, rpm_limit: p.rpm }))
  }

  async setTeamBlocked(teamId: string, blocked: boolean) {
    await this.post(blocked ? '/team/block' : '/team/unblock', { team_id: teamId })
  }

  async deleteTeam(teamId: string) {
    await this.post('/team/delete', { team_ids: [teamId] })
  }

  async teamMembers(teamId: string): Promise<TeamMember[]> {
    const body = await this.request(`/team/info?team_id=${encodeURIComponent(teamId)}`)
    const info = body?.team_info ?? body
    return (info?.members_with_roles ?? []).map((m: Raw) => ({ userId: m.user_id ?? null, email: m.user_email ?? null, role: m.role ?? 'user' }))
  }

  async addTeamMember(teamId: string, m: { email: string | null; userId: string | null; role: string }) {
    await this.post('/team/member_add', { team_id: teamId, member: compact({ role: m.role, user_email: m.email || undefined, user_id: m.userId || undefined }) })
  }

  async removeTeamMember(teamId: string, m: TeamMember) {
    await this.post('/team/member_delete', compact({ team_id: teamId, user_id: m.userId ?? undefined, user_email: m.userId ? undefined : (m.email ?? undefined) }))
  }

  /* ---------- Keys ---------- */

  async keys(): Promise<ApiKey[]> {
    const rows = list(await this.request('/key/list?return_full_object=true&size=100&page=1'), 'keys')
    return rows
      .filter((k) => typeof k === 'object' && k)
      .map((k) => ({
        token: k.token ?? k.key,
        alias: k.key_alias ?? null,
        display: k.key_name ?? (k.token ? `…${String(k.token).slice(-6)}` : '—'),
        teamId: k.team_id ?? null,
        userId: k.user_id ?? null,
        models: k.models ?? [],
        spend: num(k.spend),
        maxBudget: nullableNum(k.max_budget),
        tpm: nullableNum(k.tpm_limit),
        rpm: nullableNum(k.rpm_limit),
        blocked: Boolean(k.blocked),
        expires: k.expires ?? null,
        createdAt: k.created_at ?? null,
      }))
  }

  async createKey(input: NewKey): Promise<string> {
    const body = await this.post('/key/generate', compact({
      key_alias: input.alias || undefined,
      team_id: input.teamId ?? undefined,
      user_id: input.userId ?? undefined,
      models: input.models,
      max_budget: input.maxBudget ?? undefined,
      duration: input.duration ?? undefined,
      tpm_limit: input.tpm ?? undefined,
      rpm_limit: input.rpm ?? undefined,
    }))
    return body?.key ?? ''
  }

  async updateKey(token: string, p: KeyPatch) {
    await this.post('/key/update', compact({ key: token, key_alias: p.alias, models: p.models, max_budget: p.maxBudget, tpm_limit: p.tpm, rpm_limit: p.rpm, team_id: p.teamId }))
  }

  async regenerateKey(token: string): Promise<string> {
    const body = await this.post(`/key/${encodeURIComponent(token)}/regenerate`, {})
    return body?.key ?? ''
  }

  async setKeyBlocked(token: string, blocked: boolean) {
    await this.post(blocked ? '/key/block' : '/key/unblock', { key: token })
  }

  async deleteKey(token: string) {
    await this.post('/key/delete', { keys: [token] })
  }

  /* ---------- Users ---------- */

  async users() {
    const body = await this.request('/user/list?page=1&page_size=100')
    const rows = list(body, 'users')
    return {
      total: typeof body?.total === 'number' ? body.total : rows.length,
      users: rows.map(
        (u): User => ({
          id: u.user_id,
          email: u.user_email ?? null,
          role: u.user_role ?? 'internal_user',
          spend: num(u.spend),
          maxBudget: nullableNum(u.max_budget),
          teams: u.teams ?? [],
          models: u.models ?? [],
          keyCount: num(u.key_count ?? u.keys?.length),
          createdAt: u.created_at ?? null,
        }),
      ),
    }
  }

  async createUser(input: NewUser) {
    const body = await this.post('/user/new', compact({
      user_email: input.email,
      user_role: input.role,
      max_budget: input.maxBudget ?? undefined,
      models: input.models.length ? input.models : undefined,
      teams: input.teamId ? [input.teamId] : undefined,
      auto_create_key: false,
    }))
    return body?.key ?? null
  }

  async updateUser(id: string, p: { role?: string; maxBudget?: number | null }) {
    await this.post('/user/update', compact({ user_id: id, user_role: p.role, max_budget: p.maxBudget }))
  }

  async deleteUser(id: string) {
    await this.post('/user/delete', { user_ids: [id] })
  }

  /* ---------- Organizations ---------- */

  async organizations(): Promise<Organization[]> {
    return list(await this.request('/organization/list')).map((o) => ({
      id: o.organization_id,
      alias: o.organization_alias ?? o.organization_id,
      models: o.models ?? [],
      spend: num(o.spend),
      maxBudget: nullableNum(o.litellm_budget_table?.max_budget ?? o.max_budget),
      teams: (o.teams ?? []).length,
      members: (o.members ?? []).length,
    }))
  }

  async createOrganization(input: { alias: string; models: string[]; maxBudget: number | null }) {
    await this.post('/organization/new', compact({ organization_alias: input.alias, models: input.models, max_budget: input.maxBudget ?? undefined }))
  }

  async deleteOrganization(id: string) {
    await this.del('/organization/delete', { organization_ids: [id] })
  }

  /* ---------- Customers (end users) ---------- */

  async customers(): Promise<Customer[]> {
    return list(await this.request('/customer/list')).map((c) => ({
      id: c.user_id,
      alias: c.alias ?? null,
      spend: num(c.spend),
      maxBudget: nullableNum(c.litellm_budget_table?.max_budget ?? c.max_budget),
      blocked: Boolean(c.blocked),
    }))
  }

  async createCustomer(input: { id: string; alias: string | null; maxBudget: number | null }) {
    await this.post('/customer/new', compact({ user_id: input.id, alias: input.alias ?? undefined, max_budget: input.maxBudget ?? undefined }))
  }

  async setCustomerBlocked(id: string, blocked: boolean) {
    await this.post(blocked ? '/customer/block' : '/customer/unblock', { user_ids: [id] })
  }

  async deleteCustomer(id: string) {
    await this.post('/customer/delete', { user_ids: [id] })
  }

  /* ---------- Budgets ---------- */

  async budgets(): Promise<BudgetTemplate[]> {
    return list(await this.request('/budget/list')).map((b) => ({
      id: b.budget_id,
      maxBudget: nullableNum(b.max_budget),
      softBudget: nullableNum(b.soft_budget),
      tpm: nullableNum(b.tpm_limit),
      rpm: nullableNum(b.rpm_limit),
      duration: b.budget_duration ?? null,
    }))
  }

  async createBudget(b: BudgetTemplate) {
    await this.post('/budget/new', compact({
      budget_id: b.id,
      max_budget: b.maxBudget ?? undefined,
      soft_budget: b.softBudget ?? undefined,
      tpm_limit: b.tpm ?? undefined,
      rpm_limit: b.rpm ?? undefined,
      budget_duration: b.duration ?? undefined,
    }))
  }

  async deleteBudget(id: string) {
    await this.post('/budget/delete', { id })
  }

  /* ---------- Tags ---------- */

  async tags(): Promise<Tag[]> {
    const body = await this.request('/tag/list')
    const rows = Array.isArray(body) ? body : body && typeof body === 'object' && !Array.isArray(body.data) ? Object.values(body) : list(body)
    return (rows as Raw[]).map((t) => ({
      name: t.name,
      description: t.description ?? null,
      models: t.models ?? [],
      spend: num(t.spend),
      maxBudget: nullableNum(t.litellm_budget_table?.max_budget ?? t.max_budget),
    }))
  }

  async createTag(input: { name: string; description: string | null; models: string[]; maxBudget: number | null }) {
    await this.post('/tag/new', compact({ name: input.name, description: input.description ?? undefined, models: input.models, max_budget: input.maxBudget ?? undefined }))
  }

  async deleteTag(name: string) {
    await this.post('/tag/delete', { name })
  }

  /* ---------- Guardrails ---------- */

  async guardrails(): Promise<Guardrail[]> {
    const rows = list(await this.request('/guardrails/list'), 'guardrails')
    return rows.map((g) => {
      const p = g.litellm_params ?? g.guardrail_info ?? {}
      return {
        id: g.guardrail_id ?? null,
        name: g.guardrail_name,
        type: p.guardrail ?? '—',
        mode: Array.isArray(p.mode) ? p.mode.join('، ') : (p.mode ?? '—'),
        defaultOn: Boolean(p.default_on),
        inDb: Boolean(g.guardrail_id) && g.guardrail_definition_location !== 'config',
      }
    })
  }

  async createGuardrail(input: NewGuardrail) {
    await this.post('/guardrails', {
      guardrail: {
        guardrail_name: input.name,
        litellm_params: { guardrail: input.type, mode: input.mode, default_on: input.defaultOn, ...input.extra },
        guardrail_info: {},
      },
    })
  }

  async deleteGuardrail(id: string) {
    await this.del(`/guardrails/${encodeURIComponent(id)}`)
  }

  /* ---------- MCP ---------- */

  async mcpServers(): Promise<McpServer[]> {
    return list(await this.request('/v1/mcp/server'), 'servers').map((s) => ({
      id: s.server_id,
      name: s.server_name ?? s.alias ?? s.server_id,
      url: s.url ?? '—',
      transport: s.transport ?? 'http',
      description: s.description ?? null,
      status: s.status ?? null,
    }))
  }

  async createMcpServer(input: NewMcp) {
    await this.post('/v1/mcp/server', compact({
      server_name: input.name,
      alias: input.name,
      url: input.url,
      transport: input.transport,
      description: input.description || undefined,
      auth_type: input.authType === 'none' ? undefined : input.authType,
    }))
  }

  async deleteMcpServer(id: string) {
    await this.del(`/v1/mcp/server/${encodeURIComponent(id)}`)
  }

  /* ---------- Router ---------- */

  async routerConfig(): Promise<RouterConfig> {
    const toFallbacks = (v: Raw): Fallback[] =>
      (Array.isArray(v) ? v : []).flatMap((o: Raw) => Object.entries<Raw>(o ?? {}).map(([model, to]) => ({ model, to: Array.isArray(to) ? to : [String(to)] })))
    let r: Raw = null
    try {
      const body = await this.request('/router/settings')
      r = body?.current_values ?? body?.router_settings ?? body
    } catch (e) {
      if (e instanceof GatewayError && (e.status === 401 || e.status === 403)) throw e
    }
    return {
      routingStrategy: r?.routing_strategy ?? 'simple-shuffle',
      numRetries: nullableNum(r?.num_retries),
      timeout: nullableNum(r?.timeout),
      allowedFails: nullableNum(r?.allowed_fails),
      cooldownTime: nullableNum(r?.cooldown_time),
      fallbacks: toFallbacks(r?.fallbacks),
      contextFallbacks: toFallbacks(r?.context_window_fallbacks),
      loaded: Boolean(r),
    }
  }

  async updateRouterConfig(c: RouterConfig) {
    const fromFallbacks = (f: Fallback[]) => f.filter((x) => x.model && x.to.length).map((x) => ({ [x.model]: x.to }))
    await this.post('/config/update', {
      router_settings: compact({
        routing_strategy: c.routingStrategy,
        num_retries: c.numRetries ?? undefined,
        timeout: c.timeout ?? undefined,
        allowed_fails: c.allowedFails ?? undefined,
        cooldown_time: c.cooldownTime ?? undefined,
        fallbacks: fromFallbacks(c.fallbacks),
        context_window_fallbacks: fromFallbacks(c.contextFallbacks),
      }),
    })
  }

  /* ---------- Credentials ---------- */

  async credentials(): Promise<Credential[]> {
    return list(await this.request('/credentials'), 'credentials').map((c) => ({
      name: c.credential_name,
      provider: c.credential_info?.custom_llm_provider ?? c.credential_values?.custom_llm_provider ?? '—',
      apiBase: c.credential_values?.api_base ?? null,
      createdAt: c.created_at ?? c.credential_info?.created_at ?? null,
    }))
  }

  async createCredential(i: NewCredential) {
    await this.post('/credentials', {
      credential_name: i.name,
      credential_values: compact({ api_key: i.apiKey, api_base: i.apiBase ?? undefined, api_version: i.apiVersion ?? undefined }),
      credential_info: { custom_llm_provider: i.provider },
    })
  }

  async deleteCredential(name: string) {
    await this.del(`/credentials/${encodeURIComponent(name)}`)
  }

  /* ---------- Pass-through endpoints ---------- */

  async passThroughEndpoints(): Promise<PassThrough[]> {
    return list(await this.request('/config/pass_through_endpoint'), 'endpoints').map((e) => ({
      id: e.id ?? e.path,
      path: e.path,
      target: e.target,
      headers: Object.keys(e.headers ?? {}),
    }))
  }

  async createPassThrough(i: NewPassThrough) {
    await this.post('/config/pass_through_endpoint', { path: i.path, target: i.target, headers: i.headers })
  }

  async deletePassThrough(id: string) {
    await this.del(`/config/pass_through_endpoint?endpoint_id=${encodeURIComponent(id)}`)
  }

  /* ---------- Observability ---------- */

  async observability(): Promise<Observability> {
    const body = await this.request('/get/config/callbacks')
    const map = (x: Raw): Integration => ({ name: x.name, type: x.type ?? 'success_and_failure', variables: Object.keys(x.variables ?? {}) })
    return { callbacks: list(body, 'callbacks').map(map), alerts: (Array.isArray(body?.alerts) ? body.alerts : []).map(map) }
  }

  async flushCache() {
    await this.post('/cache/flushall', {})
  }

  /* ---------- Logs & usage ---------- */

  async logs(days: number): Promise<SpendLog[]> {
    const end = new Date()
    const start = new Date(end.getTime() - days * 86400000)
    const endNext = new Date(end.getTime() + 86400000)
    let rows: Raw[] = []
    try {
      const q = new URLSearchParams({ start_date: `${ymd(start)} 00:00:00`, end_date: `${ymd(endNext)} 00:00:00`, page: '1', page_size: '100' })
      rows = list(await this.request(`/spend/logs/ui?${q}`))
    } catch (e) {
      if (e instanceof GatewayError && (e.status === 401 || e.status === 403)) throw e
      const q = new URLSearchParams({ start_date: ymd(start), end_date: ymd(endNext) })
      rows = list(await this.request(`/spend/logs?${q}`))
    }
    return rows
      .map((l): SpendLog => {
        const meta = l.metadata ?? {}
        const status = l.status === 'failure' || meta.status === 'failure' ? 'failure' : 'success'
        const err = meta.error_information
        return {
          requestId: l.request_id,
          model: l.model_group || l.model || '—',
          teamId: l.team_id || meta.user_api_key_team_id || null,
          teamAlias: meta.user_api_key_team_alias ?? null,
          keyAlias: meta.user_api_key_alias ?? null,
          user: l.user || l.end_user || meta.user_api_key_user_id || null,
          spend: num(l.spend),
          tokens: num(l.total_tokens),
          promptTokens: num(l.prompt_tokens),
          completionTokens: num(l.completion_tokens),
          status,
          startTime: l.startTime ?? l.start_time,
          endTime: l.endTime ?? l.end_time ?? null,
          error: err ? [err.error_class, err.error_message].filter(Boolean).join(': ') || null : null,
          messages: l.messages ?? null,
          response: l.response ?? null,
          cacheHit: l.cache_hit === 'True' || l.cache_hit === true,
        }
      })
      .sort((a, b) => +new Date(b.startTime) - +new Date(a.startTime))
  }

  async activity(days: number): Promise<Activity> {
    const end = new Date()
    const start = new Date(end.getTime() - (days - 1) * 86400000)
    try {
      const q = new URLSearchParams({ start_date: ymd(start), end_date: ymd(end), page_size: '1000' })
      const body = await this.request(`/user/daily/activity?${q}`)
      if (!Array.isArray(body?.results)) throw new Error('unsupported')
      const byDate = new Map(emptyDays(days).map((d) => [d, { date: d, spend: 0, requests: 0, failed: 0, tokens: 0 }]))
      const models = new Map<string, { model: string; spend: number; requests: number; tokens: number }>()
      const totals = { spend: 0, requests: 0, failed: 0, tokens: 0 }
      for (const r of body.results as Raw[]) {
        const m = r.metrics ?? {}
        const date = String(r.date).slice(0, 10)
        const point = byDate.get(date) ?? { date, spend: 0, requests: 0, failed: 0, tokens: 0 }
        point.spend += num(m.spend)
        point.requests += num(m.api_requests)
        point.failed += num(m.failed_requests)
        point.tokens += num(m.total_tokens)
        byDate.set(date, point)
        totals.spend += num(m.spend)
        totals.requests += num(m.api_requests)
        totals.failed += num(m.failed_requests)
        totals.tokens += num(m.total_tokens)
        for (const [name, entry] of Object.entries<Raw>(r.breakdown?.model_groups ?? r.breakdown?.models ?? {})) {
          const em = entry.metrics ?? {}
          const cur = models.get(name) ?? { model: name, spend: 0, requests: 0, tokens: 0 }
          cur.spend += num(em.spend)
          cur.requests += num(em.api_requests)
          cur.tokens += num(em.total_tokens)
          models.set(name, cur)
        }
      }
      return {
        daily: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-days),
        byModel: [...models.values()].sort((a, b) => b.requests - a.requests),
        totals,
        sampled: false,
      }
    } catch (e) {
      if (e instanceof GatewayError && (e.status === 401 || e.status === 403)) throw e
      const logs = await this.logs(days)
      return activityFromLogs(logs, days, logs.length >= 100)
    }
  }

  /* ---------- Inference ---------- */

  async chat(model: string, messages: ChatMessage[], o: ChatOptions, onDelta: (t: string) => void, signal: AbortSignal): Promise<ChatResult> {
    let res: Response
    try {
      res = await fetch(`${this.base}/v1/chat/completions`, {
        method: 'POST',
        signal,
        headers: { Authorization: `Bearer ${o.apiKey || this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(compact({
          model,
          messages,
          stream: true,
          stream_options: { include_usage: true },
          temperature: o.temperature ?? undefined,
          max_tokens: o.maxTokens ?? undefined,
        })),
      })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      throw new GatewayError('اتصال به سرویس حکمرانی برقرار نشد.', 0)
    }
    if (!res.ok || !res.body) {
      const text = await res.text()
      let body: Raw = text
      try {
        body = JSON.parse(text)
      } catch {
        /* plain text */
      }
      throw new GatewayError(errorMessage(body, `خطای ${res.status}`), res.status)
    }
    const headerCost = nullableNum(res.headers.get('x-litellm-response-cost'))
    let tokens: number | null = null
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.trim().startsWith('data:')) continue
        const data = line.trim().replace(/^data:\s*/, '')
        if (!data || data === '[DONE]') continue
        try {
          const chunk = JSON.parse(data)
          if (chunk.error) throw new GatewayError(errorMessage(chunk, 'خطا در پاسخ مدل'), 500)
          const delta = chunk.choices?.[0]?.delta?.content
          if (delta) onDelta(delta)
          if (chunk.usage?.total_tokens) tokens = chunk.usage.total_tokens
        } catch (e) {
          if (e instanceof GatewayError) throw e
        }
      }
    }
    return { cost: headerCost, tokens }
  }

  async embed(model: string, input: string, apiKey: string | null) {
    const body = await this.post('/v1/embeddings', { model, input }, apiKey)
    const vec: number[] = body?.data?.[0]?.embedding ?? []
    return { dimensions: vec.length, preview: vec.slice(0, 12), tokens: nullableNum(body?.usage?.total_tokens) }
  }

  async image(model: string, prompt: string, size: string, apiKey: string | null) {
    const body = await this.post('/v1/images/generations', { model, prompt, size, n: 1 }, apiKey)
    const img = body?.data?.[0] ?? {}
    const src = img.url ?? (img.b64_json ? `data:image/png;base64,${img.b64_json}` : '')
    if (!src) throw new GatewayError('مدل تصویری برنگرداند.', 500)
    return { src, revisedPrompt: img.revised_prompt ?? null }
  }

  async speech(model: string, input: string, voice: string, apiKey: string | null) {
    const res = await this.raw('/v1/audio/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, input, voice }) }, apiKey)
    return res.blob()
  }

  async transcribe(model: string, file: File, apiKey: string | null) {
    const form = new FormData()
    form.append('model', model)
    form.append('file', file)
    const body = await (await this.raw('/v1/audio/transcriptions', { method: 'POST', body: form }, apiKey)).json()
    return String(body?.text ?? '')
  }

  async rerank(model: string, query: string, documents: string[], apiKey: string | null): Promise<RerankHit[]> {
    const body = await this.post('/v1/rerank', { model, query, documents }, apiKey)
    return list(body, 'results')
      .map((r) => ({ index: num(r.index), score: num(r.relevance_score ?? r.score), text: documents[num(r.index)] ?? '' }))
      .sort((a, b) => b.score - a.score)
  }
}
