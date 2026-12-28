import { useState } from 'react'
import { Alert, Badge, Button, DataTable, Dialog, Field, FormActions, ModelPicker, Notices, Toolbar } from '@/components/ui'
import { money, n, numOrNull } from '@/lib/format'
import { useAction, useGateway, useGatewayData } from '@/lib/gateway'
import type { Customer, Organization } from '@/lib/types'

export function Organizations({ modelNames }: { modelNames: string[] }) {
  const { gateway, prefs } = useGateway()
  const orgs = useGatewayData((g) => g.organizations())
  const action = useAction()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ alias: '', budget: '', models: [] as string[] })

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">سازمان‌ها چند تیم را زیر یک بودجه و فهرست مدل مشترک گروه‌بندی می‌کنند.</p>
        <Button onClick={() => { action.setError(null); setForm({ alias: '', budget: '', models: [] }); setOpen(true) }}>سازمان جدید</Button>
      </Toolbar>
      {orgs.error && <Alert>{orgs.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Organization>
        loading={orgs.loading}
        rows={orgs.data}
        rowKey={(o) => o.id}
        empty="سازمانی تعریف نشده است."
        columns={[
          { key: 'a', header: 'سازمان', render: (o) => o.alias },
          { key: 't', header: 'تیم‌ها', render: (o) => n(o.teams) },
          { key: 'm', header: 'اعضا', render: (o) => n(o.members) },
          { key: 'mo', header: 'مدل‌ها', render: (o) => (o.models.length ? <span dir="ltr">{o.models.join(', ')}</span> : 'همه مدل‌ها') },
          { key: 's', header: 'هزینه / بودجه', render: (o) => `${money(o.spend, prefs.rate)} / ${o.maxBudget === null ? 'نامحدود' : money(o.maxBudget, prefs.rate)}` },
          {
            key: 'x',
            header: '',
            render: (o) => (
              <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`سازمان «${o.alias}» حذف شود؟`, () => gateway.deleteOrganization(o.id), 'سازمان حذف شد.')}>
                حذف
              </Button>
            ),
          },
        ]}
      />
      <Dialog open={open} title="سازمان جدید" onClose={() => setOpen(false)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.alias.trim()) return action.setError('نام سازمان را وارد کنید.')
            void action.run(() => gateway.createOrganization({ alias: form.alias.trim(), maxBudget: numOrNull(form.budget), models: form.models }), 'سازمان ساخته شد.').then((r) => r.ok && setOpen(false))
          }}
        >
          <Field label="نام سازمان" value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} />
          <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          <ModelPicker options={modelNames} value={form.models} onChange={(m) => setForm({ ...form, models: m })} />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ساخت سازمان" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}

export function Customers() {
  const { gateway, prefs } = useGateway()
  const customers = useGatewayData((g) => g.customers())
  const action = useAction()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ id: '', alias: '', budget: '' })

  return (
    <>
      <Toolbar>
        <p className="text-[13px] text-muted">مشتریان نهایی، کاربران برنامه‌های شما هستند که با پارامتر <code dir="ltr">user</code> در درخواست شناسایی می‌شوند.</p>
        <Button onClick={() => { action.setError(null); setForm({ id: '', alias: '', budget: '' }); setOpen(true) }}>مشتری جدید</Button>
      </Toolbar>
      {customers.error && <Alert>{customers.error}</Alert>}
      {!open && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Customer>
        loading={customers.loading}
        rows={customers.data}
        rowKey={(c) => c.id}
        empty="مشتری نهایی ثبت نشده است."
        columns={[
          { key: 'i', header: 'شناسه', render: (c) => <span dir="ltr">{c.id}</span> },
          { key: 'a', header: 'نام', render: (c) => c.alias ?? '—' },
          { key: 's', header: 'هزینه / سقف', render: (c) => `${money(c.spend, prefs.rate)} / ${c.maxBudget === null ? 'نامحدود' : money(c.maxBudget, prefs.rate)}` },
          { key: 'st', header: 'وضعیت', render: (c) => (c.blocked ? <Badge tone="danger">مسدود</Badge> : <Badge tone="ok">فعال</Badge>) },
          {
            key: 'x',
            header: '',
            render: (c) => (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" disabled={action.busy} onClick={() => action.run(() => gateway.setCustomerBlocked(c.id, !c.blocked), c.blocked ? 'مشتری فعال شد.' : 'مشتری مسدود شد.')}>
                  {c.blocked ? 'رفع مسدودی' : 'مسدودسازی'}
                </Button>
                <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`مشتری «${c.alias ?? c.id}» حذف شود؟`, () => gateway.deleteCustomer(c.id), 'مشتری حذف شد.')}>
                  حذف
                </Button>
              </div>
            ),
          },
        ]}
      />
      <Dialog open={open} title="مشتری نهایی جدید" onClose={() => setOpen(false)}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!form.id.trim()) return action.setError('شناسه مشتری را وارد کنید.')
            void action.run(() => gateway.createCustomer({ id: form.id.trim(), alias: form.alias.trim() || null, maxBudget: numOrNull(form.budget) }), 'مشتری ثبت شد.').then((r) => r.ok && setOpen(false))
          }}
        >
          <Field label="شناسه (مقدار user در درخواست)" dir="ltr" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} />
          <Field label="نام نمایشی" value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} />
          <Field label="سقف بودجه (دلار)" type="number" min={0} step="any" dir="ltr" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          {action.error && <Alert>{action.error}</Alert>}
          <FormActions busy={action.busy} submitLabel="ثبت مشتری" onCancel={() => setOpen(false)} />
        </form>
      </Dialog>
    </>
  )
}
