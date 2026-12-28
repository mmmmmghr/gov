import { useState } from 'react'
import { Alert, Button, DataTable, Dialog, Field, FormActions, Grid2, ModelPicker, Notices, SecretReveal, Select, Toolbar } from '@/components/ui'
import { money, n, numOrNull, roleLabel } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { User } from '@/lib/types'

const roles = ['internal_user', 'internal_user_viewer', 'proxy_admin_viewer', 'proxy_admin']

export default function Users({ modelNames }: { modelNames: string[] }) {
  const { gateway, prefs } = useGateway()
  const users = useGatewayData((g) => g.users())
  const teams = useGatewayData((g) => g.teams())
  const action = useAction()
  const [mode, setMode] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<User | null>(null)
  const [form, setForm] = useState({ email: '', role: 'internal_user', budget: '', teamId: '', models: [] as string[] })
  const [secret, setSecret] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const teamAlias = (id: string) => teams.data?.find((t) => t.id === id)?.alias ?? id
  const q = query.trim().toLowerCase()
  const rows = (users.data?.users ?? []).filter((u) => !q || u.email?.toLowerCase().includes(q) || u.id.toLowerCase().includes(q))

  function close() {
    setMode(null)
    setSecret(null)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (mode === 'create') {
      if (!form.email.includes('@')) return action.setError('ایمیل معتبر وارد کنید.')
      const r = await action.run(() => gateway.createUser({ email: form.email.trim(), role: form.role, maxBudget: numOrNull(form.budget), teamId: form.teamId || null, models: form.models }), 'کاربر ساخته شد.')
      if (r.ok) (r.value ? setSecret(r.value) : close())
    } else if (editing) {
      const r = await action.run(() => gateway.updateUser(editing.id, { role: form.role, maxBudget: numOrNull(form.budget) }), 'کاربر به‌روزرسانی شد.')
      if (r.ok) close()
    }
  }

  return (
    <>
      <Toolbar>
        <input type="search" aria-label="جستجوی کاربر" placeholder="جستجوی ایمیل یا شناسه" value={query} onChange={(e) => setQuery(e.target.value)} className="h-10 w-64 rounded-[10px] border border-line bg-white px-3 text-[13px] focus:border-teal focus:outline-none" />
        <Button
          onClick={() => {
            action.setError(null)
            setForm({ email: '', role: 'internal_user', budget: '', teamId: '', models: [] })
            setMode('create')
          }}
        >
          کاربر جدید
        </Button>
      </Toolbar>
      {users.error && <Alert>{users.error}</Alert>}
      {!mode && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<User>
        loading={users.loading}
        rows={rows}
        rowKey={(u) => u.id}
        empty="کاربری یافت نشد."
        columns={[
          {
            key: 'e',
            header: 'کاربر',
            render: (u) => (
              <div className="flex flex-col" dir="ltr" style={{ textAlign: 'right' }}>
                <span>{u.email ?? '—'}</span>
                <span className="text-[12px] text-muted">{u.id}</span>
              </div>
            ),
          },
          { key: 'r', header: 'نقش', render: (u) => roleLabel[u.role] ?? u.role },
          { key: 't', header: 'تیم‌ها', render: (u) => (u.teams.length ? u.teams.map(teamAlias).join('، ') : '—') },
          { key: 's', header: 'هزینه / سقف', render: (u) => `${money(u.spend, prefs.rate)} / ${u.maxBudget === null ? 'نامحدود' : money(u.maxBudget, prefs.rate)}` },
          { key: 'k', header: 'کلیدها', render: (u) => n(u.keyCount) },
          {
            key: 'x',
            header: '',
            render: (u) => (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    action.setError(null)
                    setEditing(u)
                    setForm({ email: u.email ?? '', role: u.role, budget: u.maxBudget?.toString() ?? '', teamId: '', models: u.models })
                    setMode('edit')
                  }}
                >
                  ویرایش
                </Button>
                <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`کاربر «${u.email ?? u.id}» حذف شود؟`, () => gateway.deleteUser(u.id), 'کاربر حذف شد.')}>
                  حذف
                </Button>
              </div>
            ),
          },
        ]}
      />
      {users.data && users.data.total > rows.length && !q && <p className="text-[12px] text-muted">نمایش {n(rows.length)} از {n(users.data.total)} کاربر.</p>}

      <Dialog open={mode !== null} title={secret ? 'کلید کاربر' : mode === 'create' ? 'کاربر جدید' : `ویرایش ${editing?.email ?? editing?.id ?? ''}`} onClose={close}>
        {secret ? (
          <SecretReveal secret={secret} onClose={close} />
        ) : (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            {mode === 'create' && <Field label="ایمیل" type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="user@example.ir" />}
            <Grid2>
              <Select label="نقش" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {roles.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
              </Select>
              <Field label="سقف بودجه شخصی (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
            </Grid2>
            {mode === 'create' && (
              <>
                <Select label="عضویت در تیم" value={form.teamId} onChange={(e) => setForm({ ...form, teamId: e.target.value })}>
                  <option value="">بدون تیم</option>
                  {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.alias}</option>)}
                </Select>
                <ModelPicker options={modelNames} value={form.models} onChange={(m) => setForm({ ...form, models: m })} />
              </>
            )}
            {action.error && <Alert>{action.error}</Alert>}
            <FormActions busy={action.busy} submitLabel={mode === 'create' ? 'ساخت کاربر' : 'ذخیره تغییرات'} onCancel={close} />
          </form>
        )}
      </Dialog>
    </>
  )
}
