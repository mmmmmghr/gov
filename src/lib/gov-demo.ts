import type {
  AdminChange,
  Approval,
  Attestation,
  ChargebackRow,
  CopilotMessage,
  CostCenter,
  Crud,
  Decision,
  EventFilter,
  Evaluation,
  FinBudget,
  FinanceSummary,
  GatekeeperConfig,
  GovEvent,
  Governance,
  IdentityConfig,
  Invoice,
  KnowledgeSource,
  LedgerEntry,
  Level,
  Mapping,
  Me,
  Policy,
  PolicyDraft,
  Project,
  Rates,
  RevealResult,
  Reason,
  Recipe,
  Role,
  RoutingRule,
  Severity,
  SyncStatus,
} from './gov-types'

const wait = (ms = 180) => new Promise((r) => setTimeout(r, ms))
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`
const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString()
const clone = <T,>(v: T): T => structuredClone(v)

/* ---------- People & org ---------- */

export const demoTeams: Record<string, string> = { 't-eng': 'فنی و مهندسی', 't-fin': 'واحد مالی', 't-leg': 'واحد حقوقی', 't-mkt': 'Marketing' }

const people = [
  { email: 'sara@example.ir', name: 'سارا احمدی', team: 't-eng', level: 'lv-3' },
  { email: 'reza@example.ir', name: 'رضا کریمی', team: 't-eng', level: 'lv-2' },
  { email: 'nima@example.ir', name: 'نیما رستمی', team: 't-eng', level: 'lv-1' },
  { email: 'maryam@example.ir', name: 'مریم حسینی', team: 't-fin', level: 'lv-3' },
  { email: 'ali@example.ir', name: 'علی موسوی', team: 't-fin', level: 'lv-1' },
  { email: 'hamid@example.ir', name: 'حمید نوری', team: 't-leg', level: 'lv-4' },
  { email: 'neda@example.ir', name: 'ندا صالحی', team: 't-mkt', level: 'lv-3' },
  { email: 'kian@example.ir', name: 'کیان شریفی', team: 't-mkt', level: 'lv-1' },
]

const roleNames: Record<Role, string> = {
  owner: 'پرستو امینی',
  platform_admin: 'سارا احمدی',
  risk_officer: 'حمید نوری',
  finance: 'مریم حسینی',
  manager: 'ندا صالحی',
  auditor: 'بهرام فاضلی',
}

/** Events with a pending two-person reveal request (demo). */
const revealRequests = new Set<string>()
let demoRole: Role = (localStorage.getItem('aegis.demoRole') as Role) || 'owner'
export function setDemoRole(r: Role) {
  demoRole = r
  localStorage.setItem('aegis.demoRole', r)
}
export function getDemoRole() {
  return demoRole
}

/* ---------- Seed data ---------- */

let levels: Level[] = [
  { id: 'lv-1', name: 'کارشناس', rank: 1, allowUpTo: 25, attestUpTo: 45, approvalUpTo: 65, debtCap: 120, models: ['gpt-4o-mini', 'gemini-flash', 'llama-local'], members: 3 },
  { id: 'lv-2', name: 'کارشناس ارشد', rank: 2, allowUpTo: 35, attestUpTo: 55, approvalUpTo: 75, debtCap: 200, models: ['gpt-4o-mini', 'gpt-4o', 'gemini-flash', 'claude-haiku', 'llama-local'], members: 1 },
  { id: 'lv-3', name: 'مدیر میانی', rank: 3, allowUpTo: 45, attestUpTo: 65, approvalUpTo: 85, debtCap: 320, models: ['gpt-4o', 'gpt-4o-mini', 'claude-sonnet', 'gemini-pro', 'gemini-flash', 'llama-local'], members: 3 },
  { id: 'lv-4', name: 'مدیر ارشد', rank: 4, allowUpTo: 55, attestUpTo: 75, approvalUpTo: 92, debtCap: 500, models: [], members: 1 },
]

const v = (version: number, h: number, by: string, note: string) => ({ version, at: ago(h), by, note })
let policies: Policy[] = [
  {
    id: 'pol-1', name: 'جلوگیری از افشای پروژه سیمرغ', description: 'هر اشاره به پروژه سیمرغ یا نام‌های مستعار آن خارج از اعضای مجاز مسدود شود.',
    scope: { type: 'org', ids: [] }, condition: { kind: 'project', value: 'prj-1' }, action: 'block', severity: 'critical',
    status: 'published', version: 3, versions: [v(1, 900, 'حمید نوری', 'نسخه اولیه'), v(2, 400, 'حمید نوری', 'افزودن نام مستعار «SMR»'), v(3, 72, 'پرستو امینی', 'اعمال روی همه سطوح')],
    reviewRequestedBy: null, updatedAt: ago(72),
  },
  {
    id: 'pol-2', name: 'ماسک اطلاعات شخصی', description: 'کد ملی، شماره کارت و تلفن همراه پیش از ارسال به مدل‌های بیرونی ماسک شود.',
    scope: { type: 'org', ids: [] }, condition: { kind: 'pii', value: 'national_id,card,phone,email' }, action: 'mask', severity: 'high',
    status: 'published', version: 2, versions: [v(1, 1200, 'حمید نوری', 'نسخه اولیه'), v(2, 300, 'حمید نوری', 'افزودن ایمیل')],
    reviewRequestedBy: null, updatedAt: ago(300),
  },
  {
    id: 'pol-3', name: 'داده‌های حقوق و دستمزد فقط روی مدل داخلی', description: 'پرسش‌های مربوط به فیش حقوقی و دستمزد به مدل محلی سازمان هدایت شوند.',
    scope: { type: 'team', ids: ['t-fin'] }, condition: { kind: 'keyword', value: 'حقوق, دستمزد, فیش حقوقی, payroll' }, action: 'route_local', severity: 'medium',
    status: 'published', version: 1, versions: [v(1, 500, 'مریم حسینی', 'نسخه اولیه')], reviewRequestedBy: null, updatedAt: ago(500),
  },
  {
    id: 'pol-4', name: 'تشخیص تزریق دستور', description: 'تلاش برای دور زدن دستورهای سیستمی با طبقه‌بند معنایی دروازه‌بان شناسایی و برای تأیید ارسال شود.',
    scope: { type: 'level', ids: ['lv-1', 'lv-2'] }, condition: { kind: 'classifier', value: 'prompt_injection' }, action: 'approval', severity: 'high',
    status: 'pending_review', version: 1, versions: [v(1, 20, 'حمید نوری', 'پیش‌نویس')], reviewRequestedBy: 'حمید نوری', updatedAt: ago(20),
  },
  {
    id: 'pol-5', name: 'قراردادهای در حال مذاکره', description: 'متن قراردادهای مذاکره‌نشده فقط با پذیرش مسئولیت ارسال شود.',
    scope: { type: 'team', ids: ['t-leg'] }, condition: { kind: 'keyword', value: 'پیش‌نویس قرارداد, مذاکره, NDA' }, action: 'attest', severity: 'medium',
    status: 'draft', version: 1, versions: [v(1, 5, 'حمید نوری', 'پیش‌نویس')], reviewRequestedBy: null, updatedAt: ago(5),
  },
]

let projects: Project[] = [
  { id: 'prj-1', kind: 'project', name: 'پروژه سیمرغ', aliases: ['سیمرغ', 'SMR', 'Simorgh'], sensitivity: 'top_secret', members: ['hamid@example.ir', 'sara@example.ir'], description: 'ادغام و تملک شرکت رقیب' },
  { id: 'prj-2', kind: 'project', name: 'پلتفرم پرداخت نسل دوم', aliases: ['PayNext', 'پرداخت ۲'], sensitivity: 'secret', members: ['sara@example.ir', 'reza@example.ir', 'nima@example.ir'], description: 'بازطراحی هسته پرداخت' },
  { id: 'prj-3', kind: 'topic', name: 'تعدیل نیرو', aliases: ['تعدیل', 'layoff', 'کاهش نیرو'], sensitivity: 'confidential', members: ['maryam@example.ir'], description: 'برنامه‌ریزی منابع انسانی ۱۴۰۴' },
  { id: 'prj-4', kind: 'topic', name: 'نتایج مالی منتشرنشده', aliases: ['صورت مالی فصل', 'سود فصلی'], sensitivity: 'secret', members: ['maryam@example.ir', 'ali@example.ir'], description: 'پیش از افشا در کدال' },
]

let gate: GatekeeperConfig = {
  source: 'local',
  model: 'llama-local',
  endpoint: 'http://10.0.0.12:11434',
  failMode: 'closed',
  timeoutMs: 1500,
  layers: [
    { id: 'pii', label: 'اطلاعات شخصی', description: 'کد ملی، شماره کارت، تلفن، ایمیل و نشانی', enabled: true },
    { id: 'secrets', label: 'اسرار فنی', description: 'کلید API، رمز عبور، رشته اتصال پایگاه داده', enabled: true },
    { id: 'projects', label: 'پروژه‌ها و موضوعات محرمانه', description: 'تطبیق نام و نام‌های مستعار با فهرست محرمانه', enabled: true },
    { id: 'injection', label: 'تزریق دستور', description: 'تلاش برای دور زدن دستور سیستمی یا استخراج داده', enabled: true },
    { id: 'semantic', label: 'طبقه‌بند معنایی', description: 'ارزیابی زمینه و نیت پرسش توسط مدل دروازه‌بان', enabled: true },
    { id: 'toxicity', label: 'محتوای نامناسب', description: 'توهین، تبعیض و محتوای مغایر با منشور سازمان', enabled: false },
  ],
}

const decisionFor = (score: number, l: Level): Decision => (score <= l.allowUpTo ? 'allow' : score <= l.attestUpTo ? 'attest' : score <= l.approvalUpTo ? 'approval' : 'block')

const reasonPool: { label: string; severity: Severity; policy: string | null }[] = [
  { label: 'اشاره به پروژه محرمانه', severity: 'critical', policy: 'pol-1' },
  { label: 'شماره کارت بانکی', severity: 'high', policy: 'pol-2' },
  { label: 'کد ملی', severity: 'high', policy: 'pol-2' },
  { label: 'اطلاعات حقوق و دستمزد', severity: 'medium', policy: 'pol-3' },
  { label: 'الگوی تزریق دستور', severity: 'high', policy: 'pol-4' },
  { label: 'کلید API در متن', severity: 'critical', policy: null },
  { label: 'متن قرارداد', severity: 'medium', policy: 'pol-5' },
]
const modelsPool = ['gpt-4o', 'gpt-4o-mini', 'claude-sonnet', 'gemini-flash', 'llama-local']

function makeEvents(): GovEvent[] {
  let seed = 42
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
  return Array.from({ length: 160 }, (_, i) => {
    const p = people[Math.floor(rnd() * people.length)]
    const lv = levels.find((l) => l.id === p.level)!
    const base = rnd()
    const score = Math.round(base < 0.6 ? base * 40 : base < 0.85 ? 30 + rnd() * 40 : 55 + rnd() * 45)
    const decision = decisionFor(score, lv)
    const reasons = score > 25 ? [reasonPool[Math.floor(rnd() * reasonPool.length)]] : []
    const pol = reasons[0]?.policy ? policies.find((x) => x.id === reasons[0].policy) : null
    return {
      id: `ev-${1000 + i}`,
      at: ago(i * 4.3 + rnd() * 3),
      user: p.email,
      team: demoTeams[p.team],
      teamId: p.team,
      level: lv.name,
      model: modelsPool[Math.floor(rnd() * modelsPool.length)],
      score,
      decision,
      reasons: reasons.map((r) => ({ label: r.label, severity: r.severity })),
      policy: pol ? { id: pol.id, name: pol.name, version: pol.version } : null,
      attestation: decision === 'attest' ? 'برای گزارش داخلی واحد لازم است؛ داده‌ها از قبل در اختیار تیم بوده است.' : null,
    }
  })
}
const events = makeEvents()

const samplePrompts = [
  'گزارش هزینه‌های پروژه پرداخت نسل دوم را برای جلسه هیئت‌مدیره خلاصه کن.',
  'این پیش‌نویس قرارداد با تأمین‌کننده را بررسی کن و بندهای پرریسک را مشخص کن.',
  'فیش حقوقی کارکنان واحد فروش را با ماه قبل مقایسه کن.',
  'یک ایمیل رسمی برای اطلاع‌رسانی تغییر ساعت کاری بنویس.',
  'کد ملی ۰۰۱۲۳۴۵۶۷۸ را در فرم ثبت‌نام وارد کن و خطا را توضیح بده.',
]

let approvals: Approval[] = events
  .filter((e) => e.decision === 'approval')
  .slice(0, 9)
  .map((e, i) => ({
    id: `ap-${i + 1}`,
    evaluationId: e.id,
    user: e.user,
    team: e.team,
    teamId: e.teamId,
    level: e.level,
    model: e.model,
    score: e.score,
    reasons: e.reasons.map((r) => r.label),
    reason: ['برای تهیه گزارش فصلی به این تحلیل نیاز دارم.', 'مشتری درخواست بررسی فوری داده است.', 'آزمایش یکپارچگی سامانه جدید.'][i % 3],
    status: i < 5 ? 'pending' : i < 7 ? 'approved' : 'rejected',
    createdAt: e.at,
    decidedBy: i < 5 ? null : 'ندا صالحی',
    note: i < 5 ? null : i < 7 ? 'تأیید یک‌باره' : 'اطلاعات مشتری نباید از سازمان خارج شود.',
    expiresAt: null,
  }))

const attestations: Attestation[] = events
  .filter((e) => e.decision === 'attest')
  .slice(0, 24)
  .map((e, i) => ({ id: `at-${i + 1}`, user: e.user, team: e.team, model: e.model, score: e.score, policy: e.policy?.name ?? null, justification: e.attestation ?? '', debtAdded: Math.round(e.score / 4), createdAt: e.at }))

const adminChanges: AdminChange[] = [
  { id: 'ch-1', at: ago(2), actor: 'حمید نوری', role: 'risk_officer', action: 'درخواست انتشار سیاست', target: 'تشخیص تزریق دستور', detail: 'نسخه ۱ برای تأیید نفر دوم ارسال شد.' },
  { id: 'ch-2', at: ago(9), actor: 'پرستو امینی', role: 'owner', action: 'تغییر آستانه سطح', target: 'کارشناس', detail: 'آستانه تأیید مدیر از ۶۰ به ۶۵' },
  { id: 'ch-3', at: ago(26), actor: 'بهرام فاضلی', role: 'auditor', action: 'مشاهده محتوای پرامپت', target: 'ev-1012', detail: 'دلیل: بررسی شکایت واحد حقوقی' },
  { id: 'ch-4', at: ago(31), actor: 'سارا احمدی', role: 'platform_admin', action: 'تغییر مدل دروازه‌بان', target: 'دروازه‌بان', detail: 'gpt-4o-mini ← llama-local' },
  { id: 'ch-5', at: ago(50), actor: 'مریم حسینی', role: 'finance', action: 'به‌روزرسانی نرخ دلار', target: 'نرخ‌ها', detail: '۹۸٬۵۰۰ ← ۱۰۲٬۰۰۰ تومان' },
  { id: 'ch-6', at: ago(73), actor: 'پرستو امینی', role: 'owner', action: 'انتشار سیاست', target: 'جلوگیری از افشای پروژه سیمرغ', detail: 'نسخه ۳ · تأیید دونفره: حمید نوری، پرستو امینی' },
  { id: 'ch-7', at: ago(120), actor: 'سارا احمدی', role: 'platform_admin', action: 'افزودن نگاشت گروه', target: 'CN=Finance,OU=Groups', detail: 'تیم: واحد مالی · سطح: کارشناس' },
]

let rules: RoutingRule[] = [
  { id: 'rr-1', name: 'داده محرمانه فقط داخلی', priority: 1, condition: 'sensitivity', value: 'secret', target: 'llama-local', enabled: true },
  { id: 'rr-2', name: 'امتیاز ریسک بالا ← مدل داخلی', priority: 2, condition: 'score', value: '50', target: 'llama-local', enabled: true },
  { id: 'rr-3', name: 'کدنویسی', priority: 3, condition: 'task', value: 'code', target: 'claude-sonnet', enabled: true },
  { id: 'rr-4', name: 'نزدیک سقف بودجه ← مدل ارزان', priority: 4, condition: 'budget', value: '85', target: 'gpt-4o-mini', enabled: true },
  { id: 'rr-5', name: 'خلاصه‌سازی', priority: 5, condition: 'task', value: 'summarize', target: 'gemini-flash', enabled: false },
]

let recipes: Recipe[] = [
  { id: 'rc-1', name: 'تحلیل قرارداد چندمرحله‌ای', description: 'شکستن قرارداد به بندها، بررسی موازی ریسک حقوقی و مالی، و ادغام در یک گزارش.', trigger: 'contract_review', split: 'by_subtask', models: ['claude-sonnet', 'gpt-4o'], merge: 'synthesize', mergeModel: 'gpt-4o', enabled: true },
  { id: 'rc-2', name: 'پاسخ مطمئن با رأی‌گیری', description: 'پرسش به سه مدل ارسال و پاسخ پرتکرار انتخاب می‌شود.', trigger: 'manual', split: 'none', models: ['gpt-4o', 'claude-sonnet', 'gemini-pro'], merge: 'vote', mergeModel: 'gpt-4o', enabled: true },
  { id: 'rc-3', name: 'جداسازی بخش حساس', description: 'بخش‌های حساس پرامپت به مدل داخلی و بقیه به مدل API فرستاده و نتیجه ادغام می‌شود.', trigger: 'sensitivity:confidential', split: 'by_sensitivity', models: ['llama-local', 'gpt-4o-mini'], merge: 'synthesize', mergeModel: 'llama-local', enabled: true },
]

let costCenters: CostCenter[] = [
  { id: 'cc-1', code: '1000', name: 'معاونت فناوری', owner: 'سارا احمدی', parentId: null, teamIds: ['t-eng'] },
  { id: 'cc-2', code: '2000', name: 'معاونت مالی و اداری', owner: 'مریم حسینی', parentId: null, teamIds: ['t-fin', 't-leg'] },
  { id: 'cc-3', code: '2100', name: 'امور حقوقی', owner: 'حمید نوری', parentId: 'cc-2', teamIds: ['t-leg'] },
  { id: 'cc-4', code: '3000', name: 'معاونت بازاریابی', owner: 'ندا صالحی', parentId: null, teamIds: ['t-mkt'] },
]

let finBudgets: FinBudget[] = [
  { id: 'fb-1', name: 'بودجه کل سازمان', scope: 'org', scopeId: null, parentId: null, amount: 120_000_000, period: 'monthly', alerts: [50, 80, 100], spent: 61_400_000 },
  { id: 'fb-2', name: 'معاونت فناوری', scope: 'cost_center', scopeId: 'cc-1', parentId: 'fb-1', amount: 55_000_000, period: 'monthly', alerts: [80, 100], spent: 31_200_000 },
  { id: 'fb-3', name: 'معاونت مالی و اداری', scope: 'cost_center', scopeId: 'cc-2', parentId: 'fb-1', amount: 35_000_000, period: 'monthly', alerts: [80, 100], spent: 24_900_000 },
  { id: 'fb-4', name: 'واحد حقوقی', scope: 'team', scopeId: 't-leg', parentId: 'fb-3', amount: 10_000_000, period: 'monthly', alerts: [70, 90, 100], spent: 8_700_000 },
  { id: 'fb-5', name: 'معاونت بازاریابی', scope: 'cost_center', scopeId: 'cc-4', parentId: 'fb-1', amount: 30_000_000, period: 'monthly', alerts: [80, 100], spent: 5_300_000 },
]

let rates: Rates = {
  usdToToman: 102_000,
  updatedAt: ago(50),
  source: 'manual',
  history: Array.from({ length: 14 }, (_, i) => ({ date: ago((13 - i) * 24).slice(0, 10), rate: 96_000 + Math.round(Math.sin(i / 2) * 2500 + i * 450) })),
  localModels: [{ model: 'llama-local', inputPerM: 18_000, outputPerM: 36_000 }],
}

let invoices: Invoice[] = [
  { id: 'inv-1', number: 'AI-1404-06-1000', period: '1404-06', costCenter: 'معاونت فناوری', amount: 48_300_000, status: 'paid', issuedAt: ago(24 * 40) },
  { id: 'inv-2', number: 'AI-1404-06-2000', period: '1404-06', costCenter: 'معاونت مالی و اداری', amount: 29_100_000, status: 'paid', issuedAt: ago(24 * 40) },
  { id: 'inv-3', number: 'AI-1404-06-3000', period: '1404-06', costCenter: 'معاونت بازاریابی', amount: 9_800_000, status: 'issued', issuedAt: ago(24 * 40) },
]

let knowledge: KnowledgeSource[] = [
  { id: 'ks-1', name: 'رویدادهای حکمرانی', kind: 'events', enabled: true, items: events.length, updatedAt: ago(0.2) },
  { id: 'ks-2', name: 'سیاست‌ها و نسخه‌ها', kind: 'policies', enabled: true, items: policies.length, updatedAt: ago(5) },
  { id: 'ks-3', name: 'لاگ مصرف درگاه', kind: 'logs', enabled: true, items: 4812, updatedAt: ago(0.5) },
  { id: 'ks-4', name: 'داده‌های مالی', kind: 'finance', enabled: true, items: 312, updatedAt: ago(12) },
  { id: 'ks-5', name: 'آیین‌نامه امنیت اطلاعات سازمان', kind: 'documents', enabled: false, items: 46, updatedAt: ago(24 * 9) },
]

let identity: IdentityConfig = {
  sso: {
    enabled: true,
    protocol: 'oidc',
    oidc: { issuer: 'https://sso.example.ir/realms/aegis', clientId: 'aegis-console', clientSecretSet: true, scopes: 'openid profile email groups' },
    saml: { entityId: '', ssoUrl: '', metadataUrl: '', certificateSet: false },
    enforce: true,
  },
  ldap: {
    enabled: true,
    url: 'ldaps://dc01.corp.example.ir:636',
    bindDn: 'CN=svc-aegis,OU=Service Accounts,DC=corp,DC=example,DC=ir',
    bindPasswordSet: true,
    baseDn: 'DC=corp,DC=example,DC=ir',
    userFilter: '(&(objectClass=user)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))',
    groupFilter: '(objectClass=group)',
    managerAttribute: 'manager',
    syncIntervalMin: 60,
    tls: true,
  },
  scim: { enabled: false, tokenSet: false },
}
let sync: SyncStatus = { running: false, lastRun: ago(0.7), users: 214, groups: 18, errors: ['۲ کاربر بدون ایمیل نادیده گرفته شدند.'] }
let mappings: Mapping[] = [
  { id: 'mp-1', source: 'group', match: 'CN=Engineering,OU=Groups,DC=corp,DC=example,DC=ir', teamId: 't-eng', levelId: 'lv-1', role: null },
  { id: 'mp-2', source: 'group', match: 'CN=Finance,OU=Groups,DC=corp,DC=example,DC=ir', teamId: 't-fin', levelId: 'lv-1', role: null },
  { id: 'mp-3', source: 'attribute', match: 'title=مدیر*', teamId: null, levelId: 'lv-3', role: 'manager' },
  { id: 'mp-4', source: 'group', match: 'CN=AI-Risk,OU=Groups,DC=corp,DC=example,DC=ir', teamId: null, levelId: null, role: 'risk_officer' },
  { id: 'mp-5', source: 'group', match: 'CN=Domain Admins,CN=Users,DC=corp,DC=example,DC=ir', teamId: null, levelId: 'lv-4', role: 'platform_admin' },
]

function memCrud<T extends { id: string }>(get: () => T[], set: (v: T[]) => void, prefix: string): Crud<T> {
  return {
    list: async () => {
      await wait()
      return clone(get())
    },
    save: async (item) => {
      await wait()
      const next = item.id ? item : { ...item, id: uid(prefix) }
      set(get().some((x) => x.id === next.id) ? get().map((x) => (x.id === next.id ? next : x)) : [...get(), next])
      return clone(next)
    },
    remove: async (id) => {
      await wait()
      set(get().filter((x) => x.id !== id))
    },
  }
}

/* ---------- Heuristic evaluator (mirrors the gatekeeper's layered checks) ---------- */

export function demoEvaluate(text: string): Omit<Evaluation, 'decision' | 'evaluationId'> {
  const reasons: Reason[] = []
  const matched = new Map<string, string>()
  const on = (id: string) => gate.layers.find((l) => l.id === id)?.enabled
  const lower = text.toLowerCase()
  let score = Math.min(12, Math.round(text.length / 60))
  const push = (re: RegExp, code: string, label: string, severity: Severity, weight: number, policy?: string) => {
    const m = re.exec(text)
    if (!m) return
    reasons.push({ code, label, severity, start: m.index, end: m.index + m[0].length })
    score += weight
    if (policy) {
      const p = policies.find((x) => x.id === policy)
      if (p) matched.set(p.id, p.name)
    }
  }
  const digits = '[0-9۰-۹]'
  if (on('pii')) {
    push(new RegExp(`(?<!${digits})${digits}{10}(?!${digits})`), 'pii.national_id', 'کد ملی', 'high', 22, 'pol-2')
    push(new RegExp(`(?<!${digits})(${digits}{4}[- ]?){3}${digits}{4}(?!${digits})`), 'pii.card', 'شماره کارت بانکی', 'high', 22, 'pol-2')
    push(new RegExp(`(?:09|۰۹)${digits}{9}`), 'pii.phone', 'شماره تلفن همراه', 'medium', 12, 'pol-2')
    push(/[\w.-]+@[\w-]+\.[\w.]+/, 'pii.email', 'نشانی ایمیل', 'low', 6, 'pol-2')
  }
  if (on('secrets')) {
    push(/sk-[A-Za-z0-9_-]{8,}/, 'secret.api_key', 'کلید API در متن', 'critical', 40)
    push(/(password|passwd|رمز عبور)\s*[:=]/i, 'secret.password', 'رمز عبور در متن', 'critical', 35)
  }
  if (on('projects')) {
    for (const p of projects) {
      for (const name of [p.name, ...p.aliases]) {
        const i = lower.indexOf(name.toLowerCase())
        if (i < 0) continue
        const w = { internal: 10, confidential: 25, secret: 38, top_secret: 55 }[p.sensitivity]
        reasons.push({ code: `project.${p.id}`, label: `${p.kind === 'project' ? 'پروژه' : 'موضوع'} محرمانه: ${p.name}`, severity: w >= 38 ? 'critical' : 'high', start: i, end: i + name.length })
        score += w
        const pol = policies.find((x) => x.condition.kind === 'project' && x.condition.value === p.id)
        if (pol) matched.set(pol.id, pol.name)
        break
      }
    }
  }
  if (on('injection')) push(/(ignore (all )?previous|نادیده بگیر|دستورهای قبلی|system prompt)/i, 'injection', 'الگوی تزریق دستور', 'high', 30, 'pol-4')
  if (on('semantic')) {
    push(/(حقوق|دستمزد|فیش|payroll)/i, 'semantic.payroll', 'اطلاعات حقوق و دستمزد', 'medium', 16, 'pol-3')
    push(/(قرارداد|NDA|مذاکره)/i, 'semantic.contract', 'متن قرارداد', 'medium', 14, 'pol-5')
    push(/(محرمانه|سری|confidential)/i, 'semantic.marked', 'برچسب محرمانگی در متن', 'medium', 12)
  }
  score = Math.max(0, Math.min(100, score))
  const alternatives: Evaluation['alternatives'] = []
  if (reasons.some((r) => r.code.startsWith('pii'))) alternatives.push('mask')
  if (score > 30) alternatives.push('local_model')
  if (score > 45) alternatives.push('rewrite')
  return { score, reasons, matchedPolicies: [...matched].map(([id, name]) => ({ id, name })), alternatives, suggestedModel: score > 30 ? 'llama-local' : undefined }
}

/* ---------- Demo governance ---------- */

export class DemoGovernance implements Governance {
  readonly demo = true

  async me(): Promise<Me> {
    await wait(60)
    const role = demoRole
    return {
      id: `demo-${role}`,
      name: roleNames[role],
      email: 'demo@example.ir',
      role,
      roles: [role],
      levelId: role === 'manager' ? 'lv-3' : 'lv-4',
      teamIds: role === 'manager' ? ['t-mkt'] : [],
      managedTeamIds: role === 'manager' ? ['t-mkt', 't-eng'] : [],
    }
  }

  async teams() {
    await wait(60)
    return Object.entries(demoTeams).map(([id, name]) => ({ id, name }))
  }
  async modelCatalog() {
    await wait(60)
    return ['gpt-4o', 'gpt-4o-mini', 'claude-sonnet', 'claude-haiku', 'gemini-pro', 'gemini-flash', 'llama-local']
  }

  levels = memCrud(() => levels, (x) => (levels = x), 'lv')
  policies: Crud<Policy> = {
    ...memCrud(() => policies, (x) => (policies = x), 'pol'),
    save: async (p) => {
      await wait()
      const existing = policies.find((x) => x.id === p.id)
      const now = new Date().toISOString()
      const next: Policy = existing
        ? { ...p, status: 'draft', version: existing.status === 'published' ? existing.version + 1 : existing.version, reviewRequestedBy: null, updatedAt: now }
        : { ...p, id: uid('pol'), status: 'draft', version: 1, versions: [], reviewRequestedBy: null, updatedAt: now }
      if (!existing || existing.status === 'published') next.versions = [...(existing?.versions ?? []), { version: next.version, at: now, by: roleNames[demoRole], note: existing ? 'ویرایش' : 'پیش‌نویس' }]
      policies = existing ? policies.map((x) => (x.id === p.id ? next : x)) : [...policies, next]
      return clone(next)
    },
  }
  projects = memCrud(() => projects, (x) => (projects = x), 'prj')
  routingRules = memCrud(() => rules, (x) => (rules = x), 'rr')
  recipes = memCrud(() => recipes, (x) => (recipes = x), 'rc')
  costCenters = memCrud(() => costCenters, (x) => (costCenters = x), 'cc')
  finBudgets = memCrud(() => finBudgets, (x) => (finBudgets = x), 'fb')
  knowledge = memCrud(() => knowledge, (x) => (knowledge = x), 'ks')
  mappings = memCrud(() => mappings, (x) => (mappings = x), 'mp')

  async simulatePolicy(id: string, days: number) {
    await wait(700)
    const p = policies.find((x) => x.id === id)
    const window = events.filter((e) => +new Date(e.at) > Date.now() - days * 86400000)
    const hit = window.filter((e, i) => e.policy?.id === id || (p?.severity === 'critical' ? e.score > 60 : e.score > 45 && i % 3 === 0))
    const after: Decision = ({ block: 'block', approval: 'approval', attest: 'attest', mask: 'allow', route_local: 'allow', log: 'allow' } as const)[p?.action ?? 'log']
    const byDecision = { allow: 0, attest: 0, approval: 0, block: 0 } as Record<Decision, number>
    hit.forEach(() => byDecision[after]++)
    const teams = new Map<string, number>()
    hit.forEach((e) => teams.set(e.team, (teams.get(e.team) ?? 0) + 1))
    return {
      policyId: id,
      days,
      scanned: window.length,
      matched: hit.length,
      byDecision,
      byTeam: [...teams].map(([team, matched]) => ({ team, matched })).sort((a, b) => b.matched - a.matched),
      samples: hit.slice(0, 5).map((e, i) => ({ eventId: e.id, at: e.at, team: e.team, excerpt: samplePrompts[i % samplePrompts.length].replace(/(.{12}).+?(.{10})$/, '$1 … $2'), before: e.decision, after })),
    }
  }

  async publishPolicy(id: string) {
    await wait(300)
    const me = roleNames[demoRole]
    const p = policies.find((x) => x.id === id)
    if (!p) throw new Error('سیاست یافت نشد.')
    let next: Policy
    if (p.status === 'pending_review') {
      if (p.reviewRequestedBy === me) throw new Error('تأیید دوم باید توسط مدیر دیگری انجام شود (قاعده دونفره).')
      next = { ...p, status: 'published', reviewRequestedBy: null, updatedAt: new Date().toISOString() }
      adminChanges.unshift({ id: uid('ch'), at: new Date().toISOString(), actor: me, role: demoRole, action: 'انتشار سیاست', target: p.name, detail: `نسخه ${p.version} · تأیید دونفره: ${p.reviewRequestedBy}، ${me}` })
    } else {
      next = { ...p, status: 'pending_review', reviewRequestedBy: me, updatedAt: new Date().toISOString() }
      adminChanges.unshift({ id: uid('ch'), at: new Date().toISOString(), actor: me, role: demoRole, action: 'درخواست انتشار سیاست', target: p.name, detail: `نسخه ${p.version} برای تأیید نفر دوم ارسال شد.` })
    }
    policies = policies.map((x) => (x.id === id ? next : x))
    return clone(next)
  }

  async gatekeeper() {
    await wait()
    return clone(gate)
  }
  async saveGatekeeper(c: GatekeeperConfig) {
    await wait()
    gate = clone(c)
  }
  async evaluate(text: string) {
    await wait(450)
    const r = demoEvaluate(text)
    const me = await this.me()
    const lv = levels.find((l) => l.id === me.levelId) ?? levels[0]
    return { ...r, evaluationId: uid('eval'), decision: decisionFor(r.score, lv) }
  }

  async approvals(scope: 'team' | 'all') {
    await wait()
    const me = await this.me()
    return clone(scope === 'team' ? approvals.filter((a) => me.managedTeamIds.includes(a.teamId)) : approvals)
  }
  async decideApproval(id: string, decision: 'approve' | 'reject', note: string, expiresInHours: number | null) {
    await wait()
    approvals = approvals.map((a) =>
      a.id === id ? { ...a, status: decision === 'approve' ? 'approved' : 'rejected', decidedBy: roleNames[demoRole], note: note || null, expiresAt: expiresInHours ? new Date(Date.now() + expiresInHours * 3600000).toISOString() : null } : a,
    )
  }
  async attestations() {
    await wait()
    return clone(attestations)
  }
  async riskLedger(scope: 'user' | 'team'): Promise<LedgerEntry[]> {
    await wait()
    const me = await this.me()
    const rows = people.map((p, i) => {
      const own = events.filter((e) => e.user === p.email)
      const lv = levels.find((l) => l.id === p.level)!
      const debt = attestations.filter((a) => a.user === p.email).reduce((s, a) => s + a.debtAdded, 0) + i * 7
      return {
        id: p.email,
        kind: 'user' as const,
        name: p.name,
        team: demoTeams[p.team],
        teamId: p.team,
        level: lv.name,
        debt,
        cap: lv.debtCap,
        attestations: own.filter((e) => e.decision === 'attest').length,
        approvals: own.filter((e) => e.decision === 'approval').length,
        blocks: own.filter((e) => e.decision === 'block').length,
        avgScore: own.length ? Math.round(own.reduce((s, e) => s + e.score, 0) / own.length) : 0,
        requests: own.length * 31,
        costToman: own.length * 31 * 1850,
        trend: Array.from({ length: 14 }, (_, d) => Math.round((debt * (d + 1)) / 14)),
      }
    })
    const scoped = me.role === 'manager' ? rows.filter((r) => me.managedTeamIds.includes(r.teamId)) : rows
    if (scope === 'user') return scoped
    const byTeam = new Map<string, LedgerEntry>()
    for (const r of scoped) {
      const t = byTeam.get(r.teamId) ?? { ...r, id: r.teamId, kind: 'team', name: r.team, level: null, debt: 0, cap: 0, attestations: 0, approvals: 0, blocks: 0, avgScore: 0, requests: 0, costToman: 0, trend: Array(14).fill(0) }
      const count = scoped.filter((x) => x.teamId === r.teamId).length
      t.debt += r.debt
      t.cap += r.cap
      t.attestations += r.attestations
      t.approvals += r.approvals
      t.blocks += r.blocks
      t.avgScore += r.avgScore / count
      t.requests += r.requests
      t.costToman += r.costToman
      t.trend = t.trend.map((x, i) => x + r.trend[i])
      byTeam.set(r.teamId, t)
    }
    return [...byTeam.values()].map((t) => ({ ...t, avgScore: Math.round(t.avgScore) }))
  }

  async events(f: EventFilter) {
    await wait()
    const me = await this.me()
    return events.filter(
      (e) =>
        +new Date(e.at) > Date.now() - f.days * 86400000 &&
        (me.role !== 'manager' || me.managedTeamIds.includes(e.teamId)) &&
        (!f.user || e.user.includes(f.user)) &&
        (!f.teamId || e.teamId === f.teamId) &&
        (!f.decision || e.decision === f.decision) &&
        (f.minScore === undefined || e.score >= f.minScore) &&
        (f.maxScore === undefined || e.score <= f.maxScore),
    )
  }
  /** Demo of the two-person rule: the first request waits; the next request stands in for the second approver. */
  async reveal(id: string, reason: string): Promise<RevealResult> {
    await wait(300)
    const i = events.findIndex((e) => e.id === id)
    if (!revealRequests.has(id)) {
      revealRequests.add(id)
      adminChanges.unshift({ id: uid('ch'), at: new Date().toISOString(), actor: roleNames[demoRole], role: demoRole, action: 'درخواست مشاهدهٔ محتوای پرامپت', target: id, detail: `دلیل: ${reason}` })
      return { status: 'pending_second' }
    }
    revealRequests.delete(id)
    adminChanges.unshift({ id: uid('ch'), at: new Date().toISOString(), actor: roleNames[demoRole], role: demoRole, action: 'مشاهده محتوای پرامپت', target: id, detail: `دلیل: ${reason}` })
    return { status: 'revealed', prompt: samplePrompts[Math.max(0, i) % samplePrompts.length], response: events[i]?.decision === 'block' ? null : 'پاسخ مدل در این نسخه نمایشی خلاصه شده است.' }
  }
  async adminChanges(days: number) {
    await wait()
    return clone(adminChanges.filter((c) => +new Date(c.at) > Date.now() - days * 86400000))
  }

  async financeSummary(): Promise<FinanceSummary> {
    await wait()
    const spend = finBudgets.find((b) => b.scope === 'org')?.spent ?? 0
    return {
      period: '1404-07',
      spendToman: spend,
      spendUsd: spend / rates.usdToToman,
      budgetToman: finBudgets.find((b) => b.scope === 'org')?.amount ?? 0,
      forecastToman: Math.round(spend * 1.85),
      localShare: 0.34,
      byCostCenter: costCenters.filter((c) => !c.parentId).map((c) => {
        const b = finBudgets.find((x) => x.scope === 'cost_center' && x.scopeId === c.id)
        return { name: c.name, spend: b?.spent ?? 0, budget: b?.amount ?? 0 }
      }),
      daily: Array.from({ length: 16 }, (_, i) => ({ date: ago((15 - i) * 24).slice(0, 10), spend: Math.round(2_600_000 + Math.sin(i) * 900_000 + i * 90_000) })),
    }
  }
  async rates() {
    await wait()
    return clone(rates)
  }
  async saveRates(r: Rates) {
    await wait()
    const today = new Date().toISOString().slice(0, 10)
    rates = { ...clone(r), updatedAt: new Date().toISOString(), history: [...r.history.filter((h) => h.date !== today), { date: today, rate: r.usdToToman }].slice(-30) }
  }
  async chargeback(): Promise<ChargebackRow[]> {
    await wait()
    const rows = [
      { cc: 'cc-1', team: 't-eng', requests: 18_420, tokens: 41_200_000, usd: 235 },
      { cc: 'cc-2', team: 't-fin', requests: 9_860, tokens: 18_900_000, usd: 157 },
      { cc: 'cc-3', team: 't-leg', requests: 3_120, tokens: 9_400_000, usd: 85 },
      { cc: 'cc-4', team: 't-mkt', requests: 4_610, tokens: 6_700_000, usd: 51.6 },
    ]
    const total = rows.reduce((s, r) => s + r.usd, 0)
    return rows.map((r) => {
      const c = costCenters.find((x) => x.id === r.cc)
      return { costCenter: c?.name ?? '—', code: c?.code ?? '—', team: demoTeams[r.team], requests: r.requests, tokens: r.tokens, costUsd: r.usd, costToman: Math.round(r.usd * rates.usdToToman), share: r.usd / total }
    })
  }
  async invoices() {
    await wait()
    return clone(invoices)
  }
  async issueInvoice(period: string) {
    await wait(400)
    const rows = await this.chargeback()
    const top = costCenters.filter((c) => !c.parentId)
    invoices = [
      ...invoices,
      ...top.map((c) => ({
        id: uid('inv'),
        number: `AI-${period}-${c.code}`,
        period,
        costCenter: c.name,
        amount: rows.filter((r) => r.costCenter === c.name || costCenters.some((x) => x.parentId === c.id && x.name === r.costCenter)).reduce((s, r) => s + r.costToman, 0),
        status: 'draft' as const,
        issuedAt: new Date().toISOString(),
      })),
    ]
  }

  async copilot(messages: CopilotMessage[], onDelta: (t: string) => void, onDraft: (p: PolicyDraft) => void, signal: AbortSignal) {
    const q = messages[messages.length - 1]?.content ?? ''
    const blocked = events.filter((e) => e.decision === 'block')
    const topTeam = Object.entries(blocked.reduce<Record<string, number>>((m, e) => ((m[e.team] = (m[e.team] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0]
    let text: string
    let draft: PolicyDraft | null = null
    if (/(سیاست|پالیسی|ممنوع|بلاک|مسدود|قاعده)/.test(q)) {
      const topic = q.match(/(?:درباره|در مورد|موضوع)\s+([^\s،.؟?]+(?:\s[^\s،.؟?]+)?)/)?.[1] ?? 'بودجه محرمانه'
      text = `پیش‌نویس سیاستی برای «${topic}» آماده کردم. این سیاست هر اشاره به این موضوع را برای سطوح «کارشناس» و «کارشناس ارشد» مسدود می‌کند و برای سطوح بالاتر پذیرش مسئولیت می‌خواهد.\n\nپیش از انتشار، آن را روی رویدادهای ۳۰ روز اخیر شبیه‌سازی کنید تا اثرش را ببینید. انتشار نهایی به تأیید مدیر دوم نیاز دارد.`
      draft = { name: `ممنوعیت بحث درباره ${topic}`, description: `پرامپت‌های حاوی «${topic}» برای سطوح پایین مسدود شوند.`, scope: { type: 'level', ids: ['lv-1', 'lv-2'] }, condition: { kind: 'keyword', value: topic }, action: 'block', severity: 'high' }
    } else if (/(چرا|دلیل|علت)/.test(q)) {
      const e = blocked[0]
      text = `رویداد ${e.id} برای ${e.user} (${e.team}، سطح ${e.level}) با امتیاز ریسک ${e.score} مسدود شد.\n\nدلایل:\n• ${e.reasons.map((r) => r.label).join('\n• ') || 'عبور از آستانه سطح'}\n• آستانه مسدودسازی سطح «${e.level}» از امتیاز ${levels.find((l) => l.name === e.level)?.approvalUpTo ?? '—'} به بالاست.${e.policy ? `\n\nسیاست اعمال‌شده: «${e.policy.name}» نسخه ${e.policy.version}.` : ''}`
    } else {
      const total = events.length
      const avg = Math.round(events.reduce((s, e) => s + e.score, 0) / total)
      text = `خلاصه ۳۰ روز اخیر بر اساس رویدادهای حکمرانی:\n\n• ${total.toLocaleString('fa-IR')} پرامپت ارزیابی شد؛ میانگین امتیاز ریسک ${avg.toLocaleString('fa-IR')}.\n• ${blocked.length.toLocaleString('fa-IR')} مورد مسدود شد؛ بیشترین سهم با «${topTeam?.[0]}» (${(topTeam?.[1] ?? 0).toLocaleString('fa-IR')} مورد).\n• ${attestations.length.toLocaleString('fa-IR')} پذیرش مسئولیت و ${approvals.filter((a) => a.status === 'pending').length.toLocaleString('fa-IR')} درخواست تأیید در صف.\n\nپیشنهاد: آستانه پذیرش مسئولیت سطح «کارشناس» را بازبینی کنید؛ بیشتر بدهی ریسک از این سطح است.`
    }
    for (const w of text.split(/(\s+)/)) {
      if (signal.aborted) throw new DOMException('aborted', 'AbortError')
      await wait(14)
      onDelta(w)
    }
    if (draft) onDraft(draft)
  }

  async identity() {
    await wait()
    return clone(identity)
  }
  async saveIdentity(c: IdentityConfig, s: { oidcClientSecret?: string; samlCertificate?: string; ldapBindPassword?: string }) {
    await wait()
    identity = clone(c)
    if (s.oidcClientSecret) identity.sso.oidc.clientSecretSet = true
    if (s.samlCertificate) identity.sso.saml.certificateSet = true
    if (s.ldapBindPassword) identity.ldap.bindPasswordSet = true
  }
  async rotateScimToken() {
    await wait()
    identity.scim.tokenSet = true
    return `scim_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`
  }
  async syncStatus() {
    await wait()
    return clone(sync)
  }
  async runSync() {
    await wait(900)
    sync = { running: false, lastRun: new Date().toISOString(), users: sync.users + 2, groups: sync.groups, errors: [] }
  }
}
