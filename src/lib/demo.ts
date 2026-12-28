import { activityFromLogs } from './activity'
import type {
  ApiKey,
  BudgetTemplate,
  ChatMessage,
  ChatOptions,
  Credential,
  Customer,
  NewCredential,
  NewPassThrough,
  Observability,
  PassThrough,
  RouterConfig,
  Gateway,
  Guardrail,
  KeyPatch,
  McpServer,
  ModelEntry,
  NewGuardrail,
  NewKey,
  NewMcp,
  NewModel,
  NewTeam,
  NewUser,
  Organization,
  SpendLog,
  Tag,
  Team,
  TeamMember,
  TeamPatch,
  User,
} from './types'

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`

function model(id: string, name: string, provider: string, underlying: string, inC: number, outC: number, mode = 'chat', apiBase: string | null = null): ModelEntry {
  return { id, name, provider, underlying, mode, inputCostPerM: inC, outputCostPerM: outC, apiBase, tpm: null, rpm: null, inDb: true }
}

let models: ModelEntry[] = [
  model('m1', 'gpt-4o', 'openai', 'openai/gpt-4o', 2.5, 10),
  model('m2', 'gpt-4o-mini', 'openai', 'openai/gpt-4o-mini', 0.15, 0.6),
  model('m3', 'claude-sonnet', 'anthropic', 'anthropic/claude-sonnet-4', 3, 15),
  model('m4', 'claude-haiku', 'anthropic', 'anthropic/claude-3-5-haiku', 0.8, 4),
  model('m5', 'gemini-pro', 'gemini', 'gemini/gemini-2.5-pro', 1.25, 10),
  model('m6', 'gemini-flash', 'gemini', 'gemini/gemini-2.5-flash', 0.3, 2.5),
  model('m7', 'text-embedding', 'openai', 'openai/text-embedding-3-small', 0.02, 0, 'embedding'),
  model('m9', 'tts', 'openai', 'openai/tts-1', 15, 0, 'audio_speech'),
  model('m10', 'whisper', 'openai', 'openai/whisper-1', 0, 0, 'audio_transcription'),
  model('m11', 'rerank', 'cohere', 'cohere/rerank-v3.5', 0, 0, 'rerank'),
  model('m8', 'llama-local', 'ollama', 'ollama/llama3.1', 0, 0, 'chat', 'http://10.0.0.12:11434'),
]

function team(id: string, alias: string, ms: string[], maxBudget: number, spend: number, members: number): Team {
  return { id, alias, models: ms, maxBudget, spend, budgetDuration: '30d', blocked: false, members, tpm: null, rpm: 600, organizationId: 'org-1', createdAt: null }
}

let teams: Team[] = [
  team('t-eng', 'فنی و مهندسی', ['gpt-4o', 'claude-sonnet', 'llama-local'], 400, 235, 3),
  team('t-fin', 'واحد مالی', ['gpt-4o-mini'], 200, 157, 2),
  team('t-leg', 'واحد حقوقی', ['llama-local'], 100, 85, 1),
  team('t-mkt', 'Marketing', ['gemini-flash', 'gpt-4o-mini'], 300, 51.6, 2),
]

const members: Record<string, TeamMember[]> = {
  't-eng': [
    { userId: 'u-1', email: 'sara@example.ir', role: 'admin' },
    { userId: 'u-2', email: 'reza@example.ir', role: 'user' },
    { userId: 'u-6', email: 'nima@example.ir', role: 'user' },
  ],
  't-fin': [
    { userId: 'u-3', email: 'maryam@example.ir', role: 'admin' },
    { userId: 'u-7', email: 'ali@example.ir', role: 'user' },
  ],
  't-leg': [{ userId: 'u-4', email: 'hamid@example.ir', role: 'admin' }],
  't-mkt': [
    { userId: 'u-5', email: 'neda@example.ir', role: 'admin' },
    { userId: 'u-8', email: 'kian@example.ir', role: 'user' },
  ],
}

function key(token: string, alias: string, display: string, teamId: string, spend: number, maxBudget: number | null, blocked = false): ApiKey {
  return { token, alias, display, teamId, userId: null, models: [], spend, maxBudget, tpm: null, rpm: null, blocked, expires: null, createdAt: null }
}

let keys: ApiKey[] = [
  key('tok-1', 'eng-backend', 'sk-…a91f', 't-eng', 120.4, 200),
  key('tok-2', 'eng-copilot', 'sk-…7c22', 't-eng', 114.6, null),
  key('tok-3', 'finance-reports', 'sk-…0be4', 't-fin', 157, 200),
  key('tok-4', 'legal-review', 'sk-…41d0', 't-leg', 85, 100),
  key('tok-5', 'marketing-legacy', 'sk-…9e13', 't-mkt', 51.6, null, true),
]

let users: User[] = Object.entries(members).flatMap(([teamId, ms]) =>
  ms.map((m, i) => ({ id: m.userId!, email: m.email, role: m.role === 'admin' && i === 0 && teamId === 't-eng' ? 'proxy_admin' : 'internal_user', spend: 20 + i * 13, maxBudget: null, teams: [teamId], models: [], keyCount: 1, createdAt: null })),
)

let orgs: Organization[] = [{ id: 'org-1', alias: 'سازمان نمونه', models: [], spend: 528.6, maxBudget: 1000, teams: 4, members: 8 }]
let customers: Customer[] = [
  { id: 'portal-user-1042', alias: 'پورتال مشتریان', spend: 12.4, maxBudget: 50, blocked: false },
  { id: 'chatbot-guest', alias: 'دستیار وب‌سایت', spend: 31.9, maxBudget: 40, blocked: false },
]
let budgets: BudgetTemplate[] = [
  { id: 'standard-team', maxBudget: 200, softBudget: 160, tpm: 100000, rpm: 300, duration: '30d' },
  { id: 'pilot-project', maxBudget: 50, softBudget: 40, tpm: 20000, rpm: 60, duration: '7d' },
]
let tags: Tag[] = [
  { name: 'project:crm', description: 'پروژه بازطراحی CRM', models: ['gpt-4o-mini'], spend: 42.3, maxBudget: 100 },
  { name: 'env:production', description: 'ترافیک محیط عملیاتی', models: [], spend: 310.2, maxBudget: null },
]
let guardrails: Guardrail[] = [
  { id: 'g1', name: 'pii-masking', type: 'presidio', mode: 'pre_call', defaultOn: true, inDb: true },
  { id: 'g2', name: 'prompt-injection', type: 'lakera_v2', mode: 'pre_call', defaultOn: true, inDb: true },
  { id: 'g3', name: 'secret-detection', type: 'hide-secrets', mode: 'pre_call', defaultOn: false, inDb: true },
  { id: 'g4', name: 'content-moderation', type: 'openai_moderation', mode: 'post_call', defaultOn: true, inDb: false },
]
let mcp: McpServer[] = [{ id: 'mcp-1', name: 'internal_docs', url: 'https://mcp.example.ir/docs', transport: 'http', description: 'جستجو در اسناد داخلی', status: 'healthy' }]

function makeLogs(): SpendLog[] {
  const pick = [
    ['t-fin', 'gpt-4o-mini'],
    ['t-eng', 'claude-sonnet'],
    ['t-leg', 'llama-local'],
    ['t-mkt', 'gemini-flash'],
    ['t-eng', 'gpt-4o'],
  ] as const
  const out: SpendLog[] = []
  const now = Date.now()
  let seed = 7
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  for (let i = 0; i < 160; i++) {
    const [teamId, m] = pick[i % pick.length]
    const failed = rand() < 0.08
    const prompt = Math.round(rand() * 1500 + 100)
    const completion = failed ? 0 : Math.round(rand() * 1200 + 50)
    const start = now - i * 2.6 * 3600000 - rand() * 3600000
    out.push({
      requestId: `req_${83012 - i}`,
      model: m,
      teamId,
      teamAlias: teams.find((t) => t.id === teamId)?.alias ?? null,
      keyAlias: keys.find((k) => k.teamId === teamId)?.alias ?? null,
      user: null,
      spend: failed || m === 'llama-local' ? 0 : +(rand() * 0.9 + 0.05).toFixed(4),
      tokens: prompt + completion,
      promptTokens: prompt,
      completionTokens: completion,
      status: failed ? 'failure' : 'success',
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + 800 + rand() * 4000).toISOString(),
      error: failed ? (i % 2 ? 'GuardrailRaisedException: PII detected in request' : 'BudgetExceededError: Team budget exceeded') : null,
      messages: [{ role: 'user', content: 'گزارش هزینه‌های فصل گذشته را خلاصه کن.' }],
      response: failed ? null : { choices: [{ message: { role: 'assistant', content: 'خلاصه گزارش: هزینه‌ها نسبت به فصل قبل ۸٪ کاهش داشته است…' } }] },
      cacheHit: !failed && i % 9 === 0,
    })
  }
  return out
}

const logs = makeLogs()

let router: RouterConfig = {
  routingStrategy: 'usage-based-routing-v2',
  numRetries: 2,
  timeout: 60,
  allowedFails: 3,
  cooldownTime: 30,
  fallbacks: [{ model: 'gpt-4o', to: ['claude-sonnet'] }, { model: 'gemini-pro', to: ['gpt-4o'] }],
  contextFallbacks: [{ model: 'gpt-4o-mini', to: ['gemini-flash'] }],
  loaded: true,
}
let credentials: Credential[] = [
  { name: 'openai-prod', provider: 'openai', apiBase: null, createdAt: new Date(Date.now() - 40 * 86400000).toISOString() },
  { name: 'azure-eu', provider: 'azure', apiBase: 'https://aegis-eu.openai.azure.com', createdAt: new Date(Date.now() - 12 * 86400000).toISOString() },
]
let passThrough: PassThrough[] = [{ id: 'pt-1', path: '/cohere', target: 'https://api.cohere.com', headers: ['Authorization'] }]
const observability: Observability = {
  callbacks: [
    { name: 'langfuse', type: 'success_and_failure', variables: ['LANGFUSE_PUBLIC_KEY', 'LANGFUSE_SECRET_KEY', 'LANGFUSE_HOST'] },
    { name: 'prometheus', type: 'success', variables: [] },
  ],
  alerts: [{ name: 'slack', type: 'alerting', variables: ['SLACK_WEBHOOK_URL'] }],
}

export class DemoGateway implements Gateway {
  readonly demo = true

  async health() {
    await wait()
    return { ok: true, version: 'demo', db: 'connected' }
  }
  async systemHealth() {
    await wait()
    return { status: 'healthy', version: 'نمایشی', db: 'connected', cache: 'redis', callbacks: ['langfuse', 'prometheus'], cachePing: { ok: true, detail: 'redis' } }
  }

  async models() {
    await wait()
    return models.map((m) => ({ ...m }))
  }
  async createModel(i: NewModel) {
    await wait()
    const provider = i.model.includes('/') ? i.model.split('/')[0] : 'openai'
    models = [...models, { id: uid('m'), name: i.name, provider, underlying: i.model, mode: i.mode, inputCostPerM: i.inputCostPerM, outputCostPerM: i.outputCostPerM, apiBase: i.apiBase, tpm: i.tpm, rpm: i.rpm, inDb: true }]
  }
  async deleteModel(id: string) {
    await wait()
    models = models.filter((m) => m.id !== id)
  }
  async checkModelHealth(name: string | null) {
    await wait(900)
    const target = name ? models.filter((m) => m.name === name) : models
    return {
      healthy: target.filter((m) => m.name !== 'gemini-pro').map((m) => m.name),
      unhealthy: target.filter((m) => m.name === 'gemini-pro').map((m) => ({ model: m.name, error: 'AuthenticationError: API key not valid (نمونه نمایشی)' })),
    }
  }

  async teams() {
    await wait()
    return teams.map((t) => ({ ...t, members: members[t.id]?.length ?? 0 }))
  }
  async createTeam(i: NewTeam) {
    await wait()
    const id = uid('t')
    members[id] = []
    teams = [...teams, { id, alias: i.alias, models: i.models, maxBudget: i.maxBudget, spend: 0, budgetDuration: i.budgetDuration, blocked: false, members: 0, tpm: i.tpm ?? null, rpm: i.rpm ?? null, organizationId: i.organizationId ?? null, createdAt: new Date().toISOString() }]
  }
  async updateTeam(id: string, p: TeamPatch) {
    await wait()
    teams = teams.map((t) => (t.id === id ? { ...t, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) } : t))
  }
  async setTeamBlocked(id: string, blocked: boolean) {
    await wait()
    teams = teams.map((t) => (t.id === id ? { ...t, blocked } : t))
  }
  async deleteTeam(id: string) {
    await wait()
    teams = teams.filter((t) => t.id !== id)
  }
  async teamMembers(id: string) {
    await wait()
    return [...(members[id] ?? [])]
  }
  async addTeamMember(id: string, m: { email: string | null; userId: string | null; role: string }) {
    await wait()
    members[id] = [...(members[id] ?? []), { userId: m.userId || uid('u'), email: m.email, role: m.role }]
  }
  async removeTeamMember(id: string, m: TeamMember) {
    await wait()
    members[id] = (members[id] ?? []).filter((x) => !(x.userId === m.userId && x.email === m.email))
  }

  async keys() {
    await wait()
    return keys.map((k) => ({ ...k }))
  }
  async createKey(i: NewKey) {
    await wait()
    const secret = `sk-demo-${Math.random().toString(36).slice(2, 14)}`
    keys = [{ token: uid('tok'), alias: i.alias || null, display: `sk-…${secret.slice(-4)}`, teamId: i.teamId, userId: i.userId ?? null, models: i.models, spend: 0, maxBudget: i.maxBudget, tpm: i.tpm ?? null, rpm: i.rpm ?? null, blocked: false, expires: null, createdAt: new Date().toISOString() }, ...keys]
    return secret
  }
  async updateKey(token: string, p: KeyPatch) {
    await wait()
    keys = keys.map((k) => (k.token === token ? { ...k, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) } : k))
  }
  async regenerateKey(token: string) {
    await wait()
    const secret = `sk-demo-${Math.random().toString(36).slice(2, 14)}`
    keys = keys.map((k) => (k.token === token ? { ...k, display: `sk-…${secret.slice(-4)}` } : k))
    return secret
  }
  async setKeyBlocked(token: string, blocked: boolean) {
    await wait()
    keys = keys.map((k) => (k.token === token ? { ...k, blocked } : k))
  }
  async deleteKey(token: string) {
    await wait()
    keys = keys.filter((k) => k.token !== token)
  }

  async users() {
    await wait()
    return { users: users.map((u) => ({ ...u })), total: users.length }
  }
  async createUser(i: NewUser) {
    await wait()
    users = [...users, { id: uid('u'), email: i.email, role: i.role, spend: 0, maxBudget: i.maxBudget, teams: i.teamId ? [i.teamId] : [], models: i.models, keyCount: 0, createdAt: new Date().toISOString() }]
    return null
  }
  async updateUser(id: string, p: { role?: string; maxBudget?: number | null }) {
    await wait()
    users = users.map((u) => (u.id === id ? { ...u, role: p.role ?? u.role, maxBudget: p.maxBudget !== undefined ? p.maxBudget : u.maxBudget } : u))
  }
  async deleteUser(id: string) {
    await wait()
    users = users.filter((u) => u.id !== id)
  }

  async organizations() {
    await wait()
    return orgs.map((o) => ({ ...o }))
  }
  async createOrganization(i: { alias: string; models: string[]; maxBudget: number | null }) {
    await wait()
    orgs = [...orgs, { id: uid('org'), alias: i.alias, models: i.models, spend: 0, maxBudget: i.maxBudget, teams: 0, members: 0 }]
  }
  async deleteOrganization(id: string) {
    await wait()
    orgs = orgs.filter((o) => o.id !== id)
  }

  async customers() {
    await wait()
    return customers.map((c) => ({ ...c }))
  }
  async createCustomer(i: { id: string; alias: string | null; maxBudget: number | null }) {
    await wait()
    customers = [...customers, { id: i.id, alias: i.alias, maxBudget: i.maxBudget, spend: 0, blocked: false }]
  }
  async setCustomerBlocked(id: string, blocked: boolean) {
    await wait()
    customers = customers.map((c) => (c.id === id ? { ...c, blocked } : c))
  }
  async deleteCustomer(id: string) {
    await wait()
    customers = customers.filter((c) => c.id !== id)
  }

  async budgets() {
    await wait()
    return budgets.map((b) => ({ ...b }))
  }
  async createBudget(b: BudgetTemplate) {
    await wait()
    budgets = [...budgets, b]
  }
  async deleteBudget(id: string) {
    await wait()
    budgets = budgets.filter((b) => b.id !== id)
  }

  async tags() {
    await wait()
    return tags.map((t) => ({ ...t }))
  }
  async createTag(i: { name: string; description: string | null; models: string[]; maxBudget: number | null }) {
    await wait()
    tags = [...tags, { ...i, spend: 0 }]
  }
  async deleteTag(name: string) {
    await wait()
    tags = tags.filter((t) => t.name !== name)
  }

  async guardrails() {
    await wait()
    return guardrails.map((g) => ({ ...g }))
  }
  async createGuardrail(i: NewGuardrail) {
    await wait()
    guardrails = [...guardrails, { id: uid('g'), name: i.name, type: i.type, mode: i.mode, defaultOn: i.defaultOn, inDb: true }]
  }
  async deleteGuardrail(id: string) {
    await wait()
    guardrails = guardrails.filter((g) => g.id !== id)
  }

  async mcpServers() {
    await wait()
    return mcp.map((m) => ({ ...m }))
  }
  async createMcpServer(i: NewMcp) {
    await wait()
    mcp = [...mcp, { id: uid('mcp'), name: i.name, url: i.url, transport: i.transport, description: i.description || null, status: 'unknown' }]
  }
  async deleteMcpServer(id: string) {
    await wait()
    mcp = mcp.filter((m) => m.id !== id)
  }

  async logs(days: number) {
    await wait()
    const from = Date.now() - days * 86400000
    return logs.filter((l) => +new Date(l.startTime) >= from)
  }
  async activity(days: number) {
    return activityFromLogs(await this.logs(days), days, false)
  }

  async chat(m: string, messages: ChatMessage[], _o: ChatOptions, onDelta: (t: string) => void, signal: AbortSignal) {
    const last = messages[messages.length - 1]?.content ?? ''
    const reply = `این پاسخ نمایشی از «${m}» است. در حالت نمایشی درخواستی به درگاه مدل‌ها ارسال نمی‌شود. برای گفتگوی واقعی، در «تنظیمات» با حساب سازمانی به سرویس حکمرانی وارد شوید.\n\nپیام شما ${last.length.toLocaleString('fa-IR')} نویسه داشت و از کنترل‌های دسترسی و بودجه عبور کرد.`
    for (const word of reply.split(/(\s+)/)) {
      if (signal.aborted) throw new DOMException('aborted', 'AbortError')
      await wait(20)
      onDelta(word)
    }
    return { cost: 0, tokens: Math.round(reply.length / 3) }
  }
  async embed(_m: string, input: string) {
    await wait(500)
    let s = input.length || 1
    const preview = Array.from({ length: 12 }, () => +(((s = (s * 9301 + 49297) % 233280) / 233280) * 2 - 1).toFixed(5))
    return { dimensions: 1536, preview, tokens: Math.ceil(input.length / 3) }
  }
  async image(): Promise<{ src: string; revisedPrompt: string | null }> {
    await wait(500)
    throw new Error('تولید تصویر در حالت نمایشی در دسترس نیست. در «تنظیمات» به سرویس حکمرانی وارد شوید.')
  }

  async routerConfig() {
    await wait()
    return structuredClone(router)
  }
  async updateRouterConfig(c: RouterConfig) {
    await wait()
    router = structuredClone(c)
  }

  async credentials() {
    await wait()
    return credentials.map((c) => ({ ...c }))
  }
  async createCredential(i: NewCredential) {
    await wait()
    credentials = [...credentials, { name: i.name, provider: i.provider, apiBase: i.apiBase, createdAt: new Date().toISOString() }]
  }
  async deleteCredential(name: string) {
    await wait()
    credentials = credentials.filter((c) => c.name !== name)
  }

  async passThroughEndpoints() {
    await wait()
    return passThrough.map((p) => ({ ...p }))
  }
  async createPassThrough(i: NewPassThrough) {
    await wait()
    passThrough = [...passThrough, { id: uid('pt'), path: i.path, target: i.target, headers: Object.keys(i.headers) }]
  }
  async deletePassThrough(id: string) {
    await wait()
    passThrough = passThrough.filter((p) => p.id !== id)
  }

  async observability() {
    await wait()
    return structuredClone(observability)
  }
  async flushCache() {
    await wait(400)
  }

  async speech(): Promise<Blob> {
    await wait(400)
    throw new Error('تبدیل متن به گفتار در حالت نمایشی در دسترس نیست. در «تنظیمات» به سرویس حکمرانی وارد شوید.')
  }
  async transcribe(_m: string, file: File) {
    await wait(600)
    return `متن نمایشی برای فایل «${file.name}». در حالت نمایشی فایل صوتی به درگاه مدل‌ها ارسال نمی‌شود.`
  }
  async rerank(_m: string, query: string, documents: string[]) {
    await wait(400)
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return documents
      .map((text, index) => {
        const hits = words.filter((w) => text.toLowerCase().includes(w)).length
        return { index, text, score: +(words.length ? hits / words.length : 0).toFixed(3) }
      })
      .sort((a, b) => b.score - a.score)
  }
}
