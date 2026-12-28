import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, Field, FormActions, Grid2, Notices, PageHeader, Select, StatCard, StatGrid, Tabs, TextArea, Toolbar } from '@/components/ui'
import { dec, isLocal, n, numOrNull, providerLabel } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { McpServer, ModelEntry } from '@/lib/types'

type Classification = 'public' | 'internal' | 'confidential'
type Risk = 'low' | 'medium' | 'high'
type Annotation = { classification: Classification; risk: Risk }

const STORE = 'aegis.model-annotations'
const classLabel: Record<Classification, string> = { public: 'عمومی', internal: 'داخلی', confidential: 'محرمانه' }
const riskLabel: Record<Risk, string> = { low: 'کم', medium: 'متوسط', high: 'زیاد' }

const providers = [
  { id: 'openai', label: 'OpenAI', example: 'gpt-4o' },
  { id: 'azure', label: 'Azure OpenAI', example: 'my-deployment' },
  { id: 'anthropic', label: 'Anthropic', example: 'claude-sonnet-4-20250514' },
  { id: 'gemini', label: 'Google AI Studio', example: 'gemini-2.5-flash' },
  { id: 'vertex_ai', label: 'Google Vertex AI', example: 'gemini-2.5-pro' },
  { id: 'bedrock', label: 'AWS Bedrock', example: 'anthropic.claude-3-5-sonnet-20240620-v1:0' },
  { id: 'mistral', label: 'Mistral', example: 'mistral-large-latest' },
  { id: 'groq', label: 'Groq', example: 'llama-3.3-70b-versatile' },
  { id: 'deepseek', label: 'DeepSeek', example: 'deepseek-chat' },
  { id: 'ollama_chat', label: 'Ollama (داخلی)', example: 'llama3.1' },
  { id: 'hosted_vllm', label: 'vLLM (داخلی)', example: 'meta-llama/Llama-3.1-8B-Instruct' },
  { id: 'openai_compatible', label: 'سازگار با OpenAI', example: 'my-model' },
]

function loadAnnotations(): Record<string, Annotation> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}')
  } catch {
    return {}
  }
}

function defaults(m: ModelEntry): Annotation {
  return isLocal(m.provider, m.apiBase) ? { classification: 'confidential', risk: 'low' } : { classification: 'internal', risk: 'medium' }
}

const selectCls = 'h-9 rounded-[8px] border border-line bg-canvas px-2 text-[13px] text-ink focus:border-teal focus:outline-none'

type ModelForm = { provider: string; modelId: string; name: string; apiBase: string; apiKey: string; apiVersion: string; inCost: string; outCost: string; tpm: string; rpm: string; mode: string }
const emptyModel: ModelForm = { provider: 'openai', modelId: '', name: '', apiBase: '', apiKey: '', apiVersion: '', inCost: '', outCost: '', tpm: '', rpm: '', mode: 'chat' }

type HealthState = Record<string, { ok: boolean; error?: string } | 'checking'>

function Models() {
  const { gateway } = useGateway()
  const models = useGatewayData((g) => g.models())
  const teams = useGatewayData((g) => g.teams())
  const action = useAction()
  const [notes, setNotes] = useState(loadAnnotations)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<ModelForm>(emptyModel)
  const [health, setHealth] = useState<HealthState>({})
  const [checkingAll, setCheckingAll] = useState(false)

  function update(name: string, patch: Partial<Annotation>, base: Annotation) {
    const next = { ...notes, [name]: { ...base, ...notes[name], ...patch } }
    setNotes(next)
    localStorage.setItem(STORE, JSON.stringify(next))
  }

  async function check(name: string | null) {
    const targets = name ? [name] : [...new Set((models.data ?? []).map((m) => m.name))]
    setHealth((h) => ({ ...h, ...Object.fromEntries(targets.map((t) => [t, 'checking' as const])) }))
    if (!name) setCheckingAll(true)
    try {
      const r = await gateway.checkModelHealth(name)
      setHealth((h) => {
        const next = { ...h }
        for (const t of targets) {
          const bad = r.unhealthy.find((u) => u.model === t || u.model.endsWith(`/${t}`))
          next[t] = bad ? { ok: false, error: bad.error } : r.healthy.length || !r.unhealthy.length ? { ok: true } : { ok: false, error: 'پاسخی دریافت نشد' }
        }
        return next
      })
    } catch (e) {
      setHealth((h) => ({ ...h, ...Object.fromEntries(targets.map((t) => [t, { ok: false, error: (e as Error).message }])) }))
    } finally {
      setCheckingAll(false)
    }
  }

  const access = (m: ModelEntry) => {
    const ts = teams.data ?? []
    const allowed = ts.filter((t) => t.models.length === 0 || t.models.includes(m.name) || t.models.includes('all-proxy-models'))
    if (!ts.length) return 'همه کلیدها'
    if (!allowed.length) return <span className="text-warn">بدون تیم مجاز</span>
    return allowed.length === ts.length ? 'همه تیم‌ها' : `${n(allowed.length)} تیم`
  }

  const provider = providers.find((p) => p.id === form.provider)!

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.modelId.trim() || !form.name.trim()) return action.setError('نام عمومی و شناسه مدل الزامی است.')
    const prefix = form.provider === 'openai_compatible' ? 'openai' : form.provider
    const r = await action.run(
      () =>
        gateway.createModel({
          name: form.name.trim(),
          model: `${prefix}/${form.modelId.trim()}`,
          apiBase: form.apiBase.trim() || null,
          apiKey: form.apiKey.trim() || null,
          apiVersion: form.apiVersion.trim() || null,
          inputCostPerM: numOrNull(form.inCost),
          outputCostPerM: numOrNull(form.outCost),
          tpm: numOrNull(form.tpm),
          rpm: numOrNull(form.rpm),
          mode: form.mode,
        }),
      `مدل «${form.name.trim()}» اضافه شد.`,
    )
    if (r.ok) setOpen(false)
  }

  const needsBase = ['azure', 'ollama_chat', 'hosted_vllm', 'openai_compatible'].includes(form.provider)

  return (
    <>
      <Toolbar>
        <Button variant="secondary" disabled={checkingAll || !models.data?.length} onClick={() => check(null)}>
          {checkingAll ? 'در حال بررسی سلامت…' : 'بررسی سلامت همه مدل‌ها'}
        </Button>
        <Button onClick={() => { action.setError(null); setForm(emptyModel); setOpen(true) }}>افزودن مدل</Button>
      </Toolbar>
      {models.error && <Alert>{models.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<ModelEntry>
        loading={models.loading}
        rows={models.data}
        rowKey={(m) => m.id}
        empty="مدلی در درگاه مدل‌ها ثبت نشده است."
        columns={[
          {
            key: 'm',
            header: 'مدل',
            render: (m) => (
              <div className="flex flex-col" dir="ltr" style={{ textAlign: 'right' }}>
                <span>{m.name}</span>
                <span className="text-[12px] text-muted">{m.underlying}</span>
              </div>
            ),
          },
          { key: 'p', header: 'ارائه‌دهنده', render: (m) => providerLabel[m.provider] ?? m.provider },
          { key: 'c', header: 'هزینه هر میلیون توکن', render: (m) => (m.inputCostPerM === null ? '—' : <span dir="ltr">${dec(m.inputCostPerM)} / ${dec(m.outputCostPerM ?? 0)}</span>) },
          {
            key: 'd',
            header: 'طبقه‌بندی داده',
            render: (m) => {
              const a = { ...defaults(m), ...notes[m.name] }
              return (
                <select aria-label={`طبقه‌بندی داده ${m.name}`} className={selectCls} value={a.classification} onChange={(e) => update(m.name, { classification: e.target.value as Classification }, defaults(m))}>
                  {Object.entries(classLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              )
            },
          },
          {
            key: 'r',
            header: 'ریسک',
            render: (m) => {
              const a = { ...defaults(m), ...notes[m.name] }
              return (
                <select aria-label={`ریسک ${m.name}`} className={selectCls} value={a.risk} onChange={(e) => update(m.name, { risk: e.target.value as Risk }, defaults(m))}>
                  {Object.entries(riskLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              )
            },
          },
          { key: 'a', header: 'دسترسی', render: access },
          {
            key: 'h',
            header: 'سلامت',
            render: (m) => {
              const h = health[m.name]
              if (h === 'checking') return <span className="text-muted">در حال بررسی…</span>
              if (!h) return <Button size="sm" variant="ghost" onClick={() => check(m.name)}>بررسی</Button>
              return h.ok ? <Badge tone="ok">سالم</Badge> : <span title={h.error}><Badge tone="danger">ناسالم</Badge></span>
            },
          },
          {
            key: 'x',
            header: '',
            render: (m) =>
              m.inDb ? (
                <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`مدل «${m.name}» از درگاه مدل‌ها حذف شود؟`, () => gateway.deleteModel(m.id), 'مدل حذف شد.')}>
                  حذف
                </Button>
              ) : (
                <span className="text-[12px] text-muted" title="این مدل در config.yaml تعریف شده است">فایل پیکربندی</span>
              ),
          },
        ]}
      />
      {Object.values(health).some((h) => h !== 'checking' && !h.ok) && (
        <div className="flex flex-col gap-2 rounded-[12px] bg-white p-4 text-[12px]">
          <p className="font-fa-bold font-bold text-danger">خطاهای سلامت</p>
          {Object.entries(health).map(([name, h]) =>
            h !== 'checking' && !h.ok ? (
              <p key={name} dir="ltr" className="text-muted" style={{ textAlign: 'right' }}>
                <b className="text-ink">{name}</b>: {h.error}
              </p>
            ) : null,
          )}
        </div>
      )}
      <p className="text-[12px] text-muted">طبقه‌بندی داده و سطح ریسک، برچسب‌های حکمرانی هستند و در همین مرورگر ذخیره می‌شوند. افزودن مدل از رابط نیازمند فعال بودن <code dir="ltr">STORE_MODEL_IN_DB=True</code> در درگاه مدل‌ها است.</p>

      <Dialog open={open} title="افزودن مدل" onClose={() => setOpen(false)}>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Grid2>
            <Select label="ارائه‌دهنده" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
              {providers.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
            <Select label="نوع" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              <option value="chat">گفتگو</option>
              <option value="embedding">Embedding</option>
              <option value="image_generation">تولید تصویر</option>
              <option value="audio_transcription">تبدیل گفتار به متن</option>
              <option value="audio_speech">تبدیل متن به گفتار</option>
              <option value="rerank">رتبه‌بندی مجدد (Rerank)</option>
            </Select>
          </Grid2>
          <Field label="شناسه مدل نزد ارائه‌دهنده" dir="ltr" placeholder={provider.example} value={form.modelId} onChange={(e) => setForm({ ...form, modelId: e.target.value, name: form.name || e.target.value })} />
          <Field label="نام عمومی (برای کاربران)" dir="ltr" placeholder="gpt-4o" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} hint="چند استقرار با یک نام عمومی، به‌صورت خودکار بین هم توزیع بار می‌شوند." />
          {needsBase && <Field label="آدرس API" dir="ltr" placeholder="https://..." value={form.apiBase} onChange={(e) => setForm({ ...form, apiBase: e.target.value })} />}
          <Field label="کلید API ارائه‌دهنده" type="password" dir="ltr" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} hint="به‌صورت رمزنگاری‌شده در پایگاه دادهٔ درگاه مدل‌ها ذخیره می‌شود. می‌توانید از os.environ/NAME استفاده کنید." />
          {form.provider === 'azure' && <Field label="نسخه API" dir="ltr" placeholder="2024-10-21" value={form.apiVersion} onChange={(e) => setForm({ ...form, apiVersion: e.target.value })} />}
          <Grid2>
            <Field label="هزینه ورودی هر میلیون توکن ($)" type="number" min={0} step="any" dir="ltr" value={form.inCost} onChange={(e) => setForm({ ...form, inCost: e.target.value })} />
            <Field label="هزینه خروجی هر میلیون توکن ($)" type="number" min={0} step="any" dir="ltr" value={form.outCost} onChange={(e) => setForm({ ...form, outCost: e.target.value })} />
            <Field label="RPM" type="number" min={0} dir="ltr" value={form.rpm} onChange={(e) => setForm({ ...form, rpm: e.target.value })} />
            <Field label="TPM" type="number" min={0} dir="ltr" value={form.tpm} onChange={(e) => setForm({ ...form, tpm: e.target.value })} />
          </Grid2>
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="افزودن مدل" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

function McpServers() {
  const { gateway } = useGateway()
  const servers = useGatewayData((g) => g.mcpServers())
  const action = useAction()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', url: '', transport: 'http', description: '', authType: 'none' })

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">ابزارهای Model Context Protocol که از طریق درگاه مدل‌ها در اختیار مدل‌ها قرار می‌گیرند.</p>
        <Button onClick={() => { action.setError(null); setForm({ name: '', url: '', transport: 'http', description: '', authType: 'none' }); setOpen(true) }}>افزودن سرور MCP</Button>
      </Toolbar>
      {servers.error && <Alert>{servers.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<McpServer>
        loading={servers.loading}
        rows={servers.data}
        rowKey={(s) => s.id}
        empty="سرور MCP ثبت نشده است."
        columns={[
          { key: 'n', header: 'نام', render: (s) => <span dir="ltr">{s.name}</span> },
          { key: 'u', header: 'آدرس', render: (s) => <span dir="ltr" className="font-mono text-[12px]">{s.url}</span> },
          { key: 't', header: 'انتقال', render: (s) => <span dir="ltr">{s.transport}</span> },
          { key: 'd', header: 'توضیح', render: (s) => s.description ?? '—' },
          { key: 's', header: 'وضعیت', render: (s) => (s.status === 'healthy' ? <Badge tone="ok">سالم</Badge> : s.status === 'unhealthy' ? <Badge tone="danger">ناسالم</Badge> : <Badge tone="neutral">نامشخص</Badge>) },
          {
            key: 'x',
            header: '',
            render: (s) => (
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`سرور «${s.name}» حذف شود؟`, () => gateway.deleteMcpServer(s.id), 'سرور MCP حذف شد.')}>
                حذف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={open} title="افزودن سرور MCP" onClose={() => setOpen(false)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.name.trim() || !form.url.trim()) return action.setError('نام و آدرس الزامی است.')
            void action.run(() => gateway.createMcpServer({ ...form, name: form.name.trim(), url: form.url.trim() }), 'سرور MCP اضافه شد.').then((r) => r.ok && setOpen(false))
          }}
        >
          <Field label="نام (بدون فاصله)" dir="ltr" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value.replace(/\s/g, '_') })} />
          <Field label="آدرس" dir="ltr" placeholder="https://mcp.example.ir/mcp" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <Grid2>
            <Select label="نوع انتقال" value={form.transport} onChange={(e) => setForm({ ...form, transport: e.target.value })}>
              <option value="http">Streamable HTTP</option>
              <option value="sse">SSE</option>
            </Select>
            <Select label="احراز هویت" value={form.authType} onChange={(e) => setForm({ ...form, authType: e.target.value })}>
              <option value="none">ندارد</option>
              <option value="bearer_token">Bearer token</option>
              <option value="api_key">API key</option>
              <option value="basic">Basic</option>
            </Select>
          </Grid2>
          <TextArea label="توضیح" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="افزودن سرور" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

export default function Inventory() {
  const [tab, setTab] = useState<'models' | 'mcp'>('models')
  const models = useGatewayData((g) => g.models())
  const teams = useGatewayData((g) => g.teams())

  const list = models.data ?? []
  const providerSet = new Set(list.map((m) => m.provider))
  const local = list.filter((m) => isLocal(m.provider, m.apiBase)).length
  const restricted = list.filter((m) => {
    const ts = teams.data ?? []
    return ts.length > 0 && ts.every((t) => t.models.length > 0 && !t.models.includes(m.name) && !t.models.includes('all-proxy-models'))
  }).length
  const loading = !models.data && models.loading

  return (
    <>
      <PageHeader title="فهرست سامانه‌های هوش مصنوعی" subtitle="مدل‌های مجاز هوش مصنوعی و ریسک ارائه‌دهندگان را مدیریت کنید." />
      <StatGrid>
        <StatCard label="مدل‌ها" loading={loading} value={n(list.length)} hint="ثبت‌شده در درگاه مدل‌ها" />
        <StatCard label="ارائه‌دهندگان" loading={loading} value={n(providerSet.size)} hint="متصل" />
        <StatCard label="محدودشده" loading={loading} value={n(restricted)} tone={restricted ? 'warn' : 'teal'} hint="بدون دسترسی هیچ تیمی" />
        <StatCard label="محلی" loading={loading} value={n(local)} hint="میزبانی‌شده در سازمان" />
      </StatGrid>
      <Tabs
        label="بخش‌های فهرست"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'models', label: 'مدل‌ها', count: models.data?.length },
          { id: 'mcp', label: 'سرورهای MCP' },
        ]}
      />
      {tab === 'models' ? <Models /> : <McpServers />}
    </>
  )
}
