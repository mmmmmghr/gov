import { useState } from 'react'
import { Alert, Badge, Bar, Button, DataTable, Dialog, Select, TextArea } from '@/components/ui'
import { Score, Sparkline, compactToman } from '@/components/gov'
import { dateTime, n, relativeTime } from '@/lib/format'
import { useAction, useGateway, useWritable } from '@/lib/gateway'
import type { Approval, LedgerEntry } from '@/lib/gov-types'

const statusLabel: Record<Approval['status'], string> = { pending: 'در انتظار', approved: 'تأییدشده', rejected: 'ردشده', expired: 'منقضی' }
const statusTone: Record<Approval['status'], 'warn' | 'ok' | 'danger' | 'neutral'> = { pending: 'warn', approved: 'ok', rejected: 'danger', expired: 'neutral' }

type Mode = 'once' | 'timed' | 'reject'

function DecisionForm({ item, onClose }: { item: Approval; onClose: () => void }) {
  const { governance } = useGateway()
  const action = useAction()
  const [mode, setMode] = useState<Mode>('once')
  const [hours, setHours] = useState(24)
  const [note, setNote] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'reject' && !note.trim()) return action.setError('دلیل رد را بنویسید؛ برای درخواست‌کننده نمایش داده می‌شود.')
    const r = await action.run(
      () => governance.decideApproval(item.id, mode === 'reject' ? 'reject' : 'approve', note.trim(), mode === 'timed' ? hours : null),
      mode === 'reject' ? 'درخواست رد شد.' : 'درخواست تأیید شد.',
    )
    if (r.ok) onClose()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3 rounded-[12px] bg-canvas p-4 text-[13px]">
        <span className="text-muted">درخواست‌کننده</span><span dir="ltr" className="text-left">{item.user}</span>
        <span className="text-muted">تیم / سطح</span><span className="text-left">{item.team} · {item.level}</span>
        <span className="text-muted">مدل</span><span dir="ltr" className="text-left">{item.model}</span>
        <span className="text-muted">امتیاز ریسک</span><span className="text-left"><Score value={item.score} /></span>
        <span className="text-muted">دلایل</span><span className="text-left">{item.reasons.join('، ') || '—'}</span>
      </div>
      <div className="flex flex-col gap-1 text-[13px]">
        <span className="font-fa-bold font-bold text-muted">توضیح درخواست‌کننده</span>
        <p className="rounded-[10px] border border-line p-3">{item.reason}</p>
        <span className="text-[12px] text-muted">محتوای پرامپت برای مدیر نمایش داده نمی‌شود؛ تصمیم بر اساس دلایل دروازه‌بان و توضیح فرد گرفته می‌شود.</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="نوع تصمیم">
        {([
          ['once', 'تأیید یک‌باره', 'فقط همین درخواست'],
          ['timed', 'استثنای زمان‌دار', 'موارد مشابه تا زمان مشخص'],
          ['reject', 'رد با دلیل', 'دلیل به فرد نمایش داده می‌شود'],
        ] as const).map(([id, label, hint]) => (
          <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => setMode(id)} className={`flex flex-col gap-0.5 rounded-[10px] border p-3 text-right ${mode === id ? (id === 'reject' ? 'border-danger bg-[#fbeaec]' : 'border-teal bg-mint') : 'border-line hover:border-teal'}`}>
            <span className="font-fa-bold text-[13px] font-bold">{label}</span>
            <span className="text-[11px] text-muted">{hint}</span>
          </button>
        ))}
      </div>
      {mode === 'timed' && (
        <Select label="مدت استثنا" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          <option value={4}>۴ ساعت</option>
          <option value={24}>۲۴ ساعت</option>
          <option value={72}>۳ روز</option>
          <option value={168}>۷ روز</option>
        </Select>
      )}
      <TextArea label={mode === 'reject' ? 'دلیل رد' : 'یادداشت (اختیاری)'} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      {action.error && <Alert>{action.error}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" variant={mode === 'reject' ? 'danger' : 'primary'} disabled={action.busy}>{action.busy ? 'در حال ثبت…' : mode === 'reject' ? 'رد درخواست' : 'تأیید'}</Button>
        <Button variant="ghost" onClick={onClose}>انصراف</Button>
      </div>
    </form>
  )
}

export function ApprovalTable({ rows, loading, history }: { rows: Approval[] | null; loading: boolean; history?: boolean }) {
  const writable = useWritable()
  const [open, setOpen] = useState<Approval | null>(null)
  return (
    <>
      <DataTable<Approval>
        loading={loading}
        rows={rows}
        rowKey={(a) => a.id}
        empty={history ? 'تصمیمی ثبت نشده است.' : 'درخواستی در صف تأیید نیست.'}
        columns={[
          { key: 'u', header: 'درخواست‌کننده', render: (a) => <div className="flex flex-col py-2"><span dir="ltr" className="text-right">{a.user}</span><span className="text-[12px] text-muted">{a.team} · {a.level}</span></div> },
          { key: 's', header: 'امتیاز', render: (a) => <Score value={a.score} /> },
          { key: 'r', header: 'دلایل', className: 'max-w-[220px]', render: (a) => <span className="text-[12px]">{a.reasons.join('، ') || '—'}</span> },
          { key: 'm', header: 'مدل', render: (a) => <span dir="ltr">{a.model}</span> },
          history
            ? { key: 'st', header: 'نتیجه', render: (a) => <div className="flex flex-col gap-1"><Badge tone={statusTone[a.status]}>{statusLabel[a.status]}</Badge>{a.expiresAt && <span className="text-[11px] text-muted">تا {dateTime(a.expiresAt)}</span>}</div> }
            : { key: 't', header: 'زمان', render: (a) => relativeTime(a.createdAt) },
          history
            ? { key: 'd', header: 'تصمیم‌گیرنده', render: (a) => <div className="flex flex-col"><span>{a.decidedBy ?? '—'}</span>{a.note && <span className="text-[11px] text-muted">{a.note}</span>}</div> }
            : { key: 'x', header: '', render: (a) => (writable ? <Button size="sm" onClick={() => setOpen(a)}>بررسی</Button> : <span className="text-[12px] text-muted">فقط مشاهده</span>) },
        ]}
      />
      <Dialog open={!!open} title="بررسی درخواست تأیید" onClose={() => setOpen(null)}>
        {open && <DecisionForm key={open.id} item={open} onClose={() => setOpen(null)} />}
      </Dialog>
    </>
  )
}

export function LedgerTable({ rows, loading, kind }: { rows: LedgerEntry[] | null; loading: boolean; kind: 'user' | 'team' }) {
  const sorted = [...(rows ?? [])].sort((a, b) => b.debt / (b.cap || 1) - a.debt / (a.cap || 1))
  return (
    <DataTable<LedgerEntry>
      loading={loading}
      rows={sorted}
      rowKey={(r) => r.id}
      empty="داده‌ای ثبت نشده است."
      columns={[
        { key: 'n', header: kind === 'user' ? 'فرد' : 'تیم', render: (r) => <div className="flex flex-col py-2"><span className="font-fa-bold font-bold">{r.name}</span>{kind === 'user' && <span className="text-[12px] text-muted">{r.team} · {r.level}</span>}</div> },
        {
          key: 'd',
          header: 'بدهی ریسک / سقف',
          className: 'w-[24%]',
          render: (r) => {
            const p = r.cap ? (r.debt / r.cap) * 100 : 0
            return (
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px]">{n(r.debt)} / {n(r.cap)}</span>
                <Bar value={p} tone={p >= 90 ? 'danger' : p >= 70 ? 'warn' : 'teal'} />
              </div>
            )
          },
        },
        { key: 't', header: 'روند ۱۴ روز', render: (r) => <Sparkline values={r.trend} tone={r.cap && r.debt / r.cap >= 0.9 ? 'danger' : 'teal'} /> },
        { key: 's', header: 'میانگین امتیاز', render: (r) => <Score value={r.avgScore} /> },
        { key: 'a', header: 'پذیرش / تأیید / مسدود', render: (r) => <span className="text-[12px]">{n(r.attestations)} / {n(r.approvals)} / <span className="text-danger">{n(r.blocks)}</span></span> },
        { key: 'r', header: 'درخواست‌ها', render: (r) => n(r.requests) },
        { key: 'c', header: 'هزینه', render: (r) => compactToman(r.costToman) },
      ]}
    />
  )
}

export function DebtHint() {
  return <p className="text-[12px] text-muted">هر «پذیرش مسئولیت» به نسبت امتیاز ریسک به بدهی فرد اضافه می‌شود و به‌مرور کاهش می‌یابد. با رسیدن بدهی به سقف سطح، موارد بعدی به تأیید مدیر نیاز پیدا می‌کنند.</p>
}

