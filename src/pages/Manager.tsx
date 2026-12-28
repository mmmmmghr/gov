import { useState } from 'react'
import { Alert, Bar, Card, PageHeader, SectionTitle, Select, StatCard, StatGrid } from '@/components/ui'
import { compactToman } from '@/components/gov'
import { n, pct } from '@/lib/format'
import { useGateway, useGovData } from '@/lib/gateway'
import { ApprovalTable, DebtHint, LedgerTable } from './approvals/parts'

export default function Manager() {
  const { me, role } = useGateway()
  const teams = useGovData((g) => g.teams())
  const scope = role === 'manager' ? 'team' : 'all'
  const ledger = useGovData((g) => g.riskLedger('user'))
  const approvals = useGovData((g) => g.approvals(scope), [scope], 30000)
  const managed = (teams.data ?? []).filter((t) => role !== 'manager' || me?.managedTeamIds.includes(t.id))
  const [teamId, setTeamId] = useState('')
  const active = teamId || managed[0]?.id || ''
  const team = managed.find((t) => t.id === active)

  const members = (ledger.data ?? []).filter((r) => r.teamId === active)
  const pending = (approvals.data ?? []).filter((a) => a.teamId === active && a.status === 'pending')
  const sum = (k: 'requests' | 'costToman' | 'debt' | 'cap' | 'attestations' | 'approvals' | 'blocks') => members.reduce((s, r) => s + r[k], 0)
  const avg = members.length ? Math.round(members.reduce((s, r) => s + r.avgScore, 0) / members.length) : 0
  const debtUse = sum('cap') ? (sum('debt') / sum('cap')) * 100 : 0
  const decisions = [
    { label: 'پذیرش مسئولیت', v: sum('attestations'), tone: 'warn' as const },
    { label: 'تأیید مدیر', v: sum('approvals'), tone: 'warn' as const },
    { label: 'مسدود', v: sum('blocks'), tone: 'danger' as const },
  ]
  const dmax = Math.max(...decisions.map((d) => d.v), 1)

  return (
    <>
      <PageHeader
        title="داشبورد تیم"
        subtitle="مصرف، هزینه، ریسک و بدهی ریسک اعضای تیم‌های زیرمجموعه شما. فقط داده تجمیعی نمایش داده می‌شود؛ محتوای پرامپت‌ها قابل مشاهده نیست."
        actions={
          managed.length > 1 && (
            <div className="w-56">
              <Select label="تیم" value={active} onChange={(e) => setTeamId(e.target.value)}>
                {managed.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </div>
          )
        }
      />
      {(ledger.error || approvals.error) && <Alert>{ledger.error ?? approvals.error}</Alert>}
      {!managed.length && !teams.loading && <Alert tone="info">تیمی به‌عنوان زیرمجموعه شما ثبت نشده است. نگاشت مدیر از فهرست کاربران سازمان (ویژگی manager) انجام می‌شود.</Alert>}
      <StatGrid>
        <StatCard label="درخواست‌های ۳۰ روز" loading={ledger.loading && !ledger.data} value={n(sum('requests'))} hint={`${n(members.length)} عضو فعال`} />
        <StatCard label="هزینه تیم" loading={ledger.loading && !ledger.data} value={compactToman(sum('costToman'))} hint="با نرخ روز" />
        <StatCard label="میانگین امتیاز ریسک" loading={ledger.loading && !ledger.data} value={n(avg)} tone={avg >= 40 ? 'warn' : 'teal'} hint="از ۱۰۰" />
        <StatCard label="مصرف سقف بدهی ریسک" loading={ledger.loading && !ledger.data} value={pct(debtUse)} tone={debtUse >= 80 ? 'danger' : debtUse >= 60 ? 'warn' : 'teal'} hint={`${n(pending.length)} درخواست در انتظار تأیید شما`} />
      </StatGrid>

      <div className="grid grid-cols-1 gap-[14px] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card title="تصمیم‌های دروازه‌بان" subtitle={`برای اعضای ${team?.name ?? 'تیم'} در ۳۰ روز اخیر`}>
          <ul className="flex flex-col gap-4">
            {decisions.map((d) => (
              <li key={d.label} className="flex flex-col gap-1.5">
                <p className="flex justify-between text-[13px]"><span>{d.label}</span><span className="text-muted">{n(d.v)}</span></p>
                <Bar value={(d.v / dmax) * 100} tone={d.tone} />
              </li>
            ))}
          </ul>
        </Card>
        <Card title="بیشترین بدهی ریسک" subtitle="اعضایی که به سقف سطح خود نزدیک‌اند">
          <ul className="flex flex-col gap-3">
            {[...members].sort((a, b) => b.debt / (b.cap || 1) - a.debt / (a.cap || 1)).slice(0, 4).map((r) => {
              const p = r.cap ? (r.debt / r.cap) * 100 : 0
              return (
                <li key={r.id} className="grid grid-cols-[1fr_2fr_auto] items-center gap-3 text-[13px]">
                  <span>{r.name}</span>
                  <Bar value={p} tone={p >= 90 ? 'danger' : p >= 70 ? 'warn' : 'teal'} />
                  <span className="text-muted">{pct(p)}</span>
                </li>
              )
            })}
            {!members.length && <li className="text-[13px] text-muted">داده‌ای ثبت نشده است.</li>}
          </ul>
        </Card>
      </div>

      <SectionTitle>صف تأیید تیم</SectionTitle>
      <ApprovalTable rows={pending} loading={approvals.loading} />

      <SectionTitle>اعضای تیم</SectionTitle>
      <LedgerTable rows={members} loading={ledger.loading} kind="user" />
      <DebtHint />
    </>
  )
}
