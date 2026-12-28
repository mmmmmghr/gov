import { useState } from 'react'
import { Alert, Button, Card, DataTable, Dialog, Field, FormActions, Grid2, ModelPicker, Notices, PageHeader, SectionTitle } from '@/components/ui'
import { BandLegend, RiskBands } from '@/components/gov'
import { n } from '@/lib/format'
import { useAction, useGateway, useGatewayData, useGovData, useModelNames, useWritable } from '@/lib/gateway'
import type { Level } from '@/lib/gov-types'
import { gatewayRoles, hasAnyRole } from '@/lib/roles'

const empty: Level = { id: '', name: '', rank: 1, allowUpTo: 25, attestUpTo: 50, approvalUpTo: 75, debtCap: 150, models: [], members: 0 }

function LevelDialog({ level, models, onClose }: { level: Level; models: string[]; onClose: () => void }) {
  const { governance } = useGateway()
  const action = useAction()
  const [f, setF] = useState(level)
  const set = (k: keyof Level) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value) })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim()) return action.setError('نام سطح را وارد کنید.')
    if (!(f.allowUpTo <= f.attestUpTo && f.attestUpTo <= f.approvalUpTo && f.approvalUpTo <= 100)) return action.setError('آستانه‌ها باید به‌ترتیب صعودی و حداکثر ۱۰۰ باشند.')
    const r = await action.run(() => governance.levels.save({ ...f, name: f.name.trim() }), 'سطح ذخیره شد.')
    if (r.ok) onClose()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <Grid2>
        <Field label="نام سطح" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="کارشناس ارشد" />
        <Field label="رتبه (بزرگ‌تر = ارشدتر)" type="number" min={1} dir="ltr" value={f.rank} onChange={set('rank')} />
      </Grid2>
      <div className="flex flex-col gap-3 rounded-[12px] border border-line p-4">
        <p className="font-fa-bold text-[13px] font-bold">ماتریس تصمیم بر اساس امتیاز ریسک (۰ تا ۱۰۰)</p>
        <RiskBands allow={f.allowUpTo} attest={f.attestUpTo} approval={f.approvalUpTo} />
        <BandLegend />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="عبور آزاد تا" type="number" min={0} max={100} dir="ltr" value={f.allowUpTo} onChange={set('allowUpTo')} />
          <Field label="پذیرش مسئولیت تا" type="number" min={0} max={100} dir="ltr" value={f.attestUpTo} onChange={set('attestUpTo')} />
          <Field label="تأیید مدیر تا" type="number" min={0} max={100} dir="ltr" value={f.approvalUpTo} onChange={set('approvalUpTo')} />
        </div>
        <p className="text-[12px] text-muted">امتیاز بالاتر از «تأیید مدیر» مسدود و ثبت می‌شود.</p>
      </div>
      <Field label="سقف بدهی ریسک" type="number" min={0} dir="ltr" value={f.debtCap} onChange={set('debtCap')} hint="با رسیدن بدهی فرد به این سقف، موارد «پذیرش مسئولیت» به «تأیید مدیر» ارتقا می‌یابند." />
      <ModelPicker options={models} value={f.models} onChange={(m) => setF({ ...f, models: m })} />
      {action.error && <Alert>{action.error}</Alert>}
      <FormActions busy={action.busy} submitLabel="ذخیره سطح" onCancel={onClose} />
    </form>
  )
}

function TeamMatrix({ models }: { models: string[] }) {
  const { gateway } = useGateway()
  const teams = useGatewayData((g) => g.teams())
  const action = useAction()
  const writable = useWritable()
  return (
    <Card title="مدل‌های مجاز هر تیم" subtitle="دسترسی نهایی هر فرد، اشتراک مدل‌های سطح او و تیم اوست. ستون خالی یعنی همه مدل‌ها.">
      {teams.error && <Alert>{teams.error}</Alert>}
      <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr className="text-muted">
              <th className="py-2 text-right font-fa-bold font-bold">تیم</th>
              {models.map((m) => <th key={m} className="px-2 py-2 font-mono text-[11px] font-normal" dir="ltr">{m}</th>)}
            </tr>
          </thead>
          <tbody>
            {(teams.data ?? []).map((t) => (
              <tr key={t.id} className="border-t border-canvas">
                <td className="py-2.5">{t.alias}</td>
                {models.map((m) => {
                  const on = !t.models.length || t.models.includes(m)
                  return (
                    <td key={m} className="px-2 text-center">
                      <input
                        type="checkbox"
                        className="size-4 accent-teal"
                        aria-label={`${t.alias} · ${m}`}
                        checked={on}
                        disabled={!writable || action.busy}
                        onChange={() => {
                          const base = t.models.length ? t.models : models
                          const next = on ? base.filter((x) => x !== m) : [...base, m]
                          void action.run(() => gateway.updateTeam(t.id, { models: next }), 'دسترسی تیم به‌روز شد.')
                        }}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

export default function Levels() {
  const { governance, roles } = useGateway()
  const levels = useGovData((g) => g.levels.list())
  const names = useModelNames()
  const action = useAction()
  const writable = useWritable()
  const [editing, setEditing] = useState<Level | null>(null)
  const rows = [...(levels.data ?? [])].sort((a, b) => a.rank - b.rank)

  return (
    <>
      <PageHeader
        title="سطوح و ماتریس ریسک"
        subtitle="برای هر سطح سازمانی تعیین کنید هر امتیاز ریسک به چه تصمیمی منجر شود و چه مدل‌هایی مجاز است."
        actions={writable && <Button onClick={() => { action.setError(null); setEditing({ ...empty, rank: rows.length + 1 }) }}>سطح جدید</Button>}
      />
      {levels.error && <Alert>{levels.error}</Alert>}
      <Notices error={editing ? null : action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      <BandLegend />
      <DataTable<Level>
        loading={levels.loading}
        rows={rows}
        rowKey={(l) => l.id}
        empty="سطحی تعریف نشده است."
        columns={[
          { key: 'n', header: 'سطح', render: (l) => <span className="font-fa-bold font-bold">{l.name}</span> },
          { key: 'b', header: 'ماتریس تصمیم', className: 'w-[34%]', render: (l) => <RiskBands allow={l.allowUpTo} attest={l.attestUpTo} approval={l.approvalUpTo} /> },
          { key: 't', header: 'آستانه‌ها', render: (l) => <span className="text-[12px] text-muted">{n(l.allowUpTo)} / {n(l.attestUpTo)} / {n(l.approvalUpTo)}</span> },
          { key: 'd', header: 'سقف بدهی', render: (l) => n(l.debtCap) },
          { key: 'm', header: 'مدل‌ها', render: (l) => (l.models.length ? `${n(l.models.length)} مدل` : 'همه مدل‌ها') },
          { key: 'p', header: 'اعضا', render: (l) => n(l.members) },
          {
            key: 'x',
            header: '',
            render: (l) =>
              writable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setEditing(l) }}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`سطح «${l.name}» حذف شود؟ اعضای آن به سطح پیش‌فرض منتقل می‌شوند.`, () => governance.levels.remove(l.id), 'سطح حذف شد.')}>حذف</Button>
                </div>
              ),
          },
        ]}
      />
      <p className="text-[12px] text-muted">سطح هر فرد از نگاشت گروه‌ها و ویژگی‌های فهرست کاربران در «هویت و ورود یکپارچه» تعیین می‌شود.</p>

      <SectionTitle>ماتریس دسترسی سطح × مدل</SectionTitle>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="text-muted">
                <th className="py-2 text-right font-fa-bold font-bold">سطح</th>
                {names.map((m) => <th key={m} className="px-2 py-2 font-mono text-[11px] font-normal" dir="ltr">{m}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id} className="border-t border-canvas">
                  <td className="py-2.5">{l.name}</td>
                  {names.map((m) => {
                    const on = !l.models.length || l.models.includes(m)
                    return (
                      <td key={m} className="px-2 text-center">
                        <input
                          type="checkbox"
                          className="size-4 accent-teal"
                          aria-label={`${l.name} · ${m}`}
                          checked={on}
                          disabled={!writable || action.busy}
                          onChange={() => {
                            const base = l.models.length ? l.models : names
                            void action.run(() => governance.levels.save({ ...l, models: on ? base.filter((x) => x !== m) : [...base, m] }), 'دسترسی سطح به‌روز شد.')
                          }}
                        />
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {hasAnyRole(roles, gatewayRoles) && <TeamMatrix models={names} />}

      <Dialog open={!!editing} title={editing?.id ? `ویرایش سطح «${editing.name}»` : 'سطح جدید'} onClose={() => setEditing(null)}>
        {editing && <LevelDialog key={editing.id || 'new'} level={editing} models={names} onClose={() => setEditing(null)} />}
      </Dialog>
    </>
  )
}
