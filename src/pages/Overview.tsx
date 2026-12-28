import { Alert, Card, DataTable, PageHeader, SectionTitle, StatCard, StatGrid } from '@/components/ui'
import { DecisionBadge, Score, decisionLabel } from '@/components/gov'
import { money, n, pct, relativeTime } from '@/lib/format'
import { useGateway, useGatewayData, useGovData } from '@/lib/gateway'
import type { Decision, GovEvent } from '@/lib/gov-types'
import { gatewayRoles, hasAnyRole } from '@/lib/roles'

function GovernanceSummary() {
  const { role } = useGateway()
  const events = useGovData((g) => g.events({ days: 7 }), [], 30000)
  const approvals = useGovData((g) => g.approvals(role === 'manager' ? 'team' : 'all'), [role])
  const rows = events.data ?? []
  const count = (d: Decision) => rows.filter((e) => e.decision === d).length
  const avg = rows.length ? Math.round(rows.reduce((s, e) => s + e.score, 0) / rows.length) : 0
  const pending = (approvals.data ?? []).filter((a) => a.status === 'pending').length
  const loading = events.loading && !events.data
  const order: Decision[] = ['allow', 'attest', 'approval', 'block']
  const colors: Record<Decision, string> = { allow: 'bg-teal', attest: 'bg-[#e7b14a]', approval: 'bg-[#e0803a]', block: 'bg-danger' }

  return (
    <>
      {events.error && <Alert>{events.error}</Alert>}
      <StatGrid>
        <StatCard label="پرامپت‌های ارزیابی‌شده" loading={loading} value={n(rows.length)} hint="۷ روز اخیر توسط دروازه‌بان" />
        <StatCard label="میانگین امتیاز ریسک" loading={loading} value={n(avg)} tone={avg >= 40 ? 'warn' : 'teal'} hint="از ۱۰۰" />
        <StatCard label="مسدودشده" loading={loading} value={n(count('block'))} tone={count('block') ? 'danger' : 'teal'} hint={rows.length ? `${pct((count('block') / rows.length) * 100)} از کل` : 'بدون رویداد'} />
        <StatCard label="در انتظار تأیید" loading={approvals.loading && !approvals.data} value={n(pending)} tone={pending ? 'warn' : 'teal'} hint={<a href="#/approvals" className="hover:underline">مشاهده صف تأیید</a>} />
      </StatGrid>
      <Card title="توزیع تصمیم‌ها" subtitle="سهم هر نوع تصمیم دروازه‌بان در ۷ روز اخیر">
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-canvas" role="img" aria-label={order.map((d) => `${decisionLabel[d]} ${count(d)}`).join('، ')}>
          {order.map((d) => <div key={d} className={colors[d]} style={{ width: `${rows.length ? (count(d) / rows.length) * 100 : 0}%` }} />)}
        </div>
        <div className="flex flex-wrap gap-4 text-[12px] text-muted">
          {order.map((d) => (
            <span key={d} className="flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${colors[d]}`} aria-hidden />{decisionLabel[d]}: {n(count(d))}</span>
          ))}
        </div>
      </Card>
      <SectionTitle actions={<a href="#/audit" className="text-[13px] text-teal hover:underline">مشاهده همه</a>}>رویدادهای اخیر حکمرانی</SectionTitle>
      <DataTable<GovEvent>
        loading={events.loading}
        rows={rows.slice(0, 6)}
        rowKey={(e) => e.id}
        empty="در ۷ روز اخیر رویدادی ثبت نشده است."
        columns={[
          { key: 'u', header: 'فرد', render: (e) => <span dir="ltr">{e.user}</span> },
          { key: 't', header: 'تیم', render: (e) => e.team },
          { key: 's', header: 'امتیاز', render: (e) => <Score value={e.score} /> },
          { key: 'd', header: 'تصمیم', render: (e) => <DecisionBadge d={e.decision} /> },
          { key: 'r', header: 'دلیل', render: (e) => <span className="text-[12px]">{e.reasons[0]?.label ?? '—'}</span> },
          { key: 'time', header: 'زمان', render: (e) => relativeTime(e.at) },
        ]}
      />
    </>
  )
}

export default function Overview() {
  const { roles } = useGateway()
  return (
    <>
      <PageHeader title="نمای کلی" subtitle="ریسک، تصمیم‌های دروازه‌بان، هزینه‌ها و مصرف مدل‌ها در یک نگاه." />
      <GovernanceSummary />
      {hasAnyRole(roles, gatewayRoles) && <GatewayOverview />}
    </>
  )
}

function GatewayOverview() {
  const { prefs } = useGateway()
  const activity = useGatewayData((g) => g.activity(30), [], 60000)
  const models = useGatewayData((g) => g.models())
  const teams = useGatewayData((g) => g.teams())

  const totals = activity.data?.totals
  const budget = (teams.data ?? []).reduce((s, t) => s + (t.maxBudget ?? 0), 0)
  const providers = new Set((models.data ?? []).map((m) => m.provider)).size

  const daily = (activity.data?.daily ?? []).slice(-18)
  const max = Math.max(...daily.map((d) => d.spend), 0.0001)
  const byModel = activity.data?.byModel.slice(0, 5) ?? []
  const reqTotal = byModel.reduce((s, m) => s + m.requests, 0) || 1

  const error = activity.error ?? models.error ?? teams.error

  return (
    <>
      <SectionTitle>مصرف و هزینه درگاه</SectionTitle>
      {error && <Alert action={<a href="#/settings" className="font-fa-bold font-bold underline">بررسی اتصال</a>}>{error}</Alert>}

      <StatGrid>
        <StatCard
          label="هزینه ۳۰ روز اخیر"
          loading={!activity.data && activity.loading}
          value={totals ? money(totals.spend, prefs.rate) : '—'}
          hint={budget > 0 && totals ? `${pct((totals.spend / budget) * 100)} از بودجه تیم‌ها` : 'بودجه‌ای برای تیم‌ها تعریف نشده'}
        />
        <StatCard
          label="درخواست‌ها"
          loading={!activity.data && activity.loading}
          value={totals ? n(totals.requests) : '—'}
          hint={`در ${n(teams.data?.length ?? 0)} تیم سازمانی${activity.data?.sampled ? ' · نمونه ۱۰۰ درخواست اخیر' : ''}`}
        />
        <StatCard
          label="درخواست‌های ناموفق یا مسدودشده"
          loading={!activity.data && activity.loading}
          value={totals ? n(totals.failed) : '—'}
          tone={totals && totals.requests && totals.failed / totals.requests > 0.05 ? 'danger' : 'teal'}
          hint={totals?.requests ? `${pct((totals.failed / totals.requests) * 100)} از کل درخواست‌ها` : 'بدون درخواست'}
        />
        <StatCard label="مدل‌های فعال" loading={!models.data && models.loading} value={n(models.data?.length ?? 0)} hint={`${n(providers)} ارائه‌دهنده`} />
      </StatGrid>

      <div className="grid grid-cols-1 gap-[14px] xl:grid-cols-[minmax(0,694fr)_minmax(0,428fr)]">
        <Card title="روند هزینه‌ها" subtitle={`هزینه روزانه · ${n(daily.length)} روز اخیر`} className="min-h-[320px]">
          <div className="flex h-[210px] items-end gap-[10px] overflow-x-auto p-[10px]" role="img" aria-label="نمودار هزینه روزانه">
            {daily.map((d, i) => (
              <div key={d.date} className="group relative flex h-full min-w-[14px] flex-1 items-end justify-center">
                <div
                  className={`w-full max-w-[21px] rounded-[3px] ${i >= daily.length - 3 ? 'bg-teal' : 'bg-teal-soft'}`}
                  style={{ height: `${Math.max(2, (d.spend / max) * 100)}%` }}
                />
                <span className="pointer-events-none absolute -top-8 z-10 hidden whitespace-nowrap rounded-md bg-nav px-2 py-1 text-[11px] text-white group-hover:block">
                  {new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(new Date(d.date))} · {money(d.spend, prefs.rate)}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card title="ترکیب مصرف مدل‌ها" subtitle="سهم درخواست‌ها در ۳۰ روز اخیر" className="min-h-[320px]">
          <ul className="flex flex-col gap-4">
            {byModel.map((m) => {
              const share = (m.requests / reqTotal) * 100
              return (
                <li key={m.model} className="flex flex-col gap-2">
                  <p className="flex justify-between gap-3 text-[13px] text-muted">
                    <span dir="ltr">{m.model}</span>
                    <span>{pct(share)}</span>
                  </p>
                  <div className="h-[7px] w-[45%] rounded-[3px] bg-canvas">
                    <div className="h-full rounded-[3px] bg-teal" style={{ width: `${share}%` }} />
                  </div>
                </li>
              )
            })}
            {!byModel.length && <li className="text-[13px] text-muted">هنوز مصرفی ثبت نشده است.</li>}
          </ul>
        </Card>
      </div>

    </>
  )
}
