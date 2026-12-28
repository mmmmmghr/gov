import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, Field, FormActions, Grid2, ModelPicker, Notices, Select, Toolbar } from '@/components/ui'
import { money, n, numOrNull, roleLabel } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { Organization, Team, TeamMember } from '@/lib/types'

const durations = [
  { value: '', label: 'بدون بازنشانی' },
  { value: '1d', label: 'روزانه' },
  { value: '7d', label: 'هفتگی' },
  { value: '30d', label: 'ماهانه' },
]

type Form = { alias: string; budget: string; duration: string; tpm: string; rpm: string; org: string; models: string[] }
const emptyForm: Form = { alias: '', budget: '', duration: '30d', tpm: '', rpm: '', org: '', models: [] }

function TeamDetail({ team, modelNames, onClose }: { team: Team; modelNames: string[]; onClose: () => void }) {
  const { gateway } = useGateway()
  const members = useGatewayData((g) => g.teamMembers(team.id), [team.id])
  const action = useAction()
  const [form, setForm] = useState({ alias: team.alias, budget: team.maxBudget?.toString() ?? '', tpm: team.tpm?.toString() ?? '', rpm: team.rpm?.toString() ?? '', models: team.models })
  const [member, setMember] = useState({ email: '', role: 'user' })

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void action.run(
            () => gateway.updateTeam(team.id, { alias: form.alias.trim(), maxBudget: numOrNull(form.budget), tpm: numOrNull(form.tpm), rpm: numOrNull(form.rpm), models: form.models }),
            'تغییرات تیم ذخیره شد.',
          )
        }}
      >
        <h3 className="font-fa-bold text-[15px] font-bold">تنظیمات تیم</h3>
        <Field label="نام تیم" value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} />
        <Grid2>
          <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          <Field label="محدودیت درخواست در دقیقه (RPM)" type="number" min={0} dir="ltr" value={form.rpm} onChange={(e) => setForm({ ...form, rpm: e.target.value })} />
        </Grid2>
        <Field label="محدودیت توکن در دقیقه (TPM)" type="number" min={0} dir="ltr" value={form.tpm} onChange={(e) => setForm({ ...form, tpm: e.target.value })} />
        <ModelPicker options={modelNames} value={form.models} onChange={(m) => setForm({ ...form, models: m })} />
        <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
        <FormActions busy={action.busy} submitLabel="ذخیره تغییرات" onCancel={onClose} />
      </form>

      <div className="flex flex-col gap-3 border-t border-canvas pt-5">
        <h3 className="font-fa-bold text-[15px] font-bold">اعضای تیم</h3>
        {members.error && <Alert>{members.error}</Alert>}
        <ul className="flex flex-col divide-y divide-canvas rounded-[10px] border border-line">
          {(members.data ?? []).map((m: TeamMember) => (
            <li key={`${m.userId}-${m.email}`} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
              <span className="flex flex-col">
                <span dir="ltr" style={{ textAlign: 'right' }}>{m.email ?? m.userId}</span>
                <span className="text-[12px] text-muted">{roleLabel[m.role] ?? m.role}</span>
              </span>
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`«${m.email ?? m.userId}» از تیم حذف شود؟`, () => gateway.removeTeamMember(team.id, m).then(members.reload), 'عضو حذف شد.')}>
                حذف
              </Button>
            </li>
          ))}
          {members.loading && !members.data && <li className="px-3 py-3 text-[13px] text-muted">در حال بارگذاری…</li>}
          {members.data?.length === 0 && <li className="px-3 py-3 text-[13px] text-muted">عضوی ندارد.</li>}
        </ul>
        <form
          className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_150px_auto]"
          onSubmit={(e) => {
            e.preventDefault()
            const value = member.email.trim()
            if (!value) return
            const isEmail = value.includes('@')
            void action
              .run(() => gateway.addTeamMember(team.id, { email: isEmail ? value : null, userId: isEmail ? null : value, role: member.role }), 'عضو به تیم اضافه شد.')
              .then((r) => {
                if (!r.ok) return
                setMember({ email: '', role: 'user' })
                members.reload()
              })
          }}
        >
          <Field label="ایمیل یا شناسه کاربر" dir="ltr" value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} placeholder="user@example.ir" />
          <Select label="نقش" value={member.role} onChange={(e) => setMember({ ...member, role: e.target.value })}>
            <option value="user">عضو تیم</option>
            <option value="admin">مدیر تیم</option>
          </Select>
          <Button type="submit" variant="secondary" disabled={action.busy || !member.email.trim()}>
            افزودن عضو
          </Button>
        </form>
      </div>
    </div>
  )
}

export default function Teams({ modelNames }: { modelNames: string[] }) {
  const { gateway, prefs } = useGateway()
  const teams = useGatewayData((g) => g.teams())
  const orgs = useGatewayData<Organization[]>((g) => g.organizations().catch(() => []))
  const action = useAction()
  const [creating, setCreating] = useState(false)
  const [detail, setDetail] = useState<Team | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [query, setQuery] = useState('')

  const rows = (teams.data ?? []).filter((t) => !query.trim() || t.alias.toLowerCase().includes(query.trim().toLowerCase()) || t.id.includes(query.trim()))

  return (
    <>
      <Toolbar>
        <input type="search" aria-label="جستجوی تیم" placeholder="جستجوی تیم" value={query} onChange={(e) => setQuery(e.target.value)} className="h-10 w-64 rounded-[10px] border border-line bg-white px-3 text-[13px] focus:border-teal focus:outline-none" />
        <Button onClick={() => { action.setError(null); setForm(emptyForm); setCreating(true) }}>تیم جدید</Button>
      </Toolbar>
      {teams.error && <Alert>{teams.error}</Alert>}
      {!creating && !detail && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Team>
        loading={teams.loading}
        rows={rows}
        rowKey={(t) => t.id}
        empty="تیمی یافت نشد."
        columns={[
          { key: 'a', header: 'تیم', render: (t) => t.alias },
          { key: 'm', header: 'اعضا', render: (t) => n(t.members) },
          { key: 'mo', header: 'دسترسی به مدل', render: (t) => (t.models.length ? <span dir="ltr">{t.models.slice(0, 3).join(', ')}{t.models.length > 3 ? ` +${t.models.length - 3}` : ''}</span> : 'همه مدل‌ها') },
          { key: 'b', header: 'هزینه / بودجه', render: (t) => `${money(t.spend, prefs.rate)} / ${t.maxBudget === null ? 'نامحدود' : money(t.maxBudget, prefs.rate)}` },
          { key: 'l', header: 'محدودیت نرخ', render: (t) => (t.rpm || t.tpm ? <span dir="ltr">{[t.rpm && `${n(t.rpm)} RPM`, t.tpm && `${n(t.tpm)} TPM`].filter(Boolean).join(' · ')}</span> : '—') },
          { key: 's', header: 'وضعیت', render: (t) => (t.blocked ? <Badge tone="danger">مسدود</Badge> : <Badge tone="ok">فعال</Badge>) },
          {
            key: 'x',
            header: '',
            render: (t) => (
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setDetail(t)}>مدیریت</Button>
                <Button size="sm" variant="ghost" disabled={action.busy} onClick={() => action.run(() => gateway.setTeamBlocked(t.id, !t.blocked), t.blocked ? 'تیم فعال شد.' : 'تیم مسدود شد.')}>
                  {t.blocked ? 'رفع مسدودی' : 'مسدودسازی'}
                </Button>
                <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`تیم «${t.alias}» و کلیدهای آن حذف شوند؟`, () => gateway.deleteTeam(t.id), 'تیم حذف شد.')}>
                  حذف
                </Button>
              </div>
            ),
          },
        ]}
      />

      <Dialog open={!!detail} title={`مدیریت تیم ${detail?.alias ?? ''}`} onClose={() => setDetail(null)}>
        {detail && <TeamDetail key={detail.id} team={detail} modelNames={modelNames} onClose={() => setDetail(null)} />}
      </Dialog>

      <Dialog open={creating} title="تیم جدید" onClose={() => setCreating(false)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.alias.trim()) return action.setError('نام تیم را وارد کنید.')
            void action
              .run(
                () => gateway.createTeam({ alias: form.alias.trim(), maxBudget: numOrNull(form.budget), budgetDuration: form.duration || null, models: form.models, tpm: numOrNull(form.tpm), rpm: numOrNull(form.rpm), organizationId: form.org || null }),
                'تیم جدید ساخته شد.',
              )
              .then((r) => r.ok && setCreating(false))
          }}
        >
          <Field label="نام تیم" value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="مثلاً واحد مالی" />
          <Grid2>
            <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
            <Select label="بازنشانی بودجه" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })}>
              {durations.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </Select>
            <Field label="RPM" type="number" min={0} dir="ltr" value={form.rpm} onChange={(e) => setForm({ ...form, rpm: e.target.value })} />
            <Field label="TPM" type="number" min={0} dir="ltr" value={form.tpm} onChange={(e) => setForm({ ...form, tpm: e.target.value })} />
          </Grid2>
          {(orgs.data?.length ?? 0) > 0 && (
            <Select label="سازمان" value={form.org} onChange={(e) => setForm({ ...form, org: e.target.value })}>
              <option value="">بدون سازمان</option>
              {orgs.data!.map((o) => <option key={o.id} value={o.id}>{o.alias}</option>)}
            </Select>
          )}
          <ModelPicker options={modelNames} value={form.models} onChange={(m) => setForm({ ...form, models: m })} />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ساخت تیم" busyLabel="در حال ساخت…" onCancel={() => setCreating(false)} />
        </form>
      </Dialog>
    </>
  )
}
