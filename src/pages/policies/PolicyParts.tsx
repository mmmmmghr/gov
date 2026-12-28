import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Field, FormActions, Grid2, Select, TextArea } from '@/components/ui'
import { DecisionBadge, decisionLabel } from '@/components/gov'
import { dateTime, n, pct } from '@/lib/format'
import { useAction, useGateway, useGovData } from '@/lib/gateway'
import type { Decision, Policy, PolicyAction, PolicyCondition, PolicyDraft, PolicyScope, PolicyStatus, Severity, Simulation } from '@/lib/gov-types'

export const actionLabel: Record<PolicyAction, string> = {
  block: 'مسدودسازی',
  mask: 'ماسک داده حساس',
  approval: 'نیاز به تأیید مدیر',
  attest: 'نیاز به پذیرش مسئولیت',
  route_local: 'هدایت به مدل داخلی',
  log: 'فقط ثبت',
}
export const conditionLabel: Record<PolicyCondition['kind'], string> = {
  keyword: 'کلیدواژه',
  regex: 'عبارت منظم',
  pii: 'اطلاعات شخصی',
  project: 'پروژه یا موضوع محرمانه',
  classifier: 'طبقه‌بند معنایی دروازه‌بان',
  score: 'امتیاز ریسک بیشتر از',
}
export const scopeLabel: Record<PolicyScope['type'], string> = { org: 'کل سازمان', team: 'تیم‌ها', level: 'سطوح سازمانی', project: 'اعضای پروژه' }
export const statusLabel: Record<PolicyStatus, string> = { draft: 'پیش‌نویس', pending_review: 'در انتظار تأیید دوم', published: 'منتشرشده', archived: 'بایگانی' }
export const statusTone: Record<PolicyStatus, 'ok' | 'warn' | 'neutral' | 'danger'> = { draft: 'neutral', pending_review: 'warn', published: 'ok', archived: 'neutral' }
const severities: Record<Severity, string> = { low: 'کم', medium: 'متوسط', high: 'زیاد', critical: 'بحرانی' }
const classifiers: Record<string, string> = { prompt_injection: 'تزریق دستور', data_exfiltration: 'استخراج داده', confidential_strategy: 'راهبرد محرمانه', hr_sensitive: 'منابع انسانی حساس', legal_privileged: 'مکاتبات حقوقی' }

export const emptyDraft: PolicyDraft = { name: '', description: '', scope: { type: 'org', ids: [] }, condition: { kind: 'keyword', value: '' }, action: 'block', severity: 'high' }

export function useScopeOptions() {
  const teams = useGovData((g) => g.teams())
  const levels = useGovData((g) => g.levels.list())
  const projects = useGovData((g) => g.projects.list())
  return {
    team: (teams.data ?? []).map((t) => ({ id: t.id, name: t.name })),
    level: (levels.data ?? []).map((l) => ({ id: l.id, name: l.name })),
    project: (projects.data ?? []).map((p) => ({ id: p.id, name: p.name })),
  }
}

export function scopeText(s: PolicyScope, opts: ReturnType<typeof useScopeOptions>) {
  if (s.type === 'org') return scopeLabel.org
  const list = opts[s.type]
  return `${scopeLabel[s.type]}: ${s.ids.map((id) => list.find((x) => x.id === id)?.name ?? id).join('، ') || '—'}`
}

export function conditionText(c: PolicyCondition, opts: ReturnType<typeof useScopeOptions>) {
  if (c.kind === 'project') return `${conditionLabel.project}: ${opts.project.find((p) => p.id === c.value)?.name ?? c.value}`
  if (c.kind === 'classifier') return `${conditionLabel.classifier}: ${classifiers[c.value] ?? c.value}`
  return `${conditionLabel[c.kind]}: ${c.value}`
}

/** Create/edit form; saving always yields a draft that must be published separately. */
export function PolicyEditor({ initial, onSaved, onCancel }: { initial: Policy | PolicyDraft; onSaved: (p: Policy) => void; onCancel: () => void }) {
  const { governance } = useGateway()
  const action = useAction()
  const opts = useScopeOptions()
  const [f, setF] = useState<PolicyDraft>({ name: initial.name, description: initial.description, scope: initial.scope, condition: initial.condition, action: initial.action, severity: initial.severity })
  const existing = 'id' in initial ? initial : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return action.setError('نام سیاست را وارد کنید.')
    if (!f.condition.value.trim()) return action.setError('شرط سیاست را کامل کنید.')
    if (f.scope.type !== 'org' && !f.scope.ids.length) return action.setError('دست‌کم یک مورد برای دامنه انتخاب کنید.')
    const base: Policy = existing ?? { ...f, id: '', status: 'draft', version: 1, versions: [], reviewRequestedBy: null, updatedAt: new Date().toISOString() }
    const r = await action.run(() => governance.policies.save({ ...base, ...f, name: f.name.trim() }), existing?.status === 'published' ? 'نسخه جدید به‌صورت پیش‌نویس ذخیره شد.' : 'پیش‌نویس ذخیره شد.')
    if (r.ok) onSaved(r.value)
  }

  const scopeList = f.scope.type === 'org' ? [] : opts[f.scope.type]

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      {existing?.status === 'published' && <Alert tone="info">ویرایش سیاست منتشرشده، نسخه {n(existing.version + 1)} را به‌صورت پیش‌نویس می‌سازد؛ نسخه فعلی تا انتشار نسخه جدید اجرا می‌شود.</Alert>}
      <Field label="نام سیاست" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <TextArea label="شرح" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} />
      <Select label="دامنه" value={f.scope.type} onChange={(e) => setF({ ...f, scope: { type: e.target.value as PolicyScope['type'], ids: [] } })}>
        {Object.entries(scopeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
      {f.scope.type !== 'org' && (
        <div className="flex flex-wrap gap-2">
          {scopeList.map((x) => {
            const on = f.scope.ids.includes(x.id)
            return (
              <button key={x.id} type="button" aria-pressed={on} onClick={() => setF({ ...f, scope: { ...f.scope, ids: on ? f.scope.ids.filter((i) => i !== x.id) : [...f.scope.ids, x.id] } })} className={`rounded-full border px-3 py-1.5 text-[12px] ${on ? 'border-teal bg-mint text-teal' : 'border-line bg-white text-muted hover:text-ink'}`}>
                {x.name}
              </button>
            )
          })}
        </div>
      )}
      <Grid2>
        <Select label="نوع شرط" value={f.condition.kind} onChange={(e) => setF({ ...f, condition: { kind: e.target.value as PolicyCondition['kind'], value: '' } })}>
          {Object.entries(conditionLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        {f.condition.kind === 'project' ? (
          <Select label="پروژه یا موضوع" value={f.condition.value} onChange={(e) => setF({ ...f, condition: { ...f.condition, value: e.target.value } })}>
            <option value="">انتخاب کنید</option>
            {opts.project.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        ) : f.condition.kind === 'classifier' ? (
          <Select label="دسته معنایی" value={f.condition.value} onChange={(e) => setF({ ...f, condition: { ...f.condition, value: e.target.value } })}>
            <option value="">انتخاب کنید</option>
            {Object.entries(classifiers).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        ) : (
          <Field
            label={f.condition.kind === 'score' ? 'آستانه امتیاز' : f.condition.kind === 'pii' ? 'انواع داده' : 'مقدار'}
            dir={f.condition.kind === 'regex' || f.condition.kind === 'score' ? 'ltr' : 'auto'}
            type={f.condition.kind === 'score' ? 'number' : 'text'}
            placeholder={{ keyword: 'بودجه محرمانه, طرح توسعه', regex: '\\bIR\\d{24}\\b', pii: 'national_id,card,phone,email', score: '60' }[f.condition.kind as string]}
            value={f.condition.value}
            onChange={(e) => setF({ ...f, condition: { ...f.condition, value: e.target.value } })}
          />
        )}
      </Grid2>
      <Grid2>
        <Select label="اقدام" value={f.action} onChange={(e) => setF({ ...f, action: e.target.value as PolicyAction })}>
          {Object.entries(actionLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="شدت" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as Severity })}>
          {Object.entries(severities).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Grid2>
      {action.error && <Alert>{action.error}</Alert>}
      <FormActions busy={action.busy} submitLabel="ذخیره پیش‌نویس" onCancel={onCancel} />
    </form>
  )
}

export function SimulationPanel({ policyId }: { policyId: string }) {
  const { governance } = useGateway()
  const [days, setDays] = useState(30)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [res, setRes] = useState<Simulation | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setRes(await governance.simulatePolicy(policyId, days))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-muted">سیاست روی پرامپت‌های ثبت‌شده گذشته اجرا می‌شود تا پیش از انتشار ببینید چه تعداد درخواست و کدام تیم‌ها تحت تأثیر قرار می‌گیرند. هیچ تصمیم واقعی تغییر نمی‌کند.</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Select label="بازه" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>۷ روز اخیر</option>
            <option value={30}>۳۰ روز اخیر</option>
            <option value={90}>۹۰ روز اخیر</option>
          </Select>
        </div>
        <Button onClick={run} disabled={busy}>{busy ? 'در حال شبیه‌سازی…' : 'اجرای شبیه‌سازی'}</Button>
      </div>
      {error && <Alert>{error}</Alert>}
      {res && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-[10px] bg-canvas p-3"><p className="text-[12px] text-muted">رویدادهای بررسی‌شده</p><p className="font-fa-bold text-[20px] font-bold">{n(res.scanned)}</p></div>
            <div className="rounded-[10px] bg-canvas p-3"><p className="text-[12px] text-muted">منطبق با سیاست</p><p className="font-fa-bold text-[20px] font-bold text-warn">{n(res.matched)}</p></div>
            <div className="rounded-[10px] bg-canvas p-3"><p className="text-[12px] text-muted">سهم از کل</p><p className="font-fa-bold text-[20px] font-bold">{pct(res.scanned ? (res.matched / res.scanned) * 100 : 0)}</p></div>
          </div>
          <div className="flex flex-wrap gap-2 text-[12px]">
            {(Object.keys(res.byDecision) as Decision[]).filter((d) => res.byDecision[d]).map((d) => <span key={d} className="rounded-full bg-canvas px-3 py-1">{decisionLabel[d]}: {n(res.byDecision[d])}</span>)}
            {res.byTeam.map((t) => <span key={t.team} className="rounded-full bg-mint px-3 py-1 text-teal">{t.team}: {n(t.matched)}</span>)}
          </div>
          <DataTable
            rows={res.samples}
            rowKey={(s) => s.eventId}
            empty="موردی منطبق نشد."
            columns={[
              { key: 'a', header: 'زمان', render: (s) => dateTime(s.at) },
              { key: 't', header: 'تیم', render: (s) => s.team },
              { key: 'e', header: 'خلاصه ماسک‌شده', render: (s) => <span className="text-muted">{s.excerpt}</span> },
              { key: 'b', header: 'تصمیم قبلی', render: (s) => <DecisionBadge d={s.before} /> },
              { key: 'f', header: 'با این سیاست', render: (s) => <DecisionBadge d={s.after} /> },
            ]}
          />
        </div>
      )}
    </div>
  )
}

export function VersionHistory({ policy }: { policy: Policy }) {
  return (
    <ol className="flex flex-col gap-3">
      {[...policy.versions].reverse().map((v) => (
        <li key={v.version + v.at} className="flex items-start justify-between gap-3 border-b border-canvas pb-3 text-[13px]">
          <div className="flex flex-col gap-1">
            <span className="font-fa-bold font-bold">نسخه {n(v.version)}{v.version === policy.version && <Badge tone={statusTone[policy.status]}>{statusLabel[policy.status]}</Badge>}</span>
            <span className="text-muted">{v.note}</span>
          </div>
          <span className="shrink-0 text-[12px] text-muted">{v.by} · {dateTime(v.at)}</span>
        </li>
      ))}
    </ol>
  )
}
