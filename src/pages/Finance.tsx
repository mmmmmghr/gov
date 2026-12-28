import { useEffect, useState } from 'react'
import { Alert, Badge, Bar, Button, Card, DataTable, Dialog, Field, FormActions, Grid2, Notices, PageHeader, Select, StatCard, StatGrid, Tabs, Toolbar } from '@/components/ui'
import { ExportButtons, Sparkline, compactToman, toman } from '@/components/gov'
import { dateTime, n, pct } from '@/lib/format'
import { exportCsv, exportXlsx, type Sheet } from '@/lib/export'
import { useAction, useGateway, useGovData, useWritable } from '@/lib/gateway'
import type { ChargebackRow, CostCenter, FinBudget, Invoice, LocalPrice, Rates } from '@/lib/gov-types'

type Tab = 'summary' | 'centers' | 'budgets' | 'rates' | 'chargeback' | 'invoices'

/** Last N Jalali month keys (e.g. 1404-07), newest first. */
function jalaliPeriods(count: number) {
  const fmt = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit' })
  const out: string[] = []
  const d = new Date()
  for (let i = 0; out.length < count && i < 400; i += 10) {
    const parts = fmt.formatToParts(new Date(d.getTime() - i * 86400000))
    const key = `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}`
    if (!out.includes(key)) out.push(key)
  }
  return out
}
const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const periodLabel = (p: string) => {
  const [y, m] = p.split('-').map(Number)
  return `${months[m - 1] ?? m} ${new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(y)}`
}
const stamp = () => new Date().toISOString().slice(0, 10)

function Summary() {
  const s = useGovData((g) => g.financeSummary())
  const d = s.data
  const max = Math.max(...(d?.daily ?? []).map((x) => x.spend), 1)
  const used = d && d.budgetToman ? (d.spendToman / d.budgetToman) * 100 : 0
  const sheet = (): Sheet => ({
    name: 'خلاصه مالی',
    header: ['مرکز هزینه', 'هزینه (تومان)', 'بودجه (تومان)', 'درصد مصرف'],
    rows: (d?.byCostCenter ?? []).map((c) => [c.name, c.spend, c.budget, c.budget ? Math.round((c.spend / c.budget) * 1000) / 10 : null]),
  })
  return (
    <>
      {s.error && <Alert>{s.error}</Alert>}
      <StatGrid>
        <StatCard label={`هزینه ${d ? periodLabel(d.period) : 'دوره جاری'}`} loading={!d && s.loading} value={d ? compactToman(d.spendToman) : '—'} hint={d ? `معادل $${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(d.spendUsd)}` : undefined} />
        <StatCard label="بودجه دوره" loading={!d && s.loading} value={d ? compactToman(d.budgetToman) : '—'} tone={used >= 90 ? 'danger' : used >= 70 ? 'warn' : 'teal'} hint={`${pct(used)} مصرف‌شده`} />
        <StatCard label="پیش‌بینی پایان دوره" loading={!d && s.loading} value={d ? compactToman(d.forecastToman) : '—'} tone={d && d.forecastToman > d.budgetToman ? 'danger' : 'teal'} hint={d && d.forecastToman > d.budgetToman ? 'بیش از بودجه' : 'در محدوده بودجه'} />
        <StatCard label="سهم مدل‌های داخلی" loading={!d && s.loading} value={d ? pct(d.localShare * 100) : '—'} hint="از کل درخواست‌ها، با قیمت داخلی" />
      </StatGrid>
      <div className="grid grid-cols-1 gap-[14px] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="هزینه روزانه" subtitle="به تومان، با نرخ روز">
          <div className="flex h-[200px] items-end gap-2 p-2" role="img" aria-label="نمودار هزینه روزانه">
            {(d?.daily ?? []).map((x) => (
              <div key={x.date} className="group relative flex h-full flex-1 items-end justify-center">
                <div className="w-full max-w-[22px] rounded-[3px] bg-teal" style={{ height: `${Math.max(2, (x.spend / max) * 100)}%` }} />
                <span className="pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-md bg-nav px-2 py-1 text-[11px] text-white group-hover:block">{compactToman(x.spend)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="مراکز هزینه" actions={<ExportButtons disabled={!d} onCsv={() => exportCsv(sheet(), `finance-summary-${stamp()}`)} onXlsx={() => exportXlsx([sheet()], `finance-summary-${stamp()}`)} />}>
          <ul className="flex flex-col gap-4">
            {(d?.byCostCenter ?? []).map((c) => {
              const p = c.budget ? (c.spend / c.budget) * 100 : 0
              return (
                <li key={c.name} className="flex flex-col gap-1.5">
                  <p className="flex justify-between gap-3 text-[13px]"><span>{c.name}</span><span className="text-muted">{compactToman(c.spend)} / {compactToman(c.budget)}</span></p>
                  <Bar value={p} tone={p >= 90 ? 'danger' : p >= 70 ? 'warn' : 'teal'} />
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
    </>
  )
}

function CostCenters() {
  const { governance } = useGateway()
  const centers = useGovData((g) => g.costCenters.list())
  const teams = useGovData((g) => g.teams())
  const action = useAction()
  const writable = useWritable()
  const [f, setF] = useState<CostCenter | null>(null)
  const list = centers.data ?? []
  const ordered = list.filter((c) => !c.parentId).flatMap((p) => [p, ...list.filter((c) => c.parentId === p.id)])
  const orphans = list.filter((c) => c.parentId && !list.some((p) => p.id === c.parentId))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f || !f.code.trim() || !f.name.trim()) return action.setError('کد و نام الزامی است.')
    const r = await action.run(() => governance.costCenters.save(f), 'مرکز هزینه ذخیره شد.')
    if (r.ok) setF(null)
  }

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">هزینه هر تیم به مرکز هزینه مربوط تخصیص می‌یابد و در شارژبک و صورت‌حساب استفاده می‌شود.</p>
        {writable && <Button onClick={() => { action.setError(null); setF({ id: '', code: '', name: '', owner: '', parentId: null, teamIds: [] }) }}>مرکز هزینه جدید</Button>}
      </Toolbar>
      {centers.error && <Alert>{centers.error}</Alert>}
      {!f && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<CostCenter>
        loading={centers.loading}
        rows={[...ordered, ...orphans]}
        rowKey={(c) => c.id}
        empty="مرکز هزینه‌ای تعریف نشده است."
        columns={[
          { key: 'c', header: 'کد', render: (c) => <span dir="ltr" className="font-mono">{c.code}</span> },
          { key: 'n', header: 'نام', render: (c) => <span className={c.parentId ? 'pr-5 text-muted before:me-1 before:content-["└"]' : 'font-fa-bold font-bold'}>{c.name}</span> },
          { key: 'o', header: 'مسئول', render: (c) => c.owner || '—' },
          { key: 't', header: 'تیم‌ها', render: (c) => <div className="flex flex-wrap gap-1">{c.teamIds.map((t) => <Badge key={t} tone="neutral">{teams.data?.find((x) => x.id === t)?.name ?? t}</Badge>)}</div> },
          {
            key: 'x',
            header: '',
            render: (c) =>
              writable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setF(c) }}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`مرکز هزینه «${c.name}» حذف شود؟`, () => governance.costCenters.remove(c.id), 'حذف شد.')}>حذف</Button>
                </div>
              ),
          },
        ]}
      />
      <Dialog open={!!f} title={f?.id ? 'ویرایش مرکز هزینه' : 'مرکز هزینه جدید'} onClose={() => setF(null)}>
        {f && (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Grid2>
              <Field label="کد" dir="ltr" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
              <Field label="نام" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Grid2>
            <Grid2>
              <Field label="مسئول" value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} />
              <Select label="مرکز بالادستی" value={f.parentId ?? ''} onChange={(e) => setF({ ...f, parentId: e.target.value || null })}>
                <option value="">ندارد</option>
                {list.filter((c) => c.id !== f.id && !c.parentId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Grid2>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 font-fa-bold text-[12px] font-bold text-muted">تیم‌ها</legend>
              <div className="flex flex-wrap gap-2">
                {(teams.data ?? []).map((t) => {
                  const on = f.teamIds.includes(t.id)
                  return <button key={t.id} type="button" aria-pressed={on} onClick={() => setF({ ...f, teamIds: on ? f.teamIds.filter((x) => x !== t.id) : [...f.teamIds, t.id] })} className={`rounded-full border px-3 py-1.5 text-[12px] ${on ? 'border-teal bg-mint text-teal' : 'border-line text-muted'}`}>{t.name}</button>
                })}
              </div>
            </fieldset>
            {action.error && <Alert>{action.error}</Alert>}
            <FormActions busy={action.busy} submitLabel="ذخیره" onCancel={() => setF(null)} />
          </form>
        )}
      </Dialog>
    </>
  )
}

const periodName: Record<FinBudget['period'], string> = { monthly: 'ماهانه', quarterly: 'فصلی', yearly: 'سالانه' }
const scopeName: Record<FinBudget['scope'], string> = { org: 'سازمان', cost_center: 'مرکز هزینه', team: 'تیم' }

function Budgets() {
  const { governance } = useGateway()
  const budgets = useGovData((g) => g.finBudgets.list())
  const centers = useGovData((g) => g.costCenters.list())
  const teams = useGovData((g) => g.teams())
  const action = useAction()
  const writable = useWritable()
  const [f, setF] = useState<FinBudget | null>(null)
  const [alerts, setAlerts] = useState('')
  const list = budgets.data ?? []

  const depth = (b: FinBudget): number => (b.parentId ? 1 + depth(list.find((x) => x.id === b.parentId) ?? { ...b, parentId: null }) : 0)
  const tree: FinBudget[] = []
  const walk = (parent: string | null) => list.filter((b) => b.parentId === parent).forEach((b) => { tree.push(b); walk(b.id) })
  walk(null)
  list.forEach((b) => !tree.includes(b) && tree.push(b))

  const childSum = (id: string) => list.filter((b) => b.parentId === id).reduce((s, b) => s + b.amount, 0)
  const scopeTarget = (b: FinBudget) => (b.scope === 'org' ? 'کل سازمان' : b.scope === 'cost_center' ? centers.data?.find((c) => c.id === b.scopeId)?.name : teams.data?.find((t) => t.id === b.scopeId)?.name) ?? '—'

  function edit(b: FinBudget) {
    action.setError(null)
    setF(b)
    setAlerts(b.alerts.join(', '))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f || !f.name.trim() || f.amount <= 0) return action.setError('نام و مبلغ معتبر الزامی است.')
    const parsed = alerts.split(/[,،\s]+/).map(Number).filter((x) => x > 0 && x <= 200).sort((a, b) => a - b)
    const parent = list.find((b) => b.id === f.parentId)
    if (parent && childSum(parent.id) - (list.find((b) => b.id === f.id)?.amount ?? 0) + f.amount > parent.amount && !window.confirm('جمع بودجه زیرمجموعه‌ها از بودجه بالادستی بیشتر می‌شود. ادامه می‌دهید؟')) return
    const r = await action.run(() => governance.finBudgets.save({ ...f, alerts: parsed }), 'بودجه ذخیره شد.')
    if (r.ok) setF(null)
  }

  return (
    <>
      <Toolbar>
        <p className="max-w-2xl text-[13px] text-muted">بودجه‌ها سلسله‌مراتبی‌اند: سازمان ← مرکز هزینه ← تیم. در هر آستانه هشدار، به مسئول مرکز هزینه و مدیر مالی اعلان ارسال می‌شود و در ۱۰۰٪، مسیریابی به مدل‌های ارزان‌تر یا توقف طبق قواعد مسیریابی اعمال می‌شود.</p>
        {writable && <Button onClick={() => edit({ id: '', name: '', scope: 'team', scopeId: null, parentId: list.find((b) => b.scope === 'org')?.id ?? null, amount: 0, period: 'monthly', alerts: [80, 100], spent: 0 })}>بودجه جدید</Button>}
      </Toolbar>
      {budgets.error && <Alert>{budgets.error}</Alert>}
      {!f && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<FinBudget>
        loading={budgets.loading}
        rows={tree}
        rowKey={(b) => b.id}
        empty="بودجه‌ای تعریف نشده است."
        columns={[
          { key: 'n', header: 'بودجه', render: (b) => <div className="flex flex-col py-2" style={{ paddingRight: depth(b) * 18 }}><span className={depth(b) ? '' : 'font-fa-bold font-bold'}>{b.name}</span><span className="text-[12px] text-muted">{scopeName[b.scope]}: {scopeTarget(b)} · {periodName[b.period]}</span></div> },
          {
            key: 'u',
            header: 'مصرف',
            className: 'w-[30%]',
            render: (b) => {
              const p = b.amount ? (b.spent / b.amount) * 100 : 0
              return (
                <div className="flex flex-col gap-1.5">
                  <span className="text-[12px]">{compactToman(b.spent)} از {compactToman(b.amount)} · {pct(p)}</span>
                  <div className="relative">
                    <Bar value={p} tone={p >= 100 ? 'danger' : p >= (b.alerts[0] ?? 80) ? 'warn' : 'teal'} />
                    {b.alerts.filter((a) => a < 100).map((a) => <span key={a} className="absolute -top-0.5 h-2.5 w-0.5 bg-ink/40" style={{ right: `${a}%` }} title={`هشدار ${a}٪`} />)}
                  </div>
                </div>
              )
            },
          },
          { key: 'a', header: 'هشدارها', render: (b) => <span className="text-[12px]">{b.alerts.map((a) => `${n(a)}٪`).join('، ')}</span> },
          { key: 'c', header: 'تخصیص به زیرمجموعه', render: (b) => { const c = childSum(b.id); return c ? <span className={c > b.amount ? 'text-danger' : 'text-muted'}>{compactToman(c)}</span> : '—' } },
          {
            key: 'x',
            header: '',
            render: (b) =>
              writable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => edit(b)}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`بودجه «${b.name}» حذف شود؟`, () => governance.finBudgets.remove(b.id), 'حذف شد.')}>حذف</Button>
                </div>
              ),
          },
        ]}
      />
      <Dialog open={!!f} title={f?.id ? 'ویرایش بودجه' : 'بودجه جدید'} onClose={() => setF(null)}>
        {f && (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Field label="نام" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <Grid2>
              <Select label="دامنه" value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value as FinBudget['scope'], scopeId: null })}>
                {Object.entries(scopeName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              {f.scope !== 'org' && (
                <Select label={f.scope === 'team' ? 'تیم' : 'مرکز هزینه'} value={f.scopeId ?? ''} onChange={(e) => setF({ ...f, scopeId: e.target.value || null })}>
                  <option value="">انتخاب کنید</option>
                  {(f.scope === 'team' ? (teams.data ?? []).map((t) => ({ id: t.id, name: t.name })) : (centers.data ?? [])).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </Select>
              )}
            </Grid2>
            <Grid2>
              <Field label="مبلغ (تومان)" type="number" min={0} dir="ltr" value={f.amount || ''} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} hint={f.amount ? toman(f.amount) : undefined} />
              <Select label="دوره" value={f.period} onChange={(e) => setF({ ...f, period: e.target.value as FinBudget['period'] })}>
                {Object.entries(periodName).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Grid2>
            <Grid2>
              <Select label="بودجه بالادستی" value={f.parentId ?? ''} onChange={(e) => setF({ ...f, parentId: e.target.value || null })}>
                <option value="">ندارد</option>
                {list.filter((b) => b.id !== f.id).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              <Field label="آستانه‌های هشدار (٪)" dir="ltr" value={alerts} onChange={(e) => setAlerts(e.target.value)} placeholder="50, 80, 100" />
            </Grid2>
            {action.error && <Alert>{action.error}</Alert>}
            <FormActions busy={action.busy} submitLabel="ذخیره بودجه" onCancel={() => setF(null)} />
          </form>
        )}
      </Dialog>
    </>
  )
}

function RatesTab() {
  const { governance } = useGateway()
  const rates = useGovData((g) => g.rates())
  const action = useAction()
  const writable = useWritable()
  const [f, setF] = useState<Rates | null>(null)
  useEffect(() => {
    if (rates.data) setF(rates.data)
  }, [rates.data])
  if (rates.error && !f) return <Alert>{rates.error}</Alert>
  if (!f) return <p className="rounded-[12px] bg-white p-6 text-center text-[13px] text-muted">در حال بارگذاری…</p>
  const setLocal = (i: number, patch: Partial<LocalPrice>) => setF({ ...f, localModels: f.localModels.map((m, j) => (j === i ? { ...m, ...patch } : m)) })

  return (
    <form
      className="flex flex-col gap-[14px]"
      onSubmit={(e) => {
        e.preventDefault()
        if (f.usdToToman <= 0) return action.setError('نرخ معتبر وارد کنید.')
        void action.run(() => governance.saveRates(f), 'نرخ‌ها ذخیره شد. محاسبات از امروز با نرخ جدید انجام می‌شود.')
      }}
    >
      <div className="grid grid-cols-1 gap-[14px] lg:grid-cols-2">
        <Card title="نرخ روزانه دلار" subtitle={`آخرین به‌روزرسانی: ${dateTime(f.updatedAt)}`}>
          <div className="flex items-end justify-between gap-3">
            <p className="font-fa-bold text-[30px] font-bold">{toman(f.usdToToman)}</p>
            <Sparkline values={f.history.map((h) => h.rate)} />
          </div>
          <Grid2>
            <Field label="نرخ امروز (تومان)" type="number" min={1} dir="ltr" value={f.usdToToman} onChange={(e) => setF({ ...f, usdToToman: Number(e.target.value) })} disabled={!writable} />
            <Select label="منبع نرخ" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as Rates['source'] })} disabled={!writable}>
              <option value="manual">ثبت دستی مدیر مالی</option>
              <option value="auto">دریافت خودکار روزانه</option>
            </Select>
          </Grid2>
          <p className="text-[12px] text-muted">هزینه ارائه‌دهندگان به دلار ثبت و با نرخ همان روز به تومان تبدیل می‌شود؛ تغییر نرخ، ارقام روزهای گذشته را تغییر نمی‌دهد.</p>
        </Card>
        <Card title="قیمت داخلی مدل‌های محلی" subtitle="هزینه سرور، برق و نگهداری مدل‌های داخل سازمان برای شارژبک">
          <div className="flex flex-col gap-3">
            {f.localModels.map((m, i) => (
              <div key={i} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <Field label="مدل" dir="ltr" value={m.model} onChange={(e) => setLocal(i, { model: e.target.value })} disabled={!writable} />
                <Field label="ورودی / میلیون توکن" type="number" min={0} dir="ltr" value={m.inputPerM} onChange={(e) => setLocal(i, { inputPerM: Number(e.target.value) })} disabled={!writable} />
                <Field label="خروجی / میلیون توکن" type="number" min={0} dir="ltr" value={m.outputPerM} onChange={(e) => setLocal(i, { outputPerM: Number(e.target.value) })} disabled={!writable} />
                {writable && <Button size="sm" variant="ghost" className="mb-2" onClick={() => setF({ ...f, localModels: f.localModels.filter((_, j) => j !== i) })}>حذف</Button>}
              </div>
            ))}
            {writable && <div><Button size="sm" variant="secondary" onClick={() => setF({ ...f, localModels: [...f.localModels, { model: '', inputPerM: 0, outputPerM: 0 }] })}>افزودن مدل محلی</Button></div>}
            <p className="text-[12px] text-muted">مبالغ به تومان است.</p>
          </div>
        </Card>
      </div>
      <Card title="تاریخچه نرخ">
        <div className="flex flex-wrap gap-2 text-[12px]">
          {[...f.history].reverse().slice(0, 14).map((h) => <span key={h.date} className="rounded-full bg-canvas px-3 py-1">{new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(new Date(h.date))}: {n(h.rate)}</span>)}
        </div>
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        {writable && <Button type="submit" disabled={action.busy}>{action.busy ? 'در حال ذخیره…' : 'ذخیره نرخ‌ها'}</Button>}
        <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      </div>
    </form>
  )
}

function Chargeback() {
  const periods = jalaliPeriods(6)
  const [period, setPeriod] = useState(periods[0])
  const rows = useGovData((g) => g.chargeback(period), [period])
  const data = rows.data ?? []
  const total = data.reduce((s, r) => s + r.costToman, 0)
  const sheet = (): Sheet => ({
    name: `شارژبک ${period}`,
    header: ['کد مرکز هزینه', 'مرکز هزینه', 'تیم', 'درخواست‌ها', 'توکن', 'هزینه (دلار)', 'هزینه (تومان)', 'سهم (٪)'],
    rows: [...data.map((r) => [r.code, r.costCenter, r.team, r.requests, r.tokens, r.costUsd, r.costToman, Math.round(r.share * 1000) / 10]), ['', 'جمع', '', data.reduce((s, r) => s + r.requests, 0), data.reduce((s, r) => s + r.tokens, 0), data.reduce((s, r) => s + r.costUsd, 0), total, 100]],
  })
  return (
    <>
      <Toolbar>
        <div className="w-56">
          <Select label="دوره" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
          </Select>
        </div>
        <ExportButtons disabled={!data.length} onCsv={() => exportCsv(sheet(), `chargeback-${period}`)} onXlsx={() => exportXlsx([sheet()], `chargeback-${period}`)} />
      </Toolbar>
      {rows.error && <Alert>{rows.error}</Alert>}
      <DataTable<ChargebackRow>
        loading={rows.loading}
        rows={data}
        rowKey={(r) => r.code + r.team}
        empty="برای این دوره هزینه‌ای ثبت نشده است."
        columns={[
          { key: 'c', header: 'مرکز هزینه', render: (r) => <div className="flex flex-col py-2"><span>{r.costCenter}</span><span dir="ltr" className="text-right font-mono text-[11px] text-muted">{r.code}</span></div> },
          { key: 't', header: 'تیم', render: (r) => r.team },
          { key: 'r', header: 'درخواست‌ها', render: (r) => n(r.requests) },
          { key: 'k', header: 'توکن', render: (r) => `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(r.tokens / 1e6)} میلیون` },
          { key: 'u', header: 'دلار', render: (r) => <span dir="ltr">${r.costUsd.toFixed(2)}</span> },
          { key: 'm', header: 'تومان', render: (r) => toman(r.costToman) },
          { key: 's', header: 'سهم', className: 'w-[16%]', render: (r) => <div className="flex flex-col gap-1"><span className="text-[12px]">{pct(r.share * 100)}</span><Bar value={r.share * 100} /></div> },
        ]}
      />
      {data.length > 0 && <p className="text-left font-fa-bold text-[15px] font-bold">جمع دوره: {toman(total)}</p>}
    </>
  )
}

const invStatus: Record<Invoice['status'], [string, 'neutral' | 'warn' | 'ok']> = { draft: ['پیش‌نویس', 'neutral'], issued: ['صادرشده', 'warn'], paid: ['تسویه‌شده', 'ok'] }

function Invoices() {
  const { governance } = useGateway()
  const invoices = useGovData((g) => g.invoices())
  const action = useAction()
  const writable = useWritable()
  const periods = jalaliPeriods(3)
  const [period, setPeriod] = useState(periods[0])
  const data = invoices.data ?? []
  const sheet = (): Sheet => ({ name: 'صورت‌حساب‌ها', header: ['شماره', 'دوره', 'مرکز هزینه', 'مبلغ (تومان)', 'وضعیت', 'تاریخ صدور'], rows: data.map((i) => [i.number, i.period, i.costCenter, i.amount, invStatus[i.status][0], i.issuedAt ? dateTime(i.issuedAt) : '']) })
  return (
    <>
      <Toolbar>
        {writable ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-48">
              <Select label="دوره" value={period} onChange={(e) => setPeriod(e.target.value)}>
                {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
              </Select>
            </div>
            <Button disabled={action.busy} onClick={() => action.confirmRun(`صورت‌حساب داخلی ${periodLabel(period)} برای همه مراکز هزینه صادر شود؟`, () => governance.issueInvoice(period), 'صورت‌حساب‌ها به‌صورت پیش‌نویس صادر شدند.')}>صدور صورت‌حساب دوره</Button>
          </div>
        ) : <span />}
        <ExportButtons disabled={!data.length} onCsv={() => exportCsv(sheet(), `invoices-${stamp()}`)} onXlsx={() => exportXlsx([sheet()], `invoices-${stamp()}`)} />
      </Toolbar>
      {invoices.error && <Alert>{invoices.error}</Alert>}
      <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      <DataTable<Invoice>
        loading={invoices.loading}
        rows={[...data].sort((a, b) => b.period.localeCompare(a.period))}
        rowKey={(i) => i.id}
        empty="صورت‌حسابی صادر نشده است."
        columns={[
          { key: 'n', header: 'شماره', render: (i) => <span dir="ltr" className="font-mono text-[12px]">{i.number}</span> },
          { key: 'p', header: 'دوره', render: (i) => periodLabel(i.period) },
          { key: 'c', header: 'مرکز هزینه', render: (i) => i.costCenter },
          { key: 'a', header: 'مبلغ', render: (i) => toman(i.amount) },
          { key: 's', header: 'وضعیت', render: (i) => <Badge tone={invStatus[i.status][1]}>{invStatus[i.status][0]}</Badge> },
          { key: 'd', header: 'صدور', render: (i) => (i.issuedAt ? dateTime(i.issuedAt) : '—') },
        ]}
      />
    </>
  )
}

export default function Finance() {
  const [tab, setTab] = useState<Tab>('summary')
  return (
    <>
      <PageHeader title="مالی و حسابداری" subtitle="مراکز هزینه، بودجه سلسله‌مراتبی و هشدارها، نرخ روزانه دلار، قیمت داخلی مدل‌های محلی، شارژبک و صورت‌حساب." />
      <Tabs<Tab>
        label="بخش"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'summary', label: 'خلاصه' },
          { id: 'centers', label: 'مراکز هزینه' },
          { id: 'budgets', label: 'بودجه‌ها و هشدارها' },
          { id: 'rates', label: 'نرخ‌ها و قیمت داخلی' },
          { id: 'chargeback', label: 'شارژبک' },
          { id: 'invoices', label: 'صورت‌حساب‌ها' },
        ]}
      />
      {tab === 'summary' && <Summary />}
      {tab === 'centers' && <CostCenters />}
      {tab === 'budgets' && <Budgets />}
      {tab === 'rates' && <RatesTab />}
      {tab === 'chargeback' && <Chargeback />}
      {tab === 'invoices' && <Invoices />}
    </>
  )
}
