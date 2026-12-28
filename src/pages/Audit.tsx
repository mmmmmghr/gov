import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, PageHeader, Tabs, TextArea, Toolbar } from '@/components/ui'
import { DecisionBadge, ExportButtons, KeyValue, Score, SeverityBadge, decisionLabel } from '@/components/gov'
import { dateTime, n } from '@/lib/format'
import { exportCsv, exportXlsx, type Sheet } from '@/lib/export'
import { useAction, useGateway, useGovData, useWritable } from '@/lib/gateway'
import type { AdminChange, Decision, GovEvent, Revealed } from '@/lib/gov-types'
import { gatewayRoles, hasAnyRole, roleLabels } from '@/lib/roles'
import TechnicalLog from './audit/Technical'

type Tab = 'events' | 'changes' | 'technical'
const inputCls = 'h-10 rounded-[10px] border border-line bg-white px-3 text-[13px] text-ink focus:border-teal focus:outline-none'

function EventDetail({ ev }: { ev: GovEvent }) {
  const { governance } = useGateway()
  const writable = useWritable()
  const action = useAction()
  const [reason, setReason] = useState('')
  const [revealed, setRevealed] = useState<Revealed | null>(null)
  const [stage, setStage] = useState<'idle' | 'pending_second' | 'second_recorded'>('idle')

  async function reveal(e?: React.FormEvent) {
    e?.preventDefault()
    if (reason.trim().length < 10) return action.setError('دلیل مشاهده را دقیق‌تر بنویسید (دست‌کم ۱۰ نویسه).')
    const r = await action.run(() => governance.reveal(ev.id, reason.trim()))
    if (!r.ok) return
    if (r.value.status === 'revealed') setRevealed({ prompt: r.value.prompt, response: r.value.response })
    else setStage(r.value.status)
  }

  return (
    <div className="flex flex-col gap-5">
      <KeyValue
        rows={[
          ['شناسه', <span dir="ltr" className="font-mono text-[12px]">{ev.id}</span>],
          ['زمان', dateTime(ev.at)],
          ['فرد', <span dir="ltr">{ev.user}</span>],
          ['تیم / سطح', `${ev.team} · ${ev.level}`],
          ['مدل', <span dir="ltr">{ev.model}</span>],
          ['امتیاز ریسک', <Score value={ev.score} />],
          ['تصمیم', <DecisionBadge d={ev.decision} />],
          ['نسخه سیاست', ev.policy ? `${ev.policy.name} · نسخه ${n(ev.policy.version)}` : '—'],
        ]}
      />
      {ev.reasons.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="font-fa-bold text-[14px] font-bold">دلایل دروازه‌بان</h3>
          {ev.reasons.map((r, i) => <div key={i} className="flex items-center justify-between text-[13px]"><span>{r.label}</span><SeverityBadge s={r.severity} /></div>)}
        </div>
      )}
      {ev.attestation && (
        <div className="flex flex-col gap-1">
          <h3 className="font-fa-bold text-[14px] font-bold">اقرار پذیرش مسئولیت</h3>
          <p className="rounded-[10px] bg-canvas p-3 text-[13px]">{ev.attestation}</p>
        </div>
      )}
      <div className="flex flex-col gap-3 border-t border-canvas pt-4">
        <h3 className="font-fa-bold text-[14px] font-bold">محتوای پرامپت</h3>
        {revealed ? (
          <>
            <p className="whitespace-pre-wrap rounded-[10px] bg-canvas p-3 text-[13px] leading-7" dir="auto">{revealed.prompt}</p>
            {revealed.response && <p className="whitespace-pre-wrap rounded-[10px] border border-line p-3 text-[13px] leading-7" dir="auto">{revealed.response}</p>}
            <Alert tone="info">این مشاهده با نام شما و دلیل ذکرشده در «تغییرات مدیران» ثبت شد.</Alert>
          </>
        ) : stage === 'pending_second' ? (
          <div className="flex flex-col gap-3" role="status">
            <Badge tone="warn">مرحلهٔ ۱ از ۲ · در انتظار تأیید نفر دوم</Badge>
            <p className="text-[13px] leading-7 text-muted">
              درخواست مشاهده با دلیل شما ثبت شد. محتوا فقط وقتی نمایش داده می‌شود که فرد مجاز دیگری همین رویداد را باز کند و مشاهده را تأیید کند. پس از تأیید، با «بررسی دوباره» محتوا یک بار برای شما نمایش داده می‌شود.
            </p>
            {action.error && <Alert>{action.error}</Alert>}
            <div><Button variant="secondary" onClick={() => void reveal()} disabled={action.busy}>{action.busy ? 'در حال بررسی…' : 'بررسی دوباره'}</Button></div>
          </div>
        ) : stage === 'second_recorded' ? (
          <div className="flex flex-col gap-3" role="status">
            <Badge tone="ok">مرحلهٔ ۲ از ۲ · تأیید دوم ثبت شد</Badge>
            <p className="text-[13px] leading-7 text-muted">تأیید شما با نام و دلیل ثبت شد. محتوا به شما نمایش داده نمی‌شود؛ فقط درخواست‌کنندهٔ اول آن را یک بار می‌بیند.</p>
          </div>
        ) : writable ? (
          <form onSubmit={reveal} className="flex flex-col gap-3">
            <TextArea label="دلیل مشاهده (الزامی)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="مثلاً: بررسی شکایت شماره ۱۲۴ واحد حقوقی" hint="محتوا به‌صورت پیش‌فرض پنهان است و مشاهده دونفره است: درخواست شما باید توسط فرد مجاز دیگری تأیید شود. نام، زمان و دلیل هر دو نفر ثبت و برای حسابرسان قابل پیگیری است." />
            {action.error && <Alert>{action.error}</Alert>}
            <div><Button type="submit" variant="secondary" disabled={action.busy}>{action.busy ? 'در حال ثبت…' : 'ثبت دلیل و درخواست مشاهده'}</Button></div>
          </form>
        ) : (
          <p className="text-[13px] text-muted">نقش شما اجازه مشاهده محتوای پرامپت را ندارد.</p>
        )}
      </div>
    </div>
  )
}

function Events() {
  const [days, setDays] = useState(7)
  const [user, setUser] = useState('')
  const [teamId, setTeamId] = useState('')
  const [decision, setDecision] = useState<Decision | ''>('')
  const [minScore, setMinScore] = useState(0)
  const [open, setOpen] = useState<GovEvent | null>(null)
  const teams = useGovData((g) => g.teams())
  const events = useGovData((g) => g.events({ days, user: user.trim() || undefined, teamId: teamId || undefined, decision, minScore: minScore || undefined }), [days, user, teamId, decision, minScore], 30000)
  const rows = events.data ?? []
  const sheet = (): Sheet => ({
    name: 'رویدادهای حکمرانی',
    header: ['شناسه', 'زمان', 'فرد', 'تیم', 'سطح', 'مدل', 'امتیاز', 'تصمیم', 'دلایل', 'سیاست', 'نسخه سیاست', 'اقرار'],
    rows: rows.map((e) => [e.id, dateTime(e.at), e.user, e.team, e.level, e.model, e.score, decisionLabel[e.decision], e.reasons.map((r) => r.label).join('؛ '), e.policy?.name, e.policy?.version, e.attestation]),
  })
  const stamp = new Date().toISOString().slice(0, 10)

  return (
    <>
      <Toolbar>
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${inputCls} w-48`} type="search" placeholder="ایمیل فرد" aria-label="فرد" value={user} onChange={(e) => setUser(e.target.value)} dir="ltr" />
          <select className={inputCls} aria-label="تیم" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            <option value="">همه تیم‌ها</option>
            {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <select className={inputCls} aria-label="تصمیم" value={decision} onChange={(e) => setDecision(e.target.value as Decision | '')}>
            <option value="">همه تصمیم‌ها</option>
            {Object.entries(decisionLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className={inputCls} aria-label="حداقل امتیاز" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))}>
            <option value={0}>همه امتیازها</option>
            <option value={40}>امتیاز ۴۰ و بیشتر</option>
            <option value={70}>امتیاز ۷۰ و بیشتر</option>
          </select>
          <select className={inputCls} aria-label="بازه زمانی" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={1}>۲۴ ساعت اخیر</option>
            <option value={7}>۷ روز اخیر</option>
            <option value={30}>۳۰ روز اخیر</option>
          </select>
        </div>
        <ExportButtons disabled={!rows.length} onCsv={() => exportCsv(sheet(), `governance-events-${stamp}`)} onXlsx={() => exportXlsx([sheet()], `governance-events-${stamp}`)} />
      </Toolbar>
      {events.error && <Alert>{events.error}</Alert>}
      <DataTable<GovEvent>
        loading={events.loading}
        rows={rows}
        rowKey={(e) => e.id}
        empty="رویدادی با این فیلترها یافت نشد."
        columns={[
          { key: 't', header: 'زمان', render: (e) => dateTime(e.at) },
          { key: 'u', header: 'فرد', render: (e) => <div className="flex flex-col py-2"><span dir="ltr" className="text-right">{e.user}</span><span className="text-[12px] text-muted">{e.team} · {e.level}</span></div> },
          { key: 's', header: 'امتیاز', render: (e) => <Score value={e.score} /> },
          { key: 'd', header: 'تصمیم', render: (e) => <DecisionBadge d={e.decision} /> },
          { key: 'r', header: 'دلیل اصلی', className: 'max-w-[200px]', render: (e) => <span className="text-[12px]">{e.reasons[0]?.label ?? '—'}</span> },
          { key: 'p', header: 'سیاست', render: (e) => (e.policy ? <span className="text-[12px]">{e.policy.name} <span className="text-muted">· ن{n(e.policy.version)}</span></span> : '—') },
          { key: 'a', header: 'اقرار', render: (e) => (e.attestation ? <Badge tone="warn">دارد</Badge> : '—') },
          { key: 'x', header: '', render: (e) => <Button size="sm" variant="ghost" onClick={() => setOpen(e)}>جزئیات</Button> },
        ]}
      />
      <p className="text-[12px] text-muted">نمایش {n(rows.length)} رویداد. این فهرست فقط تصمیم‌های حکمرانی را نشان می‌دهد؛ خطاهای فنی در زبانه «لاگ فنی» هستند.</p>
      <Dialog open={!!open} title="رویداد حکمرانی" onClose={() => setOpen(null)}>
        {open && <EventDetail key={open.id} ev={open} />}
      </Dialog>
    </>
  )
}

function Changes() {
  const [days, setDays] = useState(30)
  const changes = useGovData((g) => g.adminChanges(days), [days])
  const rows = changes.data ?? []
  const sheet = (): Sheet => ({ name: 'تغییرات مدیران', header: ['زمان', 'مدیر', 'نقش', 'اقدام', 'هدف', 'جزئیات'], rows: rows.map((c) => [dateTime(c.at), c.actor, roleLabels[c.role], c.action, c.target, c.detail]) })
  const stamp = new Date().toISOString().slice(0, 10)
  return (
    <>
      <Toolbar>
        <select className={inputCls} aria-label="بازه زمانی" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>۷ روز اخیر</option>
          <option value={30}>۳۰ روز اخیر</option>
          <option value={90}>۹۰ روز اخیر</option>
        </select>
        <ExportButtons disabled={!rows.length} onCsv={() => exportCsv(sheet(), `admin-changes-${stamp}`)} onXlsx={() => exportXlsx([sheet()], `admin-changes-${stamp}`)} />
      </Toolbar>
      {changes.error && <Alert>{changes.error}</Alert>}
      <DataTable<AdminChange>
        loading={changes.loading}
        rows={rows}
        rowKey={(c) => c.id}
        empty="تغییری ثبت نشده است."
        columns={[
          { key: 't', header: 'زمان', render: (c) => dateTime(c.at) },
          { key: 'a', header: 'مدیر', render: (c) => <div className="flex flex-col py-2"><span>{c.actor}</span><span className="text-[12px] text-muted">{roleLabels[c.role]}</span></div> },
          { key: 'x', header: 'اقدام', render: (c) => <span className={c.action.includes('مشاهده') ? 'text-warn' : ''}>{c.action}</span> },
          { key: 'g', header: 'هدف', render: (c) => c.target },
          { key: 'd', header: 'جزئیات', className: 'max-w-[320px]', render: (c) => <span className="text-[12px] text-muted">{c.detail}</span> },
        ]}
      />
    </>
  )
}

export default function Audit() {
  const { roles } = useGateway()
  const [tab, setTab] = useState<Tab>('events')
  return (
    <>
      <PageHeader title="ردپای حسابرسی" subtitle="تصمیم‌های حکمرانی، تغییرات مدیران و لاگ فنی درخواست‌ها؛ محتوای پرامپت فقط با ذکر دلیل و ثبت آن قابل مشاهده است." />
      <Tabs<Tab>
        label="بخش"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'events', label: 'رویدادهای حکمرانی' },
          { id: 'changes', label: 'تغییرات مدیران' },
          ...(hasAnyRole(roles, gatewayRoles) ? [{ id: 'technical' as Tab, label: 'لاگ فنی' }] : []),
        ]}
      />
      {tab === 'events' && <Events />}
      {tab === 'changes' && <Changes />}
      {tab === 'technical' && <TechnicalLog />}
    </>
  )
}
