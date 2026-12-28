import { useState } from 'react'
import { Alert, Badge, Button, Check, DataTable, Dialog, Field, FormActions, Grid2, Notices, SectionTitle, Select, StatCard, StatGrid, Toolbar } from '@/components/ui'
import { n, pct } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { Guardrail } from '@/lib/types'

const modeLabel: Record<string, string> = {
  pre_call: 'پیش از ارسال',
  during_call: 'هم‌زمان با ارسال',
  post_call: 'پس از پاسخ',
  logging_only: 'فقط ثبت',
}

const engines = [
  { id: 'presidio', label: 'Microsoft Presidio · حفاظت از اطلاعات شخصی', base: true, key: false },
  { id: 'lakera_v2', label: 'Lakera · تزریق دستور', base: false, key: true },
  { id: 'aporia', label: 'Aporia', base: true, key: true },
  { id: 'bedrock', label: 'AWS Bedrock Guardrails', base: false, key: false },
  { id: 'guardrails_ai', label: 'Guardrails AI', base: true, key: false },
  { id: 'aim', label: 'AIM Security', base: false, key: true },
  { id: 'lasso', label: 'Lasso Security', base: false, key: true },
  { id: 'pangea', label: 'Pangea', base: false, key: true },
  { id: 'openai_moderation', label: 'OpenAI Moderation', base: false, key: true },
  { id: 'hide-secrets', label: 'پنهان‌سازی اسرار (Enterprise)', base: false, key: false },
]

type Form = { name: string; type: string; mode: string; defaultOn: boolean; apiKey: string; apiBase: string; bedrockId: string; bedrockVersion: string }
const emptyForm: Form = { name: '', type: 'presidio', mode: 'pre_call', defaultOn: true, apiKey: '', apiBase: '', bedrockId: '', bedrockVersion: 'DRAFT' }

export default function Guardrails() {
  const { gateway } = useGateway()
  const guardrails = useGatewayData((g) => g.guardrails())
  const activity = useGatewayData((g) => g.activity(30))
  const keys = useGatewayData((g) => g.keys())
  const teams = useGatewayData((g) => g.teams())
  const logs = useGatewayData((g) => g.logs(30))
  const action = useAction()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<Form>(emptyForm)

  const gr = guardrails.data ?? []
  const t = activity.data?.totals
  const blockedKeys = (keys.data ?? []).filter((k) => k.blocked).length
  const overBudget = (teams.data ?? []).filter((x) => x.maxBudget && x.spend >= x.maxBudget).length
  const recentErrors = (logs.data ?? []).filter((l) => l.status === 'failure').slice(0, 5)
  const engine = engines.find((e) => e.id === form.type)!

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return action.setError('نام قاعده را وارد کنید.')
    const extra: Record<string, string> = {}
    if (engine.key && form.apiKey.trim()) extra.api_key = form.apiKey.trim()
    if (engine.base && form.apiBase.trim()) extra[form.type === 'presidio' ? 'presidio_analyzer_api_base' : 'api_base'] = form.apiBase.trim()
    if (form.type === 'bedrock') {
      extra.guardrailIdentifier = form.bedrockId.trim()
      extra.guardrailVersion = form.bedrockVersion.trim()
    }
    const r = await action.run(() => gateway.createGuardrail({ name: form.name.trim(), type: form.type, mode: form.mode, defaultOn: form.defaultOn, extra }), 'قاعده جدید ثبت شد.')
    if (r.ok) setOpen(false)
  }

  return (
    <>
      {(activity.error || keys.error) && <Alert>{activity.error ?? keys.error}</Alert>}
      <StatGrid>
        <StatCard label="سیاست‌های فعال" loading={!guardrails.data && guardrails.loading} value={n(gr.length)} hint={`${n(gr.filter((g) => g.defaultOn).length)} مورد روی همه درخواست‌ها`} />
        <StatCard label="درخواست‌های ردشده" loading={!activity.data && activity.loading} value={t ? n(t.failed) : '—'} hint={t?.requests ? `${pct((t.failed / t.requests) * 100)} از درخواست‌های ۳۰ روز اخیر` : 'تمام کنترل‌های اعمال‌شده'} />
        <StatCard label="کلیدهای مسدود" loading={!keys.data && keys.loading} value={n(blockedKeys)} tone={blockedKeys ? 'warn' : 'teal'} hint="دسترسی معلق‌شده" />
        <StatCard label="عبور از سقف بودجه" loading={!teams.data && teams.loading} value={n(overBudget)} tone={overBudget ? 'danger' : 'teal'} hint="تیم‌های نیازمند پیگیری" />
      </StatGrid>

      <SectionTitle actions={<Button onClick={() => { action.setError(null); setForm(emptyForm); setOpen(true) }}>قاعده جدید</Button>}>قواعد سیاست‌گذاری (Guardrails)</SectionTitle>
      {guardrails.error && <Alert>{guardrails.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Guardrail>
        loading={guardrails.loading}
        rows={guardrails.data}
        rowKey={(g) => g.id ?? g.name}
        empty={<>هیچ Guardrail در درگاه مدل‌ها پیکربندی نشده است. با «قاعده جدید» یا بخش <code dir="ltr">guardrails</code> فایل <code dir="ltr">config.yaml</code> قاعده تعریف کنید.</>}
        columns={[
          { key: 'n', header: 'قاعده', render: (g) => <span dir="ltr">{g.name}</span> },
          { key: 't', header: 'موتور بررسی', render: (g) => <span dir="ltr">{g.type}</span> },
          { key: 'm', header: 'مرحله اجرا', render: (g) => g.mode.split('، ').map((m) => modeLabel[m] ?? m).join('، ') },
          { key: 's', header: 'دامنه', render: (g) => (g.defaultOn ? 'همه درخواست‌ها' : 'به تفکیک کلید یا درخواست') },
          { key: 'st', header: 'وضعیت', render: () => <Badge tone="ok">فعال</Badge> },
          {
            key: 'x',
            header: '',
            render: (g) =>
              g.id && g.inDb ? (
                <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`قاعده «${g.name}» حذف شود؟`, () => gateway.deleteGuardrail(g.id!), 'قاعده حذف شد.')}>
                  حذف
                </Button>
              ) : (
                <span className="text-[12px] text-muted">فایل پیکربندی</span>
              ),
          },
        ]}
      />
      <p className="text-[12px] text-muted">
        قواعدی که روی «همه درخواست‌ها» نیستند با فیلد <code dir="ltr">guardrails</code> در درخواست یا تنظیمات کلید فعال می‌شوند. محدودیت بودجه، فهرست مدل‌های مجاز و نرخ درخواست در «دسترسی و تیم‌ها» اعمال می‌شوند.
      </p>

      <SectionTitle actions={<a href="#/audit" className="text-[13px] text-teal hover:underline">ردپای حسابرسی</a>}>آخرین تصمیم‌های ردشده</SectionTitle>
      <div className="flex flex-col divide-y divide-canvas rounded-[12px] bg-white">
        {recentErrors.map((l) => (
          <div key={l.requestId} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[13px]">
            <span dir="ltr" className="font-mono text-[12px] text-muted">{l.requestId.slice(0, 18)}</span>
            <span dir="ltr">{l.model}</span>
            <span className="min-w-0 flex-1 truncate text-danger" dir="ltr" style={{ textAlign: 'right' }} title={l.error ?? ''}>{l.error ?? 'خطای ثبت‌نشده'}</span>
          </div>
        ))}
        {!recentErrors.length && <p className="px-5 py-6 text-center text-[13px] text-muted">{logs.loading ? 'در حال بارگذاری…' : 'در ۳۰ روز اخیر درخواست ردشده‌ای ثبت نشده است.'}</p>}
      </div>

      <Dialog open={open} title="قاعده جدید" onClose={() => setOpen(false)}>
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Field label="نام قاعده" dir="ltr" placeholder="pii-masking" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label="موتور بررسی" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            {engines.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </Select>
          <Select label="مرحله اجرا" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
            {Object.entries(modeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          {(engine.key || engine.base) && (
            <Grid2>
              {engine.key && <Field label="کلید API سرویس" type="password" dir="ltr" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} />}
              {engine.base && <Field label="آدرس سرویس" dir="ltr" placeholder="https://..." value={form.apiBase} onChange={(e) => setForm({ ...form, apiBase: e.target.value })} />}
            </Grid2>
          )}
          {form.type === 'bedrock' && (
            <Grid2>
              <Field label="Guardrail identifier" dir="ltr" value={form.bedrockId} onChange={(e) => setForm({ ...form, bedrockId: e.target.value })} />
              <Field label="Guardrail version" dir="ltr" value={form.bedrockVersion} onChange={(e) => setForm({ ...form, bedrockVersion: e.target.value })} />
            </Grid2>
          )}
          <Check label="اعمال روی همه درخواست‌ها (default_on)" checked={form.defaultOn} onChange={(v) => setForm({ ...form, defaultOn: v })} />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ثبت قاعده" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}
