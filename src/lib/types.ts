export type ModelEntry = {
  id: string
  name: string
  provider: string
  underlying: string
  mode: string
  inputCostPerM: number | null
  outputCostPerM: number | null
  apiBase: string | null
  tpm: number | null
  rpm: number | null
  /** Stored in the LiteLLM database (editable) vs. defined in config.yaml. */
  inDb: boolean
}

export type Team = {
  id: string
  alias: string
  models: string[]
  maxBudget: number | null
  spend: number
  budgetDuration: string | null
  blocked: boolean
  members: number
  tpm: number | null
  rpm: number | null
  organizationId: string | null
  createdAt: string | null
}

export type TeamMember = { userId: string | null; email: string | null; role: string }

export type ApiKey = {
  token: string
  alias: string | null
  display: string
  teamId: string | null
  userId: string | null
  models: string[]
  spend: number
  maxBudget: number | null
  tpm: number | null
  rpm: number | null
  blocked: boolean
  expires: string | null
  createdAt: string | null
}

export type User = {
  id: string
  email: string | null
  role: string
  spend: number
  maxBudget: number | null
  teams: string[]
  models: string[]
  keyCount: number
  createdAt: string | null
}

export type Organization = {
  id: string
  alias: string
  models: string[]
  spend: number
  maxBudget: number | null
  teams: number
  members: number
}

export type BudgetTemplate = {
  id: string
  maxBudget: number | null
  softBudget: number | null
  tpm: number | null
  rpm: number | null
  duration: string | null
}

export type Customer = { id: string; alias: string | null; spend: number; maxBudget: number | null; blocked: boolean }

export type Tag = { name: string; description: string | null; models: string[]; spend: number; maxBudget: number | null }

export type McpServer = { id: string; name: string; url: string; transport: string; description: string | null; status: string | null }

export type SpendLog = {
  requestId: string
  model: string
  teamId: string | null
  teamAlias: string | null
  keyAlias: string | null
  user: string | null
  spend: number
  tokens: number
  promptTokens: number
  completionTokens: number
  status: 'success' | 'failure'
  startTime: string
  endTime: string | null
  error: string | null
  messages: unknown
  response: unknown
  cacheHit: boolean
}

export type Guardrail = { id: string | null; name: string; type: string; mode: string; defaultOn: boolean; inDb: boolean }

export type DailyPoint = { date: string; spend: number; requests: number; failed: number; tokens: number }

export type Activity = {
  daily: DailyPoint[]
  byModel: { model: string; spend: number; requests: number; tokens: number }[]
  totals: { spend: number; requests: number; failed: number; tokens: number }
  /** True when totals were derived from a capped sample of spend logs. */
  sampled: boolean
}

export type Health = { ok: boolean; version: string | null; db: string | null }

export type SystemHealth = {
  status: string
  version: string | null
  db: string | null
  cache: string | null
  callbacks: string[]
  cachePing: { ok: boolean; detail: string } | null
}

export type ModelHealth = { healthy: string[]; unhealthy: { model: string; error: string }[] }

export type ChatMessage = { role: 'user' | 'assistant' | 'system'; content: string }
export type ChatOptions = { temperature: number | null; maxTokens: number | null; apiKey: string | null }
export type ChatResult = { cost: number | null; tokens: number | null }

export type NewTeam = { alias: string; maxBudget: number | null; models: string[]; budgetDuration: string | null; tpm?: number | null; rpm?: number | null; organizationId?: string | null }
export type TeamPatch = { alias?: string; maxBudget?: number | null; models?: string[]; tpm?: number | null; rpm?: number | null }
export type NewKey = { alias: string; teamId: string | null; userId?: string | null; models: string[]; maxBudget: number | null; duration: string | null; tpm?: number | null; rpm?: number | null }
export type KeyPatch = { alias?: string | null; models?: string[]; maxBudget?: number | null; tpm?: number | null; rpm?: number | null; teamId?: string | null }
export type NewUser = { email: string; role: string; maxBudget: number | null; models: string[]; teamId: string | null }
export type NewModel = { name: string; model: string; apiBase: string | null; apiKey: string | null; apiVersion: string | null; inputCostPerM: number | null; outputCostPerM: number | null; tpm: number | null; rpm: number | null; mode: string }
export type NewGuardrail = { name: string; type: string; mode: string; defaultOn: boolean; extra: Record<string, string> }
export type NewMcp = { name: string; url: string; transport: string; description: string; authType: string }

export type Fallback = { model: string; to: string[] }
export type RouterConfig = {
  routingStrategy: string
  numRetries: number | null
  timeout: number | null
  allowedFails: number | null
  cooldownTime: number | null
  fallbacks: Fallback[]
  contextFallbacks: Fallback[]
  /** False when the backend did not report its current values. */
  loaded: boolean
}
export type Credential = { name: string; provider: string; apiBase: string | null; createdAt: string | null }
export type NewCredential = { name: string; provider: string; apiKey: string; apiBase: string | null; apiVersion: string | null }
export type PassThrough = { id: string; path: string; target: string; headers: string[] }
export type NewPassThrough = { path: string; target: string; headers: Record<string, string> }
export type Integration = { name: string; type: string; variables: string[] }
export type Observability = { callbacks: Integration[]; alerts: Integration[] }
export type RerankHit = { index: number; score: number; text: string }

export interface Gateway {
  readonly demo: boolean
  health(): Promise<Health>
  systemHealth(): Promise<SystemHealth>

  models(): Promise<ModelEntry[]>
  createModel(input: NewModel): Promise<void>
  deleteModel(id: string): Promise<void>
  checkModelHealth(model: string | null): Promise<ModelHealth>

  teams(): Promise<Team[]>
  createTeam(input: NewTeam): Promise<void>
  updateTeam(teamId: string, patch: TeamPatch): Promise<void>
  setTeamBlocked(teamId: string, blocked: boolean): Promise<void>
  deleteTeam(teamId: string): Promise<void>
  teamMembers(teamId: string): Promise<TeamMember[]>
  addTeamMember(teamId: string, member: { email: string | null; userId: string | null; role: string }): Promise<void>
  removeTeamMember(teamId: string, member: TeamMember): Promise<void>

  keys(): Promise<ApiKey[]>
  createKey(input: NewKey): Promise<string>
  updateKey(token: string, patch: KeyPatch): Promise<void>
  regenerateKey(token: string): Promise<string>
  setKeyBlocked(token: string, blocked: boolean): Promise<void>
  deleteKey(token: string): Promise<void>

  users(): Promise<{ users: User[]; total: number }>
  createUser(input: NewUser): Promise<string | null>
  updateUser(id: string, patch: { role?: string; maxBudget?: number | null }): Promise<void>
  deleteUser(id: string): Promise<void>

  organizations(): Promise<Organization[]>
  createOrganization(input: { alias: string; models: string[]; maxBudget: number | null }): Promise<void>
  deleteOrganization(id: string): Promise<void>

  customers(): Promise<Customer[]>
  createCustomer(input: { id: string; alias: string | null; maxBudget: number | null }): Promise<void>
  setCustomerBlocked(id: string, blocked: boolean): Promise<void>
  deleteCustomer(id: string): Promise<void>

  budgets(): Promise<BudgetTemplate[]>
  createBudget(input: BudgetTemplate): Promise<void>
  deleteBudget(id: string): Promise<void>

  tags(): Promise<Tag[]>
  createTag(input: { name: string; description: string | null; models: string[]; maxBudget: number | null }): Promise<void>
  deleteTag(name: string): Promise<void>

  guardrails(): Promise<Guardrail[]>
  createGuardrail(input: NewGuardrail): Promise<void>
  deleteGuardrail(id: string): Promise<void>

  mcpServers(): Promise<McpServer[]>
  createMcpServer(input: NewMcp): Promise<void>
  deleteMcpServer(id: string): Promise<void>

  routerConfig(): Promise<RouterConfig>
  updateRouterConfig(config: RouterConfig): Promise<void>

  credentials(): Promise<Credential[]>
  createCredential(input: NewCredential): Promise<void>
  deleteCredential(name: string): Promise<void>

  passThroughEndpoints(): Promise<PassThrough[]>
  createPassThrough(input: NewPassThrough): Promise<void>
  deletePassThrough(id: string): Promise<void>

  observability(): Promise<Observability>
  flushCache(): Promise<void>

  logs(days: number): Promise<SpendLog[]>
  activity(days: number): Promise<Activity>

  chat(model: string, messages: ChatMessage[], options: ChatOptions, onDelta: (text: string) => void, signal: AbortSignal): Promise<ChatResult>
  embed(model: string, input: string, apiKey: string | null): Promise<{ dimensions: number; preview: number[]; tokens: number | null }>
  image(model: string, prompt: string, size: string, apiKey: string | null): Promise<{ src: string; revisedPrompt: string | null }>
  speech(model: string, input: string, voice: string, apiKey: string | null): Promise<Blob>
  transcribe(model: string, file: File, apiKey: string | null): Promise<string>
  rerank(model: string, query: string, documents: string[], apiKey: string | null): Promise<RerankHit[]>
}
