/* Types for the governance service API (base /v1). */

export type Role = 'owner' | 'platform_admin' | 'risk_officer' | 'finance' | 'manager' | 'auditor'

export type Me = {
  id: string
  name: string
  email: string
  /** Primary console role (for labels and scoping); null when the account has no console role. */
  role: Role | null
  /** Every console role the account holds; permissions are the union. */
  roles: Role[]
  levelId: string | null
  teamIds: string[]
  /** Teams this person manages (middle managers see only these). */
  managedTeamIds: string[]
}

export type Decision = 'allow' | 'attest' | 'approval' | 'block'

export type Level = {
  id: string
  name: string
  rank: number
  /** Scores 0..allowUpTo pass freely. */
  allowUpTo: number
  /** ..attestUpTo pass after the user accepts responsibility. */
  attestUpTo: number
  /** ..approvalUpTo need manager approval; above is blocked. */
  approvalUpTo: number
  /** Maximum accumulated risk debt before attestations require approval. */
  debtCap: number
  models: string[]
  members: number
}

export type PolicyScope = { type: 'org' | 'team' | 'level' | 'project'; ids: string[] }
export type PolicyCondition = { kind: 'keyword' | 'regex' | 'pii' | 'project' | 'classifier' | 'score'; value: string }
export type PolicyAction = 'block' | 'mask' | 'approval' | 'attest' | 'route_local' | 'log'
export type Severity = 'low' | 'medium' | 'high' | 'critical'
export type PolicyStatus = 'draft' | 'pending_review' | 'published' | 'archived'
export type PolicyVersion = { version: number; at: string; by: string; note: string }

export type Policy = {
  id: string
  name: string
  description: string
  scope: PolicyScope
  condition: PolicyCondition
  action: PolicyAction
  severity: Severity
  status: PolicyStatus
  version: number
  versions: PolicyVersion[]
  /** First approver of a pending publication (two-person rule). */
  reviewRequestedBy: string | null
  updatedAt: string
}

export type Simulation = {
  policyId: string
  days: number
  scanned: number
  matched: number
  byDecision: Record<Decision, number>
  byTeam: { team: string; matched: number }[]
  samples: { eventId: string; at: string; team: string; excerpt: string; before: Decision; after: Decision }[]
}

export type Sensitivity = 'internal' | 'confidential' | 'secret' | 'top_secret'
export type Project = {
  id: string
  kind: 'project' | 'topic'
  name: string
  aliases: string[]
  sensitivity: Sensitivity
  members: string[]
  description: string
}

export type GateLayer = { id: string; label: string; description: string; enabled: boolean }
export type GatekeeperConfig = {
  source: 'local' | 'api'
  model: string
  endpoint: string
  failMode: 'closed' | 'open'
  timeoutMs: number
  layers: GateLayer[]
}

export type Reason = { code: string; label: string; severity: Severity; start?: number; end?: number }
export type Evaluation = {
  evaluationId: string
  score: number
  decision: Decision
  reasons: Reason[]
  matchedPolicies: { id: string; name: string }[]
  alternatives: ('mask' | 'local_model' | 'rewrite')[]
  suggestedModel?: string
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired'
export type Approval = {
  id: string
  evaluationId: string
  user: string
  team: string
  teamId: string
  level: string
  model: string
  score: number
  reasons: string[]
  reason: string
  status: ApprovalStatus
  createdAt: string
  decidedBy: string | null
  note: string | null
  expiresAt: string | null
}

export type Attestation = {
  id: string
  user: string
  team: string
  model: string
  score: number
  policy: string | null
  justification: string
  debtAdded: number
  createdAt: string
}

export type LedgerEntry = {
  id: string
  kind: 'user' | 'team'
  name: string
  team: string | null
  teamId: string | null
  level: string | null
  debt: number
  cap: number
  attestations: number
  approvals: number
  blocks: number
  avgScore: number
  requests: number
  costToman: number
  /** Daily debt for the last 14 days, oldest first. */
  trend: number[]
}

export type GovEvent = {
  id: string
  at: string
  user: string
  team: string
  teamId: string
  level: string
  model: string
  score: number
  decision: Decision
  reasons: { label: string; severity: Severity }[]
  policy: { id: string; name: string; version: number } | null
  attestation: string | null
}
export type EventFilter = { user?: string; teamId?: string; decision?: Decision | ''; minScore?: number; maxScore?: number; days: number }
export type Revealed = { prompt: string; response: string | null }
/**
 * Two-person reveal: the first request waits for a second authorised person; that person's call
 * records the approval; the requester then receives the content once.
 */
export type RevealResult = ({ status: 'revealed' } & Revealed) | { status: 'pending_second' } | { status: 'second_recorded' }

export type AdminChange = { id: string; at: string; actor: string; role: Role; action: string; target: string; detail: string }

export type RoutingRule = {
  id: string
  name: string
  priority: number
  condition: 'sensitivity' | 'task' | 'budget' | 'team' | 'score'
  value: string
  target: string
  enabled: boolean
}

export type Recipe = {
  id: string
  name: string
  description: string
  trigger: string
  split: 'none' | 'by_subtask' | 'by_sensitivity' | 'by_language'
  models: string[]
  merge: 'synthesize' | 'vote' | 'concat' | 'best'
  mergeModel: string
  enabled: boolean
}

export type CostCenter = { id: string; code: string; name: string; owner: string; parentId: string | null; teamIds: string[] }
export type FinBudget = {
  id: string
  name: string
  scope: 'org' | 'cost_center' | 'team'
  scopeId: string | null
  parentId: string | null
  amount: number
  period: 'monthly' | 'quarterly' | 'yearly'
  alerts: number[]
  spent: number
}
export type LocalPrice = { model: string; inputPerM: number; outputPerM: number }
export type Rates = { usdToToman: number; updatedAt: string; source: 'manual' | 'auto'; history: { date: string; rate: number }[]; localModels: LocalPrice[] }
export type ChargebackRow = { costCenter: string; code: string; team: string; requests: number; tokens: number; costUsd: number; costToman: number; share: number }
export type Invoice = { id: string; number: string; period: string; costCenter: string; amount: number; status: 'draft' | 'issued' | 'paid'; issuedAt: string | null }
export type FinanceSummary = {
  period: string
  spendToman: number
  spendUsd: number
  budgetToman: number
  forecastToman: number
  localShare: number
  byCostCenter: { name: string; spend: number; budget: number }[]
  daily: { date: string; spend: number }[]
}

export type KnowledgeSource = { id: string; name: string; kind: 'events' | 'policies' | 'logs' | 'documents' | 'finance'; enabled: boolean; items: number; updatedAt: string | null }
export type CopilotMessage = { role: 'user' | 'assistant'; content: string }
export type PolicyDraft = Omit<Policy, 'id' | 'status' | 'version' | 'versions' | 'reviewRequestedBy' | 'updatedAt'>

export type IdentityConfig = {
  sso: {
    enabled: boolean
    protocol: 'oidc' | 'saml'
    oidc: { issuer: string; clientId: string; clientSecretSet: boolean; scopes: string }
    saml: { entityId: string; ssoUrl: string; metadataUrl: string; certificateSet: boolean }
    enforce: boolean
  }
  ldap: {
    enabled: boolean
    url: string
    bindDn: string
    bindPasswordSet: boolean
    baseDn: string
    userFilter: string
    groupFilter: string
    managerAttribute: string
    syncIntervalMin: number
    tls: boolean
  }
  scim: { enabled: boolean; tokenSet: boolean }
}
/** Write-only secrets are sent separately and never returned. */
export type IdentitySecrets = { oidcClientSecret?: string; samlCertificate?: string; ldapBindPassword?: string }
export type SyncStatus = { running: boolean; lastRun: string | null; users: number; groups: number; errors: string[] }
export type Mapping = {
  id: string
  source: 'group' | 'attribute'
  match: string
  teamId: string | null
  levelId: string | null
  role: Role | null
}

export type Crud<T extends { id: string }> = {
  list(): Promise<T[]>
  save(item: T): Promise<T>
  remove(id: string): Promise<void>
}

export interface Governance {
  readonly demo: boolean
  me(): Promise<Me>
  /** Model names known to the organization (GET /v1/models). */
  modelCatalog(): Promise<string[]>
  /** Organization teams (GET /v1/teams), available to every governance role. */
  teams(): Promise<{ id: string; name: string }[]>

  levels: Crud<Level>
  policies: Crud<Policy>
  simulatePolicy(id: string, days: number): Promise<Simulation>
  /** First call records a review request; a second, different admin publishes. */
  publishPolicy(id: string): Promise<Policy>
  projects: Crud<Project>

  gatekeeper(): Promise<GatekeeperConfig>
  saveGatekeeper(c: GatekeeperConfig): Promise<void>
  evaluate(text: string, model: string): Promise<Evaluation>

  approvals(scope: 'team' | 'all'): Promise<Approval[]>
  decideApproval(id: string, decision: 'approve' | 'reject', note: string, expiresInHours: number | null): Promise<void>
  attestations(): Promise<Attestation[]>
  riskLedger(scope: 'user' | 'team'): Promise<LedgerEntry[]>

  events(f: EventFilter): Promise<GovEvent[]>
  reveal(id: string, reason: string): Promise<RevealResult>
  adminChanges(days: number): Promise<AdminChange[]>

  routingRules: Crud<RoutingRule>
  recipes: Crud<Recipe>

  financeSummary(): Promise<FinanceSummary>
  costCenters: Crud<CostCenter>
  finBudgets: Crud<FinBudget>
  rates(): Promise<Rates>
  saveRates(r: Rates): Promise<void>
  chargeback(period: string): Promise<ChargebackRow[]>
  invoices(): Promise<Invoice[]>
  issueInvoice(period: string): Promise<void>

  knowledge: Crud<KnowledgeSource>
  copilot(messages: CopilotMessage[], onDelta: (t: string) => void, onDraft: (p: PolicyDraft) => void, signal: AbortSignal): Promise<void>

  identity(): Promise<IdentityConfig>
  saveIdentity(c: IdentityConfig, secrets: IdentitySecrets): Promise<void>
  rotateScimToken(): Promise<string>
  syncStatus(): Promise<SyncStatus>
  runSync(): Promise<void>
  mappings: Crud<Mapping>
}
