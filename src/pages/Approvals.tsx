import { useState } from 'react'
import { Alert, DataTable, PageHeader, StatCard, StatGrid, Tabs, Toolbar } from '@/components/ui'
import { ExportButtons, Score } from '@/components/gov'
import { dateTime, n } from '@/lib/format'
import { exportCsv, exportXlsx, type Sheet } from '@/lib/export'
import { useGateway, useGovData } from '@/lib/gateway'
import type { Attestation, LedgerEntry } from '@/lib/gov-types'
import { ApprovalTable, DebtHint, LedgerTable } from './approvals/parts'

type Tab = 'queue' | 'history' | 'attestations' | 'ledger'

function ledgerSheet(rows: LedgerEntry[], kind: 'user' | 'team'): Sheet {
  return {
    name: kind === 'user' ? 'بدهی ریسک افراد' : 'بدهی ریسک تیم‌ها',
    header: [kind === 'user' ? 'فرد' : 'تیم', 'تیم', 'سطح', 'بدهی', 'سقف', 'میانگین امتیاز', 'پذیرش مسئولیت', 'تأیید مدیر', 'مسدود', 'درخواست‌ها', 'هزینه (تومان)'],
    rows: rows.map((r) => [r.name, r.team, r.level, r.debt, r.cap, r.avgScore, r.attestations, r.approvals, r.blocks, r.requests, r.costToman]),
  }
}

export default function Approvals() {
  const { role } = useGateway()
  const scope = role === 'manager' ? 'team' : 'all'
  const [tab, setTab] = useState<Tab>('queue')
  const [kind, setKind] = useState<'user' | 'team'>('user')
  const approvals = useGovData((g) => g.approvals(scope), [scope], 30000)
  const attestations = useGovData((g) => g.attestations())
  const ledger = useGovData((g) => g.riskLedger(kind), [kind])

  const pending = (approvals.data ?? []).filter((a) => a.status === 'pending')
  const decided = (approvals.data ?? []).filter((a) => a.status !== 'pending')
  const atCap = (ledger.data ?? []).filter((r) => r.cap && r.debt / r.cap >= 0.9).length
  const attestSheet = (): Sheet => ({
    name: 'اقرارها',
    header: ['زمان', 'فرد', 'تیم', 'مدل', 'امتیاز', 'سیاست', 'توضیح', 'بدهی افزوده'],
    rows: (attestations.data ?? []).map((a) => [dateTime(a.createdAt), a.user, a.team, a.model, a.score, a.policy, a.justification, a.debtAdded]),
  })
  const stamp = new Date().toISOString().slice(0, 10)

  return (
    <>
      <PageHeader title="تأییدها و بدهی ریسک" subtitle={scope === 'team' ? 'درخواست‌های اعضای تیم‌های زیرمجموعه شما و بدهی ریسک آن‌ها.' : 'صف تأیید مدیران، اقرارهای پذیرش مسئولیت و دفتر بدهی ریسک افراد و تیم‌ها.'} />
      <StatGrid>
        <StatCard label="در انتظار تأیید" loading={approvals.loading && !approvals.data} value={n(pending.length)} tone={pending.length ? 'warn' : 'teal'} hint="به‌روزرسانی هر ۳۰ ثانیه" />
        <StatCard label="تصمیم‌های اخیر" loading={approvals.loading && !approvals.data} value={n(decided.length)} hint={`${n(decided.filter((a) => a.status === 'rejected').length)} مورد رد`} />
        <StatCard label="اقرارهای پذیرش مسئولیت" loading={attestations.loading && !attestations.data} value={n(attestations.data?.length ?? 0)} hint="۳۰ روز اخیر" />
        <StatCard label="نزدیک سقف بدهی" loading={ledger.loading && !ledger.data} value={n(atCap)} tone={atCap ? 'danger' : 'teal'} hint="بیش از ۹۰٪ سقف" />
      </StatGrid>
      <Tabs<Tab>
        label="بخش"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'queue', label: 'صف تأیید', count: pending.length },
          { id: 'history', label: 'تاریخچه تصمیم‌ها' },
          { id: 'attestations', label: 'اقرارها' },
          { id: 'ledger', label: 'دفتر بدهی ریسک' },
        ]}
      />
      {(approvals.error || attestations.error || ledger.error) && <Alert>{approvals.error ?? attestations.error ?? ledger.error}</Alert>}
      {tab === 'queue' && <ApprovalTable rows={pending} loading={approvals.loading} />}
      {tab === 'history' && <ApprovalTable rows={decided} loading={approvals.loading} history />}
      {tab === 'attestations' && (
        <>
          <Toolbar>
            <p className="text-[13px] text-muted">هر بار که فردی مسئولیت ارسال پرامپتی با ریسک متوسط را پذیرفته، توضیح او اینجا ثبت شده است.</p>
            <ExportButtons disabled={!attestations.data?.length} onCsv={() => exportCsv(attestSheet(), `attestations-${stamp}`)} onXlsx={() => exportXlsx([attestSheet()], `attestations-${stamp}`)} />
          </Toolbar>
          <DataTable<Attestation>
            loading={attestations.loading}
            rows={attestations.data}
            rowKey={(a) => a.id}
            empty="اقراری ثبت نشده است."
            columns={[
              { key: 't', header: 'زمان', render: (a) => dateTime(a.createdAt) },
              { key: 'u', header: 'فرد', render: (a) => <div className="flex flex-col py-2"><span dir="ltr" className="text-right">{a.user}</span><span className="text-[12px] text-muted">{a.team}</span></div> },
              { key: 's', header: 'امتیاز', render: (a) => <Score value={a.score} /> },
              { key: 'p', header: 'سیاست', render: (a) => a.policy ?? '—' },
              { key: 'j', header: 'توضیح فرد', className: 'max-w-[320px]', render: (a) => <span className="text-[12px]">{a.justification}</span> },
              { key: 'd', header: 'بدهی افزوده', render: (a) => `+${n(a.debtAdded)}` },
            ]}
          />
        </>
      )}
      {tab === 'ledger' && (
        <>
          <Toolbar>
            <Tabs<'user' | 'team'> label="سطح دفتر" value={kind} onChange={setKind} tabs={[{ id: 'user', label: 'افراد' }, { id: 'team', label: 'تیم‌ها' }]} />
            <ExportButtons disabled={!ledger.data?.length} onCsv={() => exportCsv(ledgerSheet(ledger.data ?? [], kind), `risk-ledger-${stamp}`)} onXlsx={() => exportXlsx([ledgerSheet(ledger.data ?? [], kind)], `risk-ledger-${stamp}`)} />
          </Toolbar>
          <LedgerTable rows={ledger.data} loading={ledger.loading} kind={kind} />
          <DebtHint />
        </>
      )}
    </>
  )
}
