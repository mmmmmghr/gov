import { useState } from 'react'
import { Alert, Badge, Button, Card, Check, DataTable, Dialog, Field, FormActions, Grid2, ModelPicker, Notices, PageHeader, SectionTitle, Select, TextArea, Toolbar } from '@/components/ui'
import { n } from '@/lib/format'
import { useAction, useGateway, useGovData, useModelNames, useWritable } from '@/lib/gateway'
import type { Recipe, RoutingRule } from '@/lib/gov-types'

const condLabel: Record<RoutingRule['condition'], string> = { sensitivity: 'حساسیت داده', task: 'نوع کار', budget: 'مصرف بودجه تیم بیش از (٪)', team: 'تیم', score: 'امتیاز ریسک بیش از' }
const sensitivity: Record<string, string> = { internal: 'داخلی', confidential: 'محرمانه', secret: 'سری', top_secret: 'به‌کلی سری' }
const tasks: Record<string, string> = { code: 'کدنویسی', summarize: 'خلاصه‌سازی', translate: 'ترجمه', analysis: 'تحلیل داده', writing: 'نگارش', contract_review: 'بررسی قرارداد' }
const splitLabel: Record<Recipe['split'], string> = { none: 'بدون شکستن؛ کل پرامپت به همه مدل‌ها', by_subtask: 'شکستن به زیرکارها', by_sensitivity: 'جداسازی بخش‌های حساس', by_language: 'تفکیک بر اساس زبان' }
const mergeLabel: Record<Recipe['merge'], string> = { synthesize: 'ترکیب و جمع‌بندی', vote: 'رأی‌گیری', concat: 'کنار هم گذاشتن', best: 'انتخاب بهترین پاسخ' }

function valueText(r: RoutingRule, teams: { id: string; name: string }[]) {
  if (r.condition === 'sensitivity') return `${sensitivity[r.value] ?? r.value} و بالاتر`
  if (r.condition === 'task') return tasks[r.value] ?? r.value
  if (r.condition === 'team') return teams.find((t) => t.id === r.value)?.name ?? r.value
  return n(Number(r.value))
}

function RuleForm({ initial, models, teams, onClose }: { initial: RoutingRule; models: string[]; teams: { id: string; name: string }[]; onClose: () => void }) {
  const { governance } = useGateway()
  const action = useAction()
  const [f, setF] = useState(initial)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim() || !f.value || !f.target) return action.setError('همه فیلدها را کامل کنید.')
    const r = await action.run(() => governance.routingRules.save({ ...f, name: f.name.trim() }), 'قاعده ذخیره شد.')
    if (r.ok) onClose()
  }
  const valueField =
    f.condition === 'sensitivity' ? (
      <Select label="حداقل حساسیت" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })}>
        <option value="">انتخاب کنید</option>
        {Object.entries(sensitivity).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
    ) : f.condition === 'task' ? (
      <Select label="نوع کار" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })}>
        <option value="">انتخاب کنید</option>
        {Object.entries(tasks).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
    ) : f.condition === 'team' ? (
      <Select label="تیم" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })}>
        <option value="">انتخاب کنید</option>
        {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </Select>
    ) : (
      <Field label="مقدار" type="number" min={0} max={100} dir="ltr" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} />
    )
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <Field label="نام قاعده" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <Grid2>
        <Select label="شرط" value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value as RoutingRule['condition'], value: '' })}>
          {Object.entries(condLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        {valueField}
      </Grid2>
      <Grid2>
        <Select label="مدل مقصد" dir="ltr" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}>
          <option value="">انتخاب کنید</option>
          {models.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <Field label="اولویت (کمتر = زودتر)" type="number" min={1} dir="ltr" value={f.priority} onChange={(e) => setF({ ...f, priority: Number(e.target.value) })} />
      </Grid2>
      <Check label="فعال" checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
      {action.error && <Alert>{action.error}</Alert>}
      <FormActions busy={action.busy} submitLabel="ذخیره قاعده" onCancel={onClose} />
    </form>
  )
}

function RecipeForm({ initial, models, onClose }: { initial: Recipe; models: string[]; onClose: () => void }) {
  const { governance } = useGateway()
  const action = useAction()
  const [f, setF] = useState(initial)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f.name.trim() || !f.models.length || !f.mergeModel) return action.setError('نام، مدل‌ها و مدل ادغام الزامی است.')
    const r = await action.run(() => governance.recipes.save({ ...f, name: f.name.trim() }), 'دستورالعمل ذخیره شد.')
    if (r.ok) onClose()
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <Field label="نام دستورالعمل" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <TextArea label="شرح" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} />
      <Grid2>
        <Select label="فعال‌سازی" value={f.trigger} onChange={(e) => setF({ ...f, trigger: e.target.value })}>
          <option value="manual">انتخاب دستی کاربر در چت</option>
          {Object.entries(tasks).map(([k, v]) => <option key={k} value={k}>خودکار: {v}</option>)}
          <option value="sensitivity:confidential">خودکار: داده محرمانه</option>
        </Select>
        <Select label="شکستن پرامپت" value={f.split} onChange={(e) => setF({ ...f, split: e.target.value as Recipe['split'] })}>
          {Object.entries(splitLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </Grid2>
      <ModelPicker options={models} value={f.models} onChange={(m) => setF({ ...f, models: m })} />
      <Grid2>
        <Select label="روش ادغام" value={f.merge} onChange={(e) => setF({ ...f, merge: e.target.value as Recipe['merge'] })}>
          {Object.entries(mergeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select label="مدل ادغام‌کننده" dir="ltr" value={f.mergeModel} onChange={(e) => setF({ ...f, mergeModel: e.target.value })}>
          <option value="">انتخاب کنید</option>
          {models.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
      </Grid2>
      <Check label="فعال" checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
      {action.error && <Alert>{action.error}</Alert>}
      <FormActions busy={action.busy} submitLabel="ذخیره دستورالعمل" onCancel={onClose} />
    </form>
  )
}

function Flow({ r }: { r: Recipe }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12px]">
      <span className="rounded-full bg-canvas px-3 py-1.5">پرامپت</span>
      <span className="text-muted" aria-hidden>←</span>
      <span className="rounded-full bg-[#fdf1e1] px-3 py-1.5 text-warn">{splitLabel[r.split].split('؛')[0]}</span>
      <span className="text-muted" aria-hidden>←</span>
      <span className="flex flex-wrap gap-1">{r.models.map((m) => <span key={m} dir="ltr" className="rounded-full bg-mint px-3 py-1.5 text-teal">{m}</span>)}</span>
      <span className="text-muted" aria-hidden>←</span>
      <span className="rounded-full bg-nav px-3 py-1.5 text-white">{mergeLabel[r.merge]} · <span dir="ltr">{r.mergeModel}</span></span>
    </div>
  )
}

export default function Routing() {
  const { governance } = useGateway()
  const rules = useGovData((g) => g.routingRules.list())
  const recipes = useGovData((g) => g.recipes.list())
  const teams = useGovData((g) => g.teams())
  const models = useModelNames()
  const action = useAction()
  const writable = useWritable()
  const [rule, setRule] = useState<RoutingRule | null>(null)
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const sorted = [...(rules.data ?? [])].sort((a, b) => a.priority - b.priority)
  const teamList = teams.data ?? []

  function move(r: RoutingRule, dir: -1 | 1) {
    const i = sorted.indexOf(r)
    const other = sorted[i + dir]
    if (!other) return
    void action.run(async () => {
      await governance.routingRules.save({ ...r, priority: other.priority })
      await governance.routingRules.save({ ...other, priority: r.priority })
    })
  }

  return (
    <>
      <PageHeader title="مسیریابی و ارکستریشن" subtitle="تعیین کنید هر پرامپت بر اساس حساسیت، نوع کار و بودجه به کدام مدل برود و کارهای پیچیده چگونه بین چند مدل شکسته و ادغام شوند." />
      <Notices error={rule || recipe ? null : action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />

      <SectionTitle actions={writable && <Button onClick={() => { action.setError(null); setRule({ id: '', name: '', priority: sorted.length + 1, condition: 'sensitivity', value: '', target: '', enabled: true }) }}>قاعده جدید</Button>}>قواعد مسیریابی</SectionTitle>
      {rules.error && <Alert>{rules.error}</Alert>}
      <DataTable<RoutingRule>
        loading={rules.loading}
        rows={sorted}
        rowKey={(r) => r.id}
        empty="قاعده‌ای تعریف نشده است؛ مدل انتخابی کاربر استفاده می‌شود."
        columns={[
          { key: 'p', header: 'اولویت', render: (r) => n(r.priority) },
          { key: 'n', header: 'قاعده', render: (r) => <span className="font-fa-bold font-bold">{r.name}</span> },
          { key: 'c', header: 'اگر', render: (r) => <span className="text-[12px]">{condLabel[r.condition]}: {valueText(r, teamList)}</span> },
          { key: 't', header: 'آنگاه مدل', render: (r) => <span dir="ltr">{r.target}</span> },
          { key: 'e', header: 'وضعیت', render: (r) => <Badge tone={r.enabled ? 'ok' : 'neutral'}>{r.enabled ? 'فعال' : 'غیرفعال'}</Badge> },
          {
            key: 'x',
            header: '',
            render: (r) =>
              writable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" aria-label="بالاتر" disabled={action.busy || sorted[0] === r} onClick={() => move(r, -1)}>↑</Button>
                  <Button size="sm" variant="ghost" aria-label="پایین‌تر" disabled={action.busy || sorted[sorted.length - 1] === r} onClick={() => move(r, 1)}>↓</Button>
                  <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setRule(r) }}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`قاعده «${r.name}» حذف شود؟`, () => governance.routingRules.remove(r.id), 'قاعده حذف شد.')}>حذف</Button>
                </div>
              ),
          },
        ]}
      />
      <p className="text-[12px] text-muted">قواعد به‌ترتیب اولویت بررسی می‌شوند و اولین قاعده منطبق اعمال می‌شود. مدل مقصد باید برای سطح و تیم فرد مجاز باشد؛ در غیر این صورت قاعده بعدی بررسی می‌شود. مسیرهای جایگزین هنگام خطا در «پیکربندی درگاه» تنظیم می‌شوند.</p>

      <SectionTitle actions={writable && <Button onClick={() => { action.setError(null); setRecipe({ id: '', name: '', description: '', trigger: 'manual', split: 'by_subtask', models: [], merge: 'synthesize', mergeModel: '', enabled: true }) }}>دستورالعمل جدید</Button>}>دستورالعمل‌های ارکستریشن</SectionTitle>
      {recipes.error && <Alert>{recipes.error}</Alert>}
      <div className="grid grid-cols-1 gap-[14px] lg:grid-cols-2">
        {(recipes.data ?? []).map((r) => (
          <Card
            key={r.id}
            title={r.name}
            subtitle={r.trigger === 'manual' ? 'انتخاب دستی کاربر' : `فعال‌سازی خودکار: ${tasks[r.trigger] ?? (r.trigger.startsWith('sensitivity') ? 'داده محرمانه' : r.trigger)}`}
            actions={<Badge tone={r.enabled ? 'ok' : 'neutral'}>{r.enabled ? 'فعال' : 'غیرفعال'}</Badge>}
          >
            <p className="text-[13px] text-muted">{r.description}</p>
            <Flow r={r} />
            {writable && (
              <Toolbar>
                <span />
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setRecipe(r) }}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun(`دستورالعمل «${r.name}» حذف شود؟`, () => governance.recipes.remove(r.id), 'دستورالعمل حذف شد.')}>حذف</Button>
                </div>
              </Toolbar>
            )}
          </Card>
        ))}
        {!recipes.loading && !recipes.data?.length && <p className="rounded-[12px] bg-white p-6 text-center text-[13px] text-muted">دستورالعملی تعریف نشده است.</p>}
      </div>
      <p className="text-[12px] text-muted">در ارکستریشن، دروازه‌بان هر زیرکار را جداگانه ارزیابی می‌کند؛ بخش‌های حساس فقط به مدل‌های مجاز برای آن حساسیت می‌روند. کاربر مراحل «برنامه، زیرکار و ادغام» را در چت می‌بیند.</p>

      <Dialog open={!!rule} title={rule?.id ? 'ویرایش قاعده' : 'قاعده مسیریابی جدید'} onClose={() => setRule(null)}>
        {rule && <RuleForm key={rule.id || 'new'} initial={rule} models={models} teams={teamList} onClose={() => setRule(null)} />}
      </Dialog>
      <Dialog open={!!recipe} title={recipe?.id ? 'ویرایش دستورالعمل' : 'دستورالعمل جدید'} onClose={() => setRecipe(null)}>
        {recipe && <RecipeForm key={recipe.id || 'new'} initial={recipe} models={models} onClose={() => setRecipe(null)} />}
      </Dialog>
    </>
  )
}
