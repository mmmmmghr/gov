import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, Field, FormActions, Grid2, Notices, PageHeader, Select, StatCard, StatGrid, Tabs, TextArea, Toolbar } from '@/components/ui'
import { SeverityBadge } from '@/components/gov'
import { n, relativeTime } from '@/lib/format'
import { useAction, useGateway, useGovData, useWritable } from '@/lib/gateway'
import type { Policy, Project, Sensitivity } from '@/lib/gov-types'
import { gatewayRoles, hasAnyRole } from '@/lib/roles'
import Guardrails from './policies/Guardrails'
import { PolicyEditor, SimulationPanel, VersionHistory, actionLabel, conditionText, emptyDraft, scopeText, statusLabel, statusTone, useScopeOptions } from './policies/PolicyParts'

type Tab = 'policies' | 'projects' | 'guardrails'

function PolicyList() {
  const { governance, me } = useGateway()
  const policies = useGovData((g) => g.policies.list())
  const opts = useScopeOptions()
  const action = useAction()
  const writable = useWritable()
  const [editing, setEditing] = useState<Policy | 'new' | null>(null)
  const [simulating, setSimulating] = useState<Policy | null>(null)
  const [history, setHistory] = useState<Policy | null>(null)
  const [status, setStatus] = useState<'' | Policy['status']>('')

  const rows = (policies.data ?? []).filter((p) => !status || p.status === status)
  const count = (s: Policy['status']) => (policies.data ?? []).filter((p) => p.status === s).length

  function publish(p: Policy) {
    const second = p.status === 'pending_review'
    const msg = second
      ? `نسخه ${p.version} سیاست «${p.name}» به‌عنوان تأیید دوم منتشر شود؟ از این لحظه روی همه درخواست‌های دامنه اجرا می‌شود.`
      : `سیاست «${p.name}» برای انتشار ارسال شود؟ انتشار نهایی به تأیید یک مدیر دیگر نیاز دارد.`
    action.confirmRun(msg, () => governance.publishPolicy(p.id), second ? 'سیاست منتشر شد.' : 'برای تأیید نفر دوم ارسال شد.')
  }

  return (
    <>
      <StatGrid>
        <StatCard label="سیاست‌های منتشرشده" loading={policies.loading && !policies.data} value={n(count('published'))} hint="در حال اجرا روی درخواست‌ها" />
        <StatCard label="در انتظار تأیید دوم" loading={policies.loading && !policies.data} value={n(count('pending_review'))} tone={count('pending_review') ? 'warn' : 'teal'} hint="قاعده تأیید دونفره" />
        <StatCard label="پیش‌نویس‌ها" loading={policies.loading && !policies.data} value={n(count('draft'))} hint="شبیه‌سازی پیش از انتشار" />
        <StatCard label="بحرانی" loading={policies.loading && !policies.data} value={n((policies.data ?? []).filter((p) => p.severity === 'critical').length)} tone="danger" hint="سیاست با شدت بحرانی" />
      </StatGrid>
      <Toolbar>
        <select className="h-10 rounded-[10px] border border-line bg-white px-3 text-[13px]" aria-label="وضعیت" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {writable && <Button onClick={() => { action.setError(null); setEditing('new') }}>سیاست جدید</Button>}
      </Toolbar>
      {policies.error && <Alert>{policies.error}</Alert>}
      {!editing && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Policy>
        loading={policies.loading}
        rows={rows}
        rowKey={(p) => p.id}
        empty="سیاستی تعریف نشده است."
        columns={[
          { key: 'n', header: 'سیاست', className: 'max-w-[260px]', render: (p) => <div className="flex flex-col gap-0.5 py-2"><span className="font-fa-bold font-bold">{p.name}</span><span className="text-[12px] text-muted">{scopeText(p.scope, opts)}</span></div> },
          { key: 'c', header: 'شرط', className: 'max-w-[220px]', render: (p) => <span className="text-[12px]">{conditionText(p.condition, opts)}</span> },
          { key: 'a', header: 'اقدام', render: (p) => actionLabel[p.action] },
          { key: 's', header: 'شدت', render: (p) => <SeverityBadge s={p.severity} /> },
          { key: 'st', header: 'وضعیت', render: (p) => <div className="flex flex-col gap-1"><Badge tone={statusTone[p.status]}>{statusLabel[p.status]}</Badge>{p.reviewRequestedBy && <span className="text-[11px] text-muted">درخواست: {p.reviewRequestedBy}</span>}</div> },
          { key: 'v', header: 'نسخه', render: (p) => <button type="button" className="text-teal hover:underline" onClick={() => setHistory(p)}>{n(p.version)}</button> },
          { key: 'u', header: 'به‌روزرسانی', render: (p) => relativeTime(p.updatedAt) },
          {
            key: 'x',
            header: '',
            render: (p) => (
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="ghost" onClick={() => setSimulating(p)}>شبیه‌سازی</Button>
                {writable && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setEditing(p) }}>ویرایش</Button>
                    {p.status !== 'published' && p.status !== 'archived' && (
                      <Button size="sm" variant="secondary" disabled={action.busy || (p.status === 'pending_review' && p.reviewRequestedBy === me?.name)} title={p.status === 'pending_review' && p.reviewRequestedBy === me?.name ? 'تأیید دوم باید توسط مدیر دیگری انجام شود.' : undefined} onClick={() => publish(p)}>
                        {p.status === 'pending_review' ? 'تأیید و انتشار' : 'درخواست انتشار'}
                      </Button>
                    )}
                    <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`سیاست «${p.name}» حذف شود؟ تاریخچه نسخه‌ها در ردپای حسابرسی باقی می‌ماند.`, () => governance.policies.remove(p.id), 'سیاست حذف شد.')}>حذف</Button>
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
      <p className="text-[12px] text-muted">هر تغییر، نسخه تازه‌ای می‌سازد. انتشار به دو مدیر نیاز دارد: یکی درخواست می‌دهد و دیگری تأیید می‌کند. پیش از انتشار، سیاست را روی لاگ‌های گذشته شبیه‌سازی کنید.</p>

      <Dialog open={!!editing} title={editing === 'new' ? 'سیاست جدید' : `ویرایش «${(editing as Policy | null)?.name ?? ''}»`} onClose={() => setEditing(null)}>
        {editing && <PolicyEditor key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? emptyDraft : editing} onSaved={(p) => { setEditing(null); setSimulating(p) }} onCancel={() => setEditing(null)} />}
      </Dialog>
      <Dialog open={!!simulating} title={`شبیه‌سازی «${simulating?.name ?? ''}»`} onClose={() => setSimulating(null)}>
        {simulating && <SimulationPanel key={simulating.id} policyId={simulating.id} />}
      </Dialog>
      <Dialog open={!!history} title={`تاریخچه نسخه‌های «${history?.name ?? ''}»`} onClose={() => setHistory(null)}>
        {history && <VersionHistory policy={history} />}
      </Dialog>
    </>
  )
}

const sensitivityLabel: Record<Sensitivity, string> = { internal: 'داخلی', confidential: 'محرمانه', secret: 'سری', top_secret: 'به‌کلی سری' }
const sensitivityTone: Record<Sensitivity, 'neutral' | 'warn' | 'danger'> = { internal: 'neutral', confidential: 'warn', secret: 'danger', top_secret: 'danger' }
const emptyProject: Project = { id: '', kind: 'project', name: '', aliases: [], sensitivity: 'confidential', members: [], description: '' }

function ProjectForm({ initial, onClose }: { initial: Project; onClose: () => void }) {
  const { governance } = useGateway()
  const action = useAction()
  const [f, setF] = useState(initial)
  const [aliases, setAliases] = useState(initial.aliases.join('، '))
  const [members, setMembers] = useState(initial.members.join('\n'))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return action.setError('نام را وارد کنید.')
    const split = (s: string) => s.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean)
    const r = await action.run(() => governance.projects.save({ ...f, name: f.name.trim(), aliases: split(aliases), members: split(members) }), 'فهرست محرمانه به‌روز شد.')
    if (r.ok) onClose()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <Grid2>
        <Select label="نوع" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Project['kind'] })}>
          <option value="project">پروژه</option>
          <option value="topic">موضوع ممنوع</option>
        </Select>
        <Select label="سطح حساسیت" value={f.sensitivity} onChange={(e) => setF({ ...f, sensitivity: e.target.value as Sensitivity })}>
          {Object.entries(sensitivityLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Grid2>
      <Field label="نام" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Field label="نام‌های مستعار و کدواژه‌ها" value={aliases} onChange={(e) => setAliases(e.target.value)} hint="با ویرگول جدا کنید. دروازه‌بان همه این نام‌ها را در پرامپت‌ها تشخیص می‌دهد." />
      <TextArea label="اعضای مجاز (هر خط یک ایمیل)" dir="ltr" value={members} onChange={(e) => setMembers(e.target.value)} rows={3} hint="فقط این افراد می‌توانند درباره این مورد پرسش کنند؛ برای بقیه، سیاست‌های مرتبط اعمال می‌شود." />
      <TextArea label="شرح داخلی" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} />
      {action.error && <Alert>{action.error}</Alert>}
      <FormActions busy={action.busy} submitLabel="ذخیره" onCancel={onClose} />
    </form>
  )
}

function Projects() {
  const { governance } = useGateway()
  const projects = useGovData((g) => g.projects.list())
  const action = useAction()
  const writable = useWritable()
  const [editing, setEditing] = useState<Project | null>(null)
  return (
    <>
      <Toolbar>
        <p className="max-w-2xl text-[13px] text-muted">پروژه‌ها و موضوعاتی که نباید بیرون از اعضای مجاز درباره‌شان پرسش شود. دروازه‌بان نام اصلی و نام‌های مستعار را تشخیص می‌دهد و سیاست‌های نوع «پروژه یا موضوع محرمانه» روی آن‌ها اجرا می‌شوند.</p>
        {writable && <Button onClick={() => { action.setError(null); setEditing(emptyProject) }}>افزودن مورد</Button>}
      </Toolbar>
      {projects.error && <Alert>{projects.error}</Alert>}
      {!editing && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Project>
        loading={projects.loading}
        rows={projects.data}
        rowKey={(p) => p.id}
        empty="موردی ثبت نشده است."
        columns={[
          { key: 'n', header: 'نام', render: (p) => <div className="flex flex-col gap-0.5 py-2"><span className="font-fa-bold font-bold">{p.name}</span><span className="text-[12px] text-muted">{p.kind === 'project' ? 'پروژه' : 'موضوع ممنوع'}</span></div> },
          { key: 'a', header: 'نام‌های مستعار', render: (p) => <div className="flex flex-wrap gap-1">{p.aliases.map((a) => <Badge key={a} tone="neutral">{a}</Badge>)}</div> },
          { key: 's', header: 'حساسیت', render: (p) => <Badge tone={sensitivityTone[p.sensitivity]}>{sensitivityLabel[p.sensitivity]}</Badge> },
          { key: 'm', header: 'اعضای مجاز', render: (p) => <span title={p.members.join('\n')}>{n(p.members.length)} نفر</span> },
          {
            key: 'x',
            header: '',
            render: (p) =>
              writable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setEditing(p) }}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`«${p.name}» از فهرست محرمانه حذف شود؟`, () => governance.projects.remove(p.id), 'حذف شد.')}>حذف</Button>
                </div>
              ),
          },
        ]}
      />
      <Dialog open={!!editing} title={editing?.id ? `ویرایش «${editing.name}»` : 'مورد محرمانه جدید'} onClose={() => setEditing(null)}>
        {editing && <ProjectForm key={editing.id || 'new'} initial={editing} onClose={() => setEditing(null)} />}
      </Dialog>
    </>
  )
}

export default function Policies() {
  const { roles } = useGateway()
  const [tab, setTab] = useState<Tab>('policies')
  const tabs: { id: Tab; label: string }[] = [
    { id: 'policies', label: 'سیاست‌ها' },
    { id: 'projects', label: 'پروژه‌ها و موضوعات محرمانه' },
    ...(hasAnyRole(roles, gatewayRoles) ? [{ id: 'guardrails' as Tab, label: 'گاردریل‌های فنی' }] : []),
  ]
  return (
    <>
      <PageHeader title="سیاست‌ها و پروژه‌ها" subtitle="سیاست‌ها را با دامنه، شرط، اقدام و شدت تعریف کنید؛ پیش از انتشار شبیه‌سازی و با تأیید دونفره منتشر کنید." />
      <Tabs<Tab> label="بخش" value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'policies' && <PolicyList />}
      {tab === 'projects' && <Projects />}
      {tab === 'guardrails' && <Guardrails />}
    </>
  )
}
