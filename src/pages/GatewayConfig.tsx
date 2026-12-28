import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, DataTable, Dialog, Field, FormActions, Grid2, Notices, PageHeader, SectionTitle, Select, StatCard, StatGrid, Tabs, Toolbar } from '@/components/ui'
import { n, numOrNull, relativeTime } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { Credential, Fallback, Integration, PassThrough, RouterConfig } from '@/lib/types'

type Tab = 'routing' | 'credentials' | 'passthrough' | 'observability'

const strategies = [
  { id: 'simple-shuffle', label: 'توزیع تصادفی (پیش‌فرض)' },
  { id: 'least-busy', label: 'کم‌بارترین استقرار' },
  { id: 'usage-based-routing-v2', label: 'بر اساس مصرف TPM/RPM' },
  { id: 'latency-based-routing', label: 'کمترین تأخیر' },
  { id: 'cost-based-routing', label: 'کمترین هزینه' },
]

const providers = ['openai', 'azure', 'anthropic', 'gemini', 'vertex_ai', 'bedrock', 'mistral', 'groq', 'deepseek', 'cohere', 'openai_compatible']

function FallbackEditor({ title, hint, rows, models, onChange }: { title: string; hint: string; rows: Fallback[]; models: string[]; onChange: (r: Fallback[]) => void }) {
  const selectCls = 'h-10 w-full rounded-[10px] border border-line bg-canvas px-3 text-[13px] focus:border-teal focus:outline-none'
  const set = (i: number, patch: Partial<Fallback>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-fa-bold text-[14px] font-bold">{title}</h3>
          <p className="text-[12px] text-muted">{hint}</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => onChange([...rows, { model: models[0] ?? '', to: [] }])} disabled={!models.length}>
          افزودن مسیر
        </Button>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-1 items-end gap-3 rounded-[10px] border border-line p-3 sm:grid-cols-[1fr_2fr_auto]">
          <label className="flex flex-col gap-1.5 text-[12px] text-muted">
            مدل اصلی
            <select dir="ltr" className={selectCls} value={r.model} onChange={(e) => set(i, { model: e.target.value })}>
              {[...new Set([r.model, ...models])].filter(Boolean).map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-1.5 text-[12px] text-muted">
            <span>جایگزین‌ها به ترتیب اولویت</span>
            <div className="flex flex-wrap gap-1.5">
              {models.filter((m) => m !== r.model).map((m) => {
                const idx = r.to.indexOf(m)
                const on = idx >= 0
                return (
                  <button
                    key={m}
                    type="button"
                    dir="ltr"
                    aria-pressed={on}
                    onClick={() => set(i, { to: on ? r.to.filter((x) => x !== m) : [...r.to, m] })}
                    className={`h-8 rounded-full border px-3 text-[12px] transition-colors ${on ? 'border-teal bg-teal text-white' : 'border-line bg-white text-ink hover:border-teal'}`}
                  >
                    {on ? `${idx + 1}. ` : ''}{m}
                  </button>
                )
              })}
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))}>حذف</Button>
        </div>
      ))}
      {!rows.length && <p className="rounded-[10px] bg-canvas px-4 py-3 text-[13px] text-muted">مسیری تعریف نشده است.</p>}
    </div>
  )
}

function Routing() {
  const { gateway } = useGateway()
  const config = useGatewayData((g) => g.routerConfig())
  const models = useGatewayData((g) => g.models())
  const action = useAction()
  const [form, setForm] = useState<RouterConfig | null>(null)
  const [raw, setRaw] = useState({ numRetries: '', timeout: '', allowedFails: '', cooldownTime: '' })

  useEffect(() => {
    if (!config.data) return
    setForm(config.data)
    const s = (v: number | null) => (v === null ? '' : String(v))
    setRaw({ numRetries: s(config.data.numRetries), timeout: s(config.data.timeout), allowedFails: s(config.data.allowedFails), cooldownTime: s(config.data.cooldownTime) })
  }, [config.data])

  const names = [...new Set((models.data ?? []).map((m) => m.name))]

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    await action.run(
      () => gateway.updateRouterConfig({ ...form, numRetries: numOrNull(raw.numRetries), timeout: numOrNull(raw.timeout), allowedFails: numOrNull(raw.allowedFails), cooldownTime: numOrNull(raw.cooldownTime) }),
      'تنظیمات مسیریابی ذخیره شد.',
    )
  }

  if (config.error && !form) return <Alert>{config.error}</Alert>
  if (!form) return <p className="rounded-[12px] bg-white p-6 text-center text-[13px] text-muted">در حال بارگذاری…</p>

  return (
    <form onSubmit={save} className="flex flex-col gap-[22px]">
      {!form.loaded && <Alert tone="info">بک‌اند مقادیر فعلی مسیریابی را گزارش نکرد. با ذخیره، مقادیر زیر جایگزین تنظیمات فعلی می‌شوند.</Alert>}
      <Card title="راهبرد توزیع بار" subtitle="درخواست‌ها بین استقرارهایی که نام عمومی یکسان دارند چگونه پخش شوند.">
        <div className="flex flex-col gap-4">
          <Select label="راهبرد" value={form.routingStrategy} onChange={(e) => setForm({ ...form, routingStrategy: e.target.value })}>
            {strategies.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </Select>
          <Grid2>
            <Field label="تعداد تلاش مجدد" type="number" min={0} dir="ltr" value={raw.numRetries} onChange={(e) => setRaw({ ...raw, numRetries: e.target.value })} placeholder="پیش‌فرض" />
            <Field label="مهلت پاسخ (ثانیه)" type="number" min={1} dir="ltr" value={raw.timeout} onChange={(e) => setRaw({ ...raw, timeout: e.target.value })} placeholder="پیش‌فرض" />
            <Field label="خطای مجاز پیش از تعلیق" type="number" min={0} dir="ltr" value={raw.allowedFails} onChange={(e) => setRaw({ ...raw, allowedFails: e.target.value })} placeholder="پیش‌فرض" hint="پس از این تعداد خطا در هر دقیقه، استقرار موقتاً کنار گذاشته می‌شود." />
            <Field label="مدت تعلیق (ثانیه)" type="number" min={0} dir="ltr" value={raw.cooldownTime} onChange={(e) => setRaw({ ...raw, cooldownTime: e.target.value })} placeholder="پیش‌فرض" />
          </Grid2>
        </div>
      </Card>
      <Card title="مسیرهای جایگزین" subtitle="اگر مدل اصلی خطا دهد یا در دسترس نباشد، درخواست به‌ترتیب به جایگزین‌ها ارسال می‌شود.">
        <div className="flex flex-col gap-6">
          <FallbackEditor title="جایگزین عمومی" hint="برای خطاهای سرویس، محدودیت نرخ و قطعی." rows={form.fallbacks} models={names} onChange={(fallbacks) => setForm({ ...form, fallbacks })} />
          <div className="h-px bg-canvas" />
          <FallbackEditor title="جایگزین پنجره متنی" hint="وقتی طول درخواست از ظرفیت مدل اصلی بیشتر است." rows={form.contextFallbacks} models={names} onChange={(contextFallbacks) => setForm({ ...form, contextFallbacks })} />
        </div>
      </Card>
      <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={action.busy}>{action.busy ? 'در حال ذخیره…' : 'ذخیره تنظیمات مسیریابی'}</Button>
        <span className="text-[12px] text-muted">ذخیره از رابط نیازمند فعال بودن ذخیره پیکربندی در پایگاه داده بک‌اند است.</span>
      </div>
    </form>
  )
}

function Credentials() {
  const { gateway } = useGateway()
  const creds = useGatewayData((g) => g.credentials())
  const action = useAction()
  const empty = { name: '', provider: 'openai', apiKey: '', apiBase: '', apiVersion: '' }
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim() || !form.apiKey.trim()) return action.setError('نام و کلید API الزامی است.')
    const r = await action.run(
      () => gateway.createCredential({ name: form.name.trim(), provider: form.provider, apiKey: form.apiKey.trim(), apiBase: form.apiBase.trim() || null, apiVersion: form.apiVersion.trim() || null }),
      'اعتبارنامه ذخیره شد.',
    )
    if (r.ok) setOpen(false)
  }

  return (
    <>
      <Toolbar>
        <p className="max-w-2xl text-[13px] text-muted">کلیدهای ارائه‌دهندگان را یک‌بار ذخیره کنید و هنگام افزودن مدل‌ها از آن‌ها استفاده کنید. مقادیر محرمانه رمزنگاری می‌شوند و هرگز به مرورگر بازگردانده نمی‌شوند.</p>
        <Button onClick={() => { action.setError(null); setForm(empty); setOpen(true) }}>اعتبارنامه جدید</Button>
      </Toolbar>
      {creds.error && <Alert>{creds.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Credential>
        loading={creds.loading}
        rows={creds.data}
        rowKey={(c) => c.name}
        empty="اعتبارنامه‌ای ثبت نشده است."
        columns={[
          { key: 'n', header: 'نام', render: (c) => <span dir="ltr" className="font-fa-bold font-bold">{c.name}</span> },
          { key: 'p', header: 'ارائه‌دهنده', render: (c) => <span dir="ltr">{c.provider}</span> },
          { key: 'b', header: 'آدرس API', render: (c) => <span dir="ltr" className="text-muted">{c.apiBase ?? 'پیش‌فرض'}</span> },
          { key: 'k', header: 'کلید', render: () => <span dir="ltr" className="font-mono text-muted">••••••••</span> },
          { key: 'c', header: 'ایجاد', render: (c) => (c.createdAt ? relativeTime(c.createdAt) : '—') },
          {
            key: 'x',
            header: '',
            render: (c) => (
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`اعتبارنامه «${c.name}» حذف شود؟ مدل‌هایی که از آن استفاده می‌کنند از کار می‌افتند.`, () => gateway.deleteCredential(c.name), 'اعتبارنامه حذف شد.')}>
                حذف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={open} title="اعتبارنامه جدید" onClose={() => setOpen(false)}>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Grid2>
            <Field label="نام" dir="ltr" placeholder="openai-prod" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Select label="ارائه‌دهنده" dir="ltr" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
              {providers.map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Grid2>
          <Field label="کلید API" type="password" dir="ltr" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />
          <Grid2>
            <Field label="آدرس API (اختیاری)" dir="ltr" placeholder="https://..." value={form.apiBase} onChange={(e) => setForm({ ...form, apiBase: e.target.value })} />
            <Field label="نسخه API (اختیاری)" dir="ltr" placeholder="2024-10-21" value={form.apiVersion} onChange={(e) => setForm({ ...form, apiVersion: e.target.value })} />
          </Grid2>
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ذخیره اعتبارنامه" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

function PassThroughs() {
  const { gateway, connection } = useGateway()
  const rows = useGatewayData((g) => g.passThroughEndpoints())
  const action = useAction()
  const empty = { path: '', target: '', headerName: 'Authorization', headerValue: '' }
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(empty)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const path = '/' + form.path.trim().replace(/^\/+/, '')
    if (path === '/' || !/^https?:\/\//.test(form.target.trim())) return action.setError('مسیر و آدرس مقصد معتبر (http/https) را وارد کنید.')
    const headers = form.headerName.trim() && form.headerValue.trim() ? { [form.headerName.trim()]: form.headerValue.trim() } : {}
    const r = await action.run(() => gateway.createPassThrough({ path, target: form.target.trim(), headers }), 'مسیر عبوری ایجاد شد.')
    if (r.ok) setOpen(false)
  }

  const base = connection?.mode === 'direct' ? connection.baseUrl.replace(/\/+$/, '') : '‹آدرس درگاه›'

  return (
    <>
      <Toolbar>
        <p className="max-w-2xl text-[13px] text-muted">درخواست‌ها به سرویس‌های دیگر را از مسیر درگاه عبور دهید تا با کلیدهای مجازی، احراز هویت و ثبت هزینه کنترل شوند؛ بدون اینکه کلید اصلی سرویس در اختیار کاربران قرار گیرد.</p>
        <Button onClick={() => { action.setError(null); setForm(empty); setOpen(true) }}>مسیر جدید</Button>
      </Toolbar>
      {rows.error && <Alert>{rows.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<PassThrough>
        loading={rows.loading}
        rows={rows.data}
        rowKey={(p) => p.id}
        empty="مسیر عبوری تعریف نشده است."
        columns={[
          { key: 'p', header: 'آدرس روی درگاه', render: (p) => <code dir="ltr" className="font-mono text-[12px]">{base}{p.path}</code> },
          { key: 't', header: 'مقصد', render: (p) => <span dir="ltr" className="text-muted">{p.target}</span> },
          { key: 'h', header: 'سرآیندهای تزریقی', render: (p) => (p.headers.length ? p.headers.map((h) => <Badge key={h} tone="neutral">{h}</Badge>) : <span className="text-muted">—</span>) },
          {
            key: 'x',
            header: '',
            render: (p) => (
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`مسیر «${p.path}» حذف شود؟`, () => gateway.deletePassThrough(p.id), 'مسیر حذف شد.')}>
                حذف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={open} title="مسیر عبوری جدید" onClose={() => setOpen(false)}>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Field label="مسیر روی درگاه" dir="ltr" placeholder="/cohere" value={form.path} onChange={(e) => setForm({ ...form, path: e.target.value })} />
          <Field label="آدرس مقصد" dir="ltr" placeholder="https://api.cohere.com" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
          <Grid2>
            <Field label="نام سرآیند" dir="ltr" value={form.headerName} onChange={(e) => setForm({ ...form, headerName: e.target.value })} />
            <Field label="مقدار سرآیند" type="password" dir="ltr" autoComplete="off" placeholder="Bearer ..." value={form.headerValue} onChange={(e) => setForm({ ...form, headerValue: e.target.value })} hint="مثلاً کلید سرویس مقصد؛ در سمت سرور نگهداری می‌شود." />
          </Grid2>
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ایجاد مسیر" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

const callbackType: Record<string, string> = { success: 'موفق', failure: 'ناموفق', success_and_failure: 'همه درخواست‌ها', alerting: 'هشدار' }

function IntegrationList({ rows, empty }: { rows: Integration[]; empty: string }) {
  return (
    <div className="flex flex-col divide-y divide-canvas">
      {rows.map((c) => (
        <div key={c.name} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-col gap-1">
            <span dir="ltr" className="font-fa-bold text-[14px] font-bold" style={{ textAlign: 'right' }}>{c.name}</span>
            {c.variables.length > 0 && <span dir="ltr" className="font-mono text-[11px] text-muted" style={{ textAlign: 'right' }}>{c.variables.join(' · ')}</span>}
          </div>
          <Badge tone="ok">{callbackType[c.type] ?? c.type}</Badge>
        </div>
      ))}
      {!rows.length && <p className="py-4 text-[13px] text-muted">{empty}</p>}
    </div>
  )
}

function ObservabilityTab() {
  const { gateway } = useGateway()
  const obs = useGatewayData((g) => g.observability())
  const health = useGatewayData((g) => g.systemHealth())
  const action = useAction()
  const ping = health.data?.cachePing

  return (
    <>
      <StatGrid>
        <StatCard label="وضعیت حافظه نهان" loading={!health.data && health.loading} value={ping ? (ping.ok ? 'فعال' : 'غیرفعال') : '—'} tone={ping?.ok ? 'teal' : 'warn'} hint={<span dir="auto">{ping?.detail ?? health.data?.cache ?? '—'}</span>} />
        <StatCard label="ثبت‌کننده‌های فعال" loading={!obs.data && obs.loading} value={n(obs.data?.callbacks.length ?? 0)} hint="ارسال رویدادها به سامانه‌های پایش" />
        <StatCard label="کانال‌های هشدار" loading={!obs.data && obs.loading} value={n(obs.data?.alerts.length ?? 0)} hint="بودجه، کندی و قطعی" />
      </StatGrid>
      {(obs.error || health.error) && <Alert>{obs.error ?? health.error}</Alert>}
      <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      <Card
        title="حافظه نهان پاسخ‌ها"
        subtitle="پاسخ درخواست‌های تکراری از حافظه نهان برگردانده می‌شود تا هزینه و تأخیر کاهش یابد."
        actions={
          <Button variant="danger" size="sm" disabled={action.busy || !ping?.ok} onClick={() => action.confirmRun('همه پاسخ‌های ذخیره‌شده در حافظه نهان پاک شوند؟', () => gateway.flushCache(), 'حافظه نهان پاک شد.')}>
            پاک‌سازی کامل
          </Button>
        }
      >
        <p className="text-[13px] text-muted">نرخ استفاده از حافظه نهان در «ردپای حسابرسی» برای هر درخواست قابل مشاهده است. پیکربندی نوع حافظه (Redis، S3، معنایی) در فایل پیکربندی بک‌اند انجام می‌شود.</p>
      </Card>
      <Grid2>
        <Card title="ثبت و پایش" subtitle="Langfuse، OpenTelemetry، Prometheus، Datadog و …">
          <IntegrationList rows={obs.data?.callbacks ?? []} empty={obs.loading ? 'در حال بارگذاری…' : 'هیچ ثبت‌کننده‌ای فعال نیست.'} />
        </Card>
        <Card title="هشدارها" subtitle="اعلان عبور از بودجه، کندی و خطای مدل‌ها">
          <IntegrationList rows={obs.data?.alerts ?? []} empty={obs.loading ? 'در حال بارگذاری…' : 'کانال هشداری پیکربندی نشده است.'} />
        </Card>
      </Grid2>
    </>
  )
}

export default function GatewayConfig() {
  const [tab, setTab] = useState<Tab>('routing')
  return (
    <>
      <PageHeader title="پیکربندی درگاه" subtitle="مسیریابی، جایگزین‌ها، اعتبارنامه‌ها، مسیرهای عبوری و پایش درگاه را مدیریت کنید." />
      <Tabs<Tab>
        label="بخش پیکربندی"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'routing', label: 'مسیریابی و جایگزین‌ها' },
          { id: 'credentials', label: 'اعتبارنامه‌ها' },
          { id: 'passthrough', label: 'مسیرهای عبوری' },
          { id: 'observability', label: 'حافظه نهان و پایش' },
        ]}
      />
      <SectionTitle>{{ routing: 'مسیریابی و جایگزین‌ها', credentials: 'اعتبارنامه‌های ارائه‌دهندگان', passthrough: 'مسیرهای عبوری', observability: 'حافظه نهان و پایش' }[tab]}</SectionTitle>
      {tab === 'routing' && <Routing />}
      {tab === 'credentials' && <Credentials />}
      {tab === 'passthrough' && <PassThroughs />}
      {tab === 'observability' && <ObservabilityTab />}
    </>
  )
}
