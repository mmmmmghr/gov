import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, Field, FormActions, Grid2, ModelPicker, Notices, SecretReveal, Select, Toolbar } from '@/components/ui'
import { dateTime, money, n, numOrNull } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { ApiKey } from '@/lib/types'

type Form = { alias: string; teamId: string; budget: string; expiry: string; tpm: string; rpm: string; models: string[] }
const emptyForm: Form = { alias: '', teamId: '', budget: '', expiry: '', tpm: '', rpm: '', models: [] }

const filterCls = 'h-10 rounded-[10px] border border-line bg-white px-3 text-[13px] focus:border-teal focus:outline-none'

export default function Keys({ modelNames }: { modelNames: string[] }) {
  const { gateway, prefs } = useGateway()
  const keys = useGatewayData((g) => g.keys())
  const teams = useGatewayData((g) => g.teams())
  const action = useAction()
  const [mode, setMode] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<ApiKey | null>(null)
  const [form, setForm] = useState<Form>(emptyForm)
  const [secret, setSecret] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [teamFilter, setTeamFilter] = useState('')

  const teamAlias = (id: string | null) => (id ? (teams.data?.find((t) => t.id === id)?.alias ?? id) : '—')
  const q = query.trim().toLowerCase()
  const rows = (keys.data ?? []).filter((k) => (!teamFilter || k.teamId === teamFilter) && (!q || [k.alias, k.display, k.userId].some((v) => v?.toLowerCase().includes(q))))

  function openCreate() {
    action.setError(null)
    setSecret(null)
    setForm(emptyForm)
    setEditing(null)
    setMode('create')
  }

  function openEdit(k: ApiKey) {
    action.setError(null)
    setSecret(null)
    setEditing(k)
    setForm({ alias: k.alias ?? '', teamId: k.teamId ?? '', budget: k.maxBudget?.toString() ?? '', expiry: '', tpm: k.tpm?.toString() ?? '', rpm: k.rpm?.toString() ?? '', models: k.models })
    setMode('edit')
  }

  function close() {
    setMode(null)
    setSecret(null)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'create') {
      const r = await action.run(() =>
        gateway.createKey({ alias: form.alias.trim(), teamId: form.teamId || null, maxBudget: numOrNull(form.budget), duration: form.expiry || null, models: form.models, tpm: numOrNull(form.tpm), rpm: numOrNull(form.rpm) }),
      )
      if (r.ok) setSecret(r.value)
    } else if (editing) {
      const r = await action.run(
        () => gateway.updateKey(editing.token, { alias: form.alias.trim() || null, teamId: form.teamId || null, maxBudget: numOrNull(form.budget), models: form.models, tpm: numOrNull(form.tpm), rpm: numOrNull(form.rpm) }),
        'کلید به‌روزرسانی شد.',
      )
      if (r.ok) close()
    }
  }

  async function regenerate(k: ApiKey) {
    if (!window.confirm(`کلید «${k.alias ?? k.display}» بازتولید شود؟ کلید فعلی بلافاصله از کار می‌افتد.`)) return
    const r = await action.run(() => gateway.regenerateKey(k.token))
    if (r.ok) {
      setEditing(k)
      setSecret(r.value)
      setMode('edit')
    }
  }

  return (
    <>
      <Toolbar>
        <div className="flex flex-wrap gap-2">
          <input type="search" aria-label="جستجوی کلید" placeholder="جستجوی نام یا کاربر" value={query} onChange={(e) => setQuery(e.target.value)} className={`${filterCls} w-56`} />
          <select aria-label="فیلتر تیم" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className={filterCls}>
            <option value="">همه تیم‌ها</option>
            {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.alias}</option>)}
          </select>
        </div>
        <Button onClick={openCreate}>صدور کلید API</Button>
      </Toolbar>
      {keys.error && <Alert>{keys.error}</Alert>}
      {!mode && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<ApiKey>
        loading={keys.loading}
        rows={rows}
        rowKey={(k) => k.token}
        empty="کلیدی یافت نشد."
        columns={[
          {
            key: 'a',
            header: 'نام کلید',
            render: (k) => (
              <div className="flex flex-col" dir="ltr" style={{ textAlign: 'right' }}>
                <span>{k.alias ?? '—'}</span>
                <span className="font-mono text-[12px] text-muted">{k.display}</span>
              </div>
            ),
          },
          { key: 't', header: 'تیم', render: (k) => teamAlias(k.teamId) },
          { key: 'mo', header: 'مدل‌ها', render: (k) => (k.models.length ? <span dir="ltr">{k.models.slice(0, 2).join(', ')}{k.models.length > 2 ? ` +${k.models.length - 2}` : ''}</span> : 'طبق تیم') },
          { key: 's', header: 'هزینه / سقف', render: (k) => `${money(k.spend, prefs.rate)} / ${k.maxBudget === null ? 'نامحدود' : money(k.maxBudget, prefs.rate)}` },
          { key: 'l', header: 'محدودیت نرخ', render: (k) => (k.rpm || k.tpm ? <span dir="ltr">{[k.rpm && `${n(k.rpm)} RPM`, k.tpm && `${n(k.tpm)} TPM`].filter(Boolean).join(' · ')}</span> : '—') },
          { key: 'e', header: 'انقضا', render: (k) => (k.expires ? dateTime(k.expires) : 'ندارد') },
          { key: 'st', header: 'وضعیت', render: (k) => (k.blocked ? <Badge tone="danger">مسدود</Badge> : <Badge tone="ok">فعال</Badge>) },
          {
            key: 'x',
            header: '',
            render: (k) => (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => openEdit(k)}>ویرایش</Button>
                <Button size="sm" variant="ghost" disabled={action.busy} onClick={() => regenerate(k)}>بازتولید</Button>
                <Button size="sm" variant="ghost" disabled={action.busy} onClick={() => action.run(() => gateway.setKeyBlocked(k.token, !k.blocked), k.blocked ? 'کلید فعال شد.' : 'کلید مسدود شد.')}>
                  {k.blocked ? 'رفع مسدودی' : 'مسدودسازی'}
                </Button>
                <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`کلید «${k.alias ?? k.display}» برای همیشه حذف شود؟`, () => gateway.deleteKey(k.token), 'کلید حذف شد.')}>
                  حذف
                </Button>
              </div>
            ),
          },
        ]}
      />

      <Dialog open={mode !== null} title={secret ? 'کلید API' : mode === 'create' ? 'صدور کلید API' : `ویرایش ${editing?.alias ?? editing?.display ?? ''}`} onClose={close}>
        {secret ? (
          <SecretReveal secret={secret} onClose={close} />
        ) : (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Field label="نام کلید" dir="ltr" value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="finance-reports" />
            <Select label="تیم" value={form.teamId} onChange={(e) => setForm({ ...form, teamId: e.target.value })}>
              <option value="">بدون تیم</option>
              {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.alias}</option>)}
            </Select>
            <Grid2>
              <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
              {mode === 'create' ? (
                <Select label="انقضا" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })}>
                  <option value="">بدون انقضا</option>
                  <option value="7d">۷ روز</option>
                  <option value="30d">۳۰ روز</option>
                  <option value="90d">۹۰ روز</option>
                  <option value="365d">یک سال</option>
                </Select>
              ) : (
                <div />
              )}
              <Field label="RPM" type="number" min={0} dir="ltr" value={form.rpm} onChange={(e) => setForm({ ...form, rpm: e.target.value })} />
              <Field label="TPM" type="number" min={0} dir="ltr" value={form.tpm} onChange={(e) => setForm({ ...form, tpm: e.target.value })} />
            </Grid2>
            <ModelPicker options={modelNames} value={form.models} onChange={(m) => setForm({ ...form, models: m })} />
            {action.error && <Alert>{action.error}</Alert>}
            <FormActions busy={action.busy} submitLabel={mode === 'create' ? 'صدور کلید' : 'ذخیره تغییرات'} busyLabel={mode === 'create' ? 'در حال صدور…' : 'در حال ذخیره…'} onCancel={close} />
          </form>
        )}
      </Dialog>
    </>
  )
}
