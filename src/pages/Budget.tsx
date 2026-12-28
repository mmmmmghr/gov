import { useState } from 'react'
import { Alert, Bar, Button, DataTable, Dialog, Field, FormActions, Grid2, ModelPicker, Notices, PageHeader, Select, StatCard, StatGrid, Tabs, TextArea, Toolbar } from '@/components/ui'
import { durationLabel, money, n, numOrNull, pct } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { BudgetTemplate, Tag, Team } from '@/lib/types'

function usage(t: { spend: number; maxBudget: number | null }) {
  return t.maxBudget ? (t.spend / t.maxBudget) * 100 : null
}

function UsageCell({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">—</span>
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0">{pct(value)}</span>
      <Bar value={value} tone={value >= 100 ? 'danger' : value >= 80 ? 'warn' : 'teal'} />
    </div>
  )
}

function TeamBudgets() {
  const { gateway, prefs } = useGateway()
  const teams = useGatewayData((g) => g.teams(), [], 60000)
  const action = useAction()
  const [editing, setEditing] = useState<Team | null>(null)
  const [value, setValue] = useState('')

  return (
    <>
      {teams.error && <Alert>{teams.error}</Alert>}
      {!editing && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Team>
        loading={teams.loading}
        rows={teams.data}
        rowKey={(t) => t.id}
        empty={<>تیمی تعریف نشده است. از بخش <a className="text-teal underline" href="#/access">دسترسی و تیم‌ها</a> تیم بسازید.</>}
        columns={[
          { key: 'a', header: 'واحد سازمانی', render: (t) => t.alias },
          { key: 'b', header: 'سقف بودجه', render: (t) => (t.maxBudget === null ? 'نامحدود' : money(t.maxBudget, prefs.rate)) },
          { key: 'p', header: 'دوره', render: (t) => (t.budgetDuration ? (durationLabel[t.budgetDuration] ?? t.budgetDuration) : '—') },
          { key: 'c', header: 'هزینه‌شده', render: (t) => money(t.spend, prefs.rate) },
          { key: 'd', header: 'درصد مصرف', className: 'w-[180px]', render: (t) => <UsageCell value={usage(t)} /> },
          {
            key: 'e',
            header: 'وضعیت',
            render: (t) => {
              const u = usage(t) ?? 0
              return u >= 100 ? <span className="text-danger">عبور از سقف</span> : u >= 80 ? <span className="text-warn">هشدار</span> : 'عادی'
            },
          },
          {
            key: 'f',
            header: '',
            render: (t) => (
              <Button size="sm" variant="secondary" onClick={() => { action.setError(null); setEditing(t); setValue(t.maxBudget?.toString() ?? '') }}>
                ویرایش سقف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={!!editing} title={`سقف بودجه ${editing?.alias ?? ''}`} onClose={() => setEditing(null)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!editing) return
            void action.run(() => gateway.updateTeam(editing.id, { maxBudget: numOrNull(value) }), 'سقف بودجه به‌روزرسانی شد.').then((r) => r.ok && setEditing(null))
          }}
        >
          <Field label="سقف بودجه (دلار، مطابق واحد درگاه مدل‌ها)" type="number" min={0} step="any" dir="ltr" value={value} onChange={(e) => setValue(e.target.value)} hint="برای حذف سقف، خالی بگذارید." />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ذخیره" onCancel={() => setEditing(null)} />
        </form>
      </Dialog>
    </>
  )
}

function ModelUsage() {
  const { prefs } = useGateway()
  const [days, setDays] = useState(30)
  const activity = useGatewayData((g) => g.activity(days), [days])
  const rows = activity.data?.byModel ?? []
  const total = rows.reduce((s, m) => s + m.spend, 0) || 1

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">{activity.data?.sampled ? 'بر اساس ۱۰۰ درخواست اخیر (نسخهٔ درگاه مدل‌ها گزارش روزانه را پشتیبانی نمی‌کند).' : 'بر اساس گزارش مصرف روزانهٔ درگاه مدل‌ها.'}</p>
        <select aria-label="بازه زمانی" value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-10 rounded-[10px] border border-line bg-white px-3 text-[13px] focus:border-teal focus:outline-none">
          <option value={7}>۷ روز اخیر</option>
          <option value={30}>۳۰ روز اخیر</option>
          <option value={90}>۹۰ روز اخیر</option>
        </select>
      </Toolbar>
      {activity.error && <Alert>{activity.error}</Alert>}
      <DataTable
        loading={activity.loading}
        rows={rows}
        rowKey={(m) => m.model}
        empty="مصرفی در این بازه ثبت نشده است."
        columns={[
          { key: 'm', header: 'مدل', render: (m) => <span dir="ltr">{m.model}</span> },
          { key: 'r', header: 'درخواست‌ها', render: (m) => n(m.requests) },
          { key: 't', header: 'توکن‌ها', render: (m) => n(m.tokens) },
          { key: 's', header: 'هزینه', render: (m) => money(m.spend, prefs.rate) },
          { key: 'p', header: 'سهم از هزینه', className: 'w-[200px]', render: (m) => <UsageCell value={(m.spend / total) * 100} /> },
        ]}
      />
    </>
  )
}

function Templates() {
  const { gateway, prefs } = useGateway()
  const budgets = useGatewayData((g) => g.budgets())
  const action = useAction()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ id: '', max: '', soft: '', tpm: '', rpm: '', duration: '30d' })

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">قالب‌های بودجه را می‌توان به مشتریان نهایی و اعضای تیم اختصاص داد.</p>
        <Button onClick={() => { action.setError(null); setForm({ id: '', max: '', soft: '', tpm: '', rpm: '', duration: '30d' }); setOpen(true) }}>قالب جدید</Button>
      </Toolbar>
      {budgets.error && <Alert>{budgets.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<BudgetTemplate>
        loading={budgets.loading}
        rows={budgets.data}
        rowKey={(b) => b.id}
        empty="قالب بودجه‌ای تعریف نشده است."
        columns={[
          { key: 'i', header: 'شناسه', render: (b) => <span dir="ltr">{b.id}</span> },
          { key: 'm', header: 'سقف', render: (b) => (b.maxBudget === null ? 'نامحدود' : money(b.maxBudget, prefs.rate)) },
          { key: 's', header: 'آستانه هشدار', render: (b) => (b.softBudget === null ? '—' : money(b.softBudget, prefs.rate)) },
          { key: 'l', header: 'محدودیت نرخ', render: (b) => (b.rpm || b.tpm ? <span dir="ltr">{[b.rpm && `${n(b.rpm)} RPM`, b.tpm && `${n(b.tpm)} TPM`].filter(Boolean).join(' · ')}</span> : '—') },
          { key: 'd', header: 'دوره', render: (b) => (b.duration ? (durationLabel[b.duration] ?? b.duration) : '—') },
          {
            key: 'x',
            header: '',
            render: (b) => (
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`قالب «${b.id}» حذف شود؟`, () => gateway.deleteBudget(b.id), 'قالب حذف شد.')}>
                حذف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={open} title="قالب بودجه جدید" onClose={() => setOpen(false)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.id.trim()) return action.setError('شناسه قالب را وارد کنید.')
            void action
              .run(() => gateway.createBudget({ id: form.id.trim(), maxBudget: numOrNull(form.max), softBudget: numOrNull(form.soft), tpm: numOrNull(form.tpm), rpm: numOrNull(form.rpm), duration: form.duration || null }), 'قالب ساخته شد.')
              .then((r) => r.ok && setOpen(false))
          }}
        >
          <Field label="شناسه قالب" dir="ltr" placeholder="standard-team" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} />
          <Grid2>
            <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value })} />
            <Field label="آستانه هشدار (دلار)" type="number" min={0} step="any" dir="ltr" value={form.soft} onChange={(e) => setForm({ ...form, soft: e.target.value })} />
            <Field label="RPM" type="number" min={0} dir="ltr" value={form.rpm} onChange={(e) => setForm({ ...form, rpm: e.target.value })} />
            <Field label="TPM" type="number" min={0} dir="ltr" value={form.tpm} onChange={(e) => setForm({ ...form, tpm: e.target.value })} />
          </Grid2>
          <Select label="دوره بازنشانی" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })}>
            <option value="">بدون بازنشانی</option>
            <option value="1d">روزانه</option>
            <option value="7d">هفتگی</option>
            <option value="30d">ماهانه</option>
          </Select>
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ساخت قالب" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

function Tags({ modelNames }: { modelNames: string[] }) {
  const { gateway, prefs } = useGateway()
  const tags = useGatewayData((g) => g.tags())
  const action = useAction()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', description: '', budget: '', models: [] as string[] })

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">
          برچسب‌ها هزینه را به پروژه یا محیط نسبت می‌دهند؛ در درخواست با <code dir="ltr">metadata.tags</code> ارسال می‌شوند.
        </p>
        <Button onClick={() => { action.setError(null); setForm({ name: '', description: '', budget: '', models: [] }); setOpen(true) }}>برچسب جدید</Button>
      </Toolbar>
      {tags.error && <Alert>{tags.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Tag>
        loading={tags.loading}
        rows={tags.data}
        rowKey={(t) => t.name}
        empty="برچسبی تعریف نشده است."
        columns={[
          { key: 'n', header: 'برچسب', render: (t) => <span dir="ltr">{t.name}</span> },
          { key: 'd', header: 'توضیح', render: (t) => t.description ?? '—' },
          { key: 'm', header: 'مدل‌ها', render: (t) => (t.models.length ? <span dir="ltr">{t.models.join(', ')}</span> : 'همه') },
          { key: 's', header: 'هزینه / سقف', render: (t) => `${money(t.spend, prefs.rate)} / ${t.maxBudget === null ? 'نامحدود' : money(t.maxBudget, prefs.rate)}` },
          { key: 'u', header: 'درصد مصرف', className: 'w-[180px]', render: (t) => <UsageCell value={usage(t)} /> },
          {
            key: 'x',
            header: '',
            render: (t) => (
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`برچسب «${t.name}» حذف شود؟`, () => gateway.deleteTag(t.name), 'برچسب حذف شد.')}>
                حذف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={open} title="برچسب جدید" onClose={() => setOpen(false)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.name.trim()) return action.setError('نام برچسب را وارد کنید.')
            void action
              .run(() => gateway.createTag({ name: form.name.trim(), description: form.description.trim() || null, models: form.models, maxBudget: numOrNull(form.budget) }), 'برچسب ساخته شد.')
              .then((r) => r.ok && setOpen(false))
          }}
        >
          <Field label="نام برچسب" dir="ltr" placeholder="project:crm" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextArea label="توضیح" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          <ModelPicker options={modelNames} value={form.models} onChange={(m) => setForm({ ...form, models: m })} />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ساخت برچسب" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

type Tab = 'teams' | 'models' | 'templates' | 'tags'

export default function Budget() {
  const { prefs } = useGateway()
  const [tab, setTab] = useState<Tab>('teams')
  const teams = useGatewayData((g) => g.teams(), [], 60000)
  const models = useGatewayData((g) => g.models())
  const modelNames = [...new Set((models.data ?? []).map((m) => m.name))]

  const list = teams.data ?? []
  const allocated = list.reduce((s, t) => s + (t.maxBudget ?? 0), 0)
  const spent = list.reduce((s, t) => s + t.spend, 0)
  const atRisk = list.filter((t) => (usage(t) ?? 0) >= 80)
  const loading = !teams.data && teams.loading

  return (
    <>
      <PageHeader title="هزینه و بودجه" subtitle="تخصیص بودجه، هزینه و میزان استفاده هر تیم را پایش کنید." />
      {teams.error && <Alert>{teams.error}</Alert>}
      <StatGrid>
        <StatCard label="بودجه تخصیص‌یافته" loading={loading} value={money(allocated, prefs.rate)} hint="مجموع سقف بودجه تیم‌ها" />
        <StatCard label="هزینه‌شده" loading={loading} value={money(spent, prefs.rate)} hint="در دوره جاری بودجه" />
        <StatCard label="مانده بودجه" loading={loading} value={money(Math.max(0, allocated - spent), prefs.rate)} hint="قابل استفاده" />
        <StatCard label="در معرض ریسک" loading={loading} value={`${n(atRisk.length)} تیم`} tone={atRisk.length ? 'warn' : 'teal'} hint="مصرف بیش از ۸۰٪ سقف" />
      </StatGrid>
      <Tabs<Tab>
        label="بخش‌های بودجه"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'teams', label: 'بودجه واحدهای سازمانی' },
          { id: 'models', label: 'مصرف به تفکیک مدل' },
          { id: 'templates', label: 'قالب‌های بودجه' },
          { id: 'tags', label: 'برچسب‌های هزینه' },
        ]}
      />
      {tab === 'teams' && <TeamBudgets />}
      {tab === 'models' && <ModelUsage />}
      {tab === 'templates' && <Templates />}
      {tab === 'tags' && <Tags modelNames={modelNames} />}
    </>
  )
}
