import { useMemo, useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, SectionTitle } from '@/components/ui'
import { dateTime, money, n } from '@/lib/format'
import { useGateway, useGatewayData } from '@/lib/gateway'
import type { SpendLog } from '@/lib/types'

const inputCls = 'h-10 rounded-[10px] border border-line bg-white px-3 text-[13px] text-ink focus:border-teal focus:outline-none'

function Json({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === '' || (typeof value === 'object' && !Object.keys(value as object).length)) {
    return <p className="text-[12px] text-muted">ثبت نشده است. برای ذخیره محتوای درخواست، <code dir="ltr">store_prompts_in_spend_logs: true</code> را در تنظیمات درگاه مدل‌ها فعال کنید.</p>
  }
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
  return (
    <pre dir="ltr" className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-[10px] bg-canvas p-3 text-left font-mono text-[12px] leading-5 text-ink">
      {text}
    </pre>
  )
}

function Detail({ log, team }: { log: SpendLog; team: string }) {
  const { prefs } = useGateway()
  const latency = log.endTime ? (new Date(log.endTime).getTime() - new Date(log.startTime).getTime()) / 1000 : null
  const rows: [string, React.ReactNode][] = [
    ['شناسه درخواست', <span dir="ltr" className="font-mono text-[12px]">{log.requestId}</span>],
    ['نتیجه', log.status === 'failure' ? <Badge tone="danger">مسدود / خطا</Badge> : <Badge tone="ok">مجاز</Badge>],
    ['زمان', dateTime(log.startTime)],
    ['تأخیر', latency === null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(latency)} ثانیه`],
    ['تیم', team],
    ['کلید', <span dir="ltr">{log.keyAlias ?? '—'}</span>],
    ['کاربر نهایی', <span dir="ltr">{log.user ?? '—'}</span>],
    ['مدل', <span dir="ltr">{log.model}</span>],
    ['توکن ورودی / خروجی', `${n(log.promptTokens)} / ${n(log.completionTokens)}`],
    ['هزینه', money(log.spend, prefs.rate)],
    ['کش', log.cacheHit ? 'پاسخ از کش' : 'خیر'],
  ]
  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3 border-b border-canvas pb-2">
            <dt className="text-muted">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {log.error && (
        <div className="flex flex-col gap-2">
          <h3 className="font-fa-bold text-[14px] font-bold text-danger">علت رد درخواست</h3>
          <Json value={log.error} />
        </div>
      )}
      <p className="rounded-[10px] bg-canvas p-3 text-[12px] text-muted">محتوای پرامپت و پاسخ در لاگ فنی نمایش داده نمی‌شود. برای مشاهده محتوا از زبانه «رویدادهای حکمرانی» استفاده کنید؛ آنجا ذکر دلیل الزامی است و مشاهده در تغییرات مدیران ثبت می‌شود.</p>
    </div>
  )
}

export default function TechnicalLog() {
  const { prefs } = useGateway()
  const [days, setDays] = useState(7)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | 'success' | 'failure'>('all')
  const [model, setModel] = useState('')
  const [team, setTeam] = useState('')
  const [selected, setSelected] = useState<SpendLog | null>(null)
  const logs = useGatewayData((g) => g.logs(days), [days], 30000)
  const teams = useGatewayData((g) => g.teams())

  const teamName = (l: SpendLog) => l.teamAlias ?? teams.data?.find((t) => t.id === l.teamId)?.alias ?? l.teamId ?? '—'
  const modelOptions = [...new Set((logs.data ?? []).map((l) => l.model))].sort()

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (logs.data ?? []).filter((l) => {
      if (status !== 'all' && l.status !== status) return false
      if (model && l.model !== model) return false
      if (team && l.teamId !== team) return false
      if (!q) return true
      return [l.requestId, l.model, l.teamAlias, l.teamId, l.keyAlias, l.user, l.error].some((v) => v?.toLowerCase().includes(q))
    })
  }, [logs.data, query, status, model, team])

  function exportCsv() {
    const header = ['request_id', 'time', 'team', 'key', 'user', 'model', 'status', 'error', 'prompt_tokens', 'completion_tokens', 'spend_usd']
    const lines = rows.map((l) =>
      [l.requestId, l.startTime, teamName(l), l.keyAlias, l.user, l.model, l.status, l.error, l.promptTokens, l.completionTokens, l.spend].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','),
    )
    const blob = new Blob(['\ufeff' + [header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `audit-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      {logs.error && <Alert>{logs.error}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} w-56`} type="search" placeholder="جستجوی شناسه، کلید یا خطا" aria-label="جستجو" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select className={inputCls} aria-label="وضعیت" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="all">همه نتایج</option>
          <option value="success">مجاز</option>
          <option value="failure">مسدود / خطا</option>
        </select>
        <select className={inputCls} aria-label="تیم" value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">همه تیم‌ها</option>
          {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.alias}</option>)}
        </select>
        <select className={inputCls} aria-label="مدل" value={model} onChange={(e) => setModel(e.target.value)} dir="ltr">
          <option value="">همه مدل‌ها</option>
          {modelOptions.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select className={inputCls} aria-label="بازه زمانی" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={1}>۲۴ ساعت اخیر</option>
          <option value={7}>۷ روز اخیر</option>
          <option value={30}>۳۰ روز اخیر</option>
        </select>
        <Button size="sm" variant="secondary" className="h-10" onClick={exportCsv} disabled={!rows.length}>
          خروجی CSV
        </Button>
      </div>
      <SectionTitle>لاگ فنی درخواست‌ها</SectionTitle>
      <DataTable<SpendLog>
        loading={logs.loading}
        rows={rows}
        rowKey={(r) => r.requestId}
        empty="درخواستی با این فیلترها یافت نشد."
        columns={[
          { key: 'id', header: 'شناسه درخواست', render: (r) => <span dir="ltr" className="font-mono text-[12px]">{r.requestId.length > 18 ? `${r.requestId.slice(0, 18)}…` : r.requestId}</span> },
          { key: 'team', header: 'تیم', render: teamName },
          { key: 'model', header: 'مدل', render: (r) => <span dir="ltr">{r.model}</span> },
          { key: 'status', header: 'نتیجه', render: (r) => (r.status === 'failure' ? <Badge tone="danger">مسدود / خطا</Badge> : <Badge tone="ok">مجاز</Badge>) },
          { key: 'tok', header: 'توکن', render: (r) => n(r.tokens) },
          { key: 'cost', header: 'هزینه', render: (r) => money(r.spend, prefs.rate) },
          { key: 'time', header: 'زمان', render: (r) => dateTime(r.startTime) },
          { key: 'x', header: '', render: (r) => <Button size="sm" variant="ghost" onClick={() => setSelected(r)}>جزئیات</Button> },
        ]}
      />
      <p className="text-[12px] text-muted">نمایش {n(rows.length)} درخواست · حداکثر ۱۰۰ درخواست اخیر هر بازه از درگاه مدل‌ها دریافت می‌شود.</p>
      <Dialog open={!!selected} title="جزئیات درخواست" onClose={() => setSelected(null)}>
        {selected && <Detail log={selected} team={teamName(selected)} />}
      </Dialog>
    </>
  )
}
