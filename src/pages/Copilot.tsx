import { useEffect, useRef, useState } from 'react'
import { Alert, Badge, Button, Card, Dialog, PageHeader } from '@/components/ui'
import { SeverityBadge } from '@/components/gov'
import { n, relativeTime } from '@/lib/format'
import { useAction, useGateway, useGovData, useWritable } from '@/lib/gateway'
import type { CopilotMessage, KnowledgeSource, Policy, PolicyDraft } from '@/lib/gov-types'
import { PolicyEditor, SimulationPanel, actionLabel, conditionText, scopeText, useScopeOptions } from './policies/PolicyParts'

type Turn = CopilotMessage & { draft?: PolicyDraft }

const suggestions = [
  'خلاصه وضعیت ریسک ۳۰ روز اخیر را بگو.',
  'چرا آخرین درخواست مسدودشده رد شد؟',
  'یک سیاست بنویس که بحث درباره بودجه محرمانه برای کارشناسان مسدود شود.',
  'کدام تیم بیشترین بدهی ریسک را دارد و چه پیشنهادی داری؟',
]

const kindLabel: Record<KnowledgeSource['kind'], string> = { events: 'رویدادها', policies: 'سیاست‌ها', logs: 'لاگ مصرف', documents: 'اسناد', finance: 'مالی' }

function DraftCard({ draft, onUse }: { draft: PolicyDraft; onUse: () => void }) {
  const opts = useScopeOptions()
  const writable = useWritable()
  return (
    <div className="flex w-full max-w-[85%] flex-col gap-3 rounded-[12px] border border-teal bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-fa-bold text-[14px] font-bold">پیش‌نویس سیاست: {draft.name}</span>
        <SeverityBadge s={draft.severity} />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
        <dt className="text-muted">دامنه</dt><dd>{scopeText(draft.scope, opts)}</dd>
        <dt className="text-muted">شرط</dt><dd>{conditionText(draft.condition, opts)}</dd>
        <dt className="text-muted">اقدام</dt><dd>{actionLabel[draft.action]}</dd>
      </dl>
      {writable ? (
        <div><Button size="sm" onClick={onUse}>بازبینی، ذخیره و شبیه‌سازی</Button></div>
      ) : (
        <p className="text-[12px] text-muted">ذخیره سیاست فقط برای مالک سازمان و مسئول ریسک ممکن است.</p>
      )}
    </div>
  )
}

function Sources() {
  const { governance } = useGateway()
  const sources = useGovData((g) => g.knowledge.list())
  const action = useAction()
  const writable = useWritable()
  return (
    <Card title="منابع دانش" subtitle="دستیار فقط از منابع فعال پاسخ می‌دهد و به دسترسی نقش شما محدود است.">
      {sources.error && <Alert>{sources.error}</Alert>}
      {action.error && <Alert>{action.error}</Alert>}
      <ul className="flex flex-col divide-y divide-canvas">
        {(sources.data ?? []).map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-[13px]">{s.name}</span>
              <span className="text-[11px] text-muted">{kindLabel[s.kind]} · {n(s.items)} مورد{s.updatedAt ? ` · ${relativeTime(s.updatedAt)}` : ''}</span>
            </div>
            <input type="checkbox" role="switch" aria-label={s.name} className="size-4 accent-teal" checked={s.enabled} disabled={!writable || action.busy} onChange={(e) => void action.run(() => governance.knowledge.save({ ...s, enabled: e.target.checked }))} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

export default function Copilot() {
  const { governance } = useGateway()
  const [turns, setTurns] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<PolicyDraft | null>(null)
  const [simulating, setSimulating] = useState<Policy | null>(null)
  const publish = useAction()
  const abortRef = useRef<AbortController | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [turns])
  useEffect(() => () => abortRef.current?.abort(), [governance])

  function patchLast(fn: (t: Turn) => Turn) {
    setTurns((t) => {
      const c = [...t]
      c[c.length - 1] = fn(c[c.length - 1])
      return c
    })
  }

  async function send(text = input) {
    const q = text.trim()
    if (!q || streaming) return
    setError(null)
    const history: Turn[] = [...turns, { role: 'user', content: q }]
    setTurns([...history, { role: 'assistant', content: '' }])
    setInput('')
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await governance.copilot(
        history.map(({ role, content }) => ({ role, content })),
        (d) => patchLast((t) => ({ ...t, content: t.content + d })),
        (draft) => patchLast((t) => ({ ...t, draft })),
        controller.signal,
      )
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setError((e as Error).message)
        setTurns((t) => (t[t.length - 1]?.content ? t : t.slice(0, -1)))
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  return (
    <>
      <PageHeader title="دستیار هوش مصنوعی" subtitle="از لاگ‌ها و داده‌های حکمرانی بپرسید، دلیل تصمیم‌ها را بخواهید یا سیاست جدید را با گفتگو بسازید." />
      <div className="grid grid-cols-1 gap-[14px] xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="flex min-h-[560px] flex-col gap-3 rounded-[12px] bg-white p-5">
          <div ref={listRef} className="flex flex-1 flex-col gap-3 overflow-y-auto py-2" aria-live="polite">
            {!turns.length && (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
                <p className="font-fa-bold text-[18px] font-bold">از کجا شروع کنیم؟</p>
                <div className="grid max-w-[640px] grid-cols-1 gap-2 sm:grid-cols-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)} className="rounded-[12px] border border-line p-3 text-right text-[13px] hover:border-teal hover:bg-mint">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={`flex flex-col gap-2 ${t.role === 'user' ? 'items-start' : 'items-end'}`}>
                <div className={`max-w-[85%] whitespace-pre-wrap rounded-[12px] px-4 py-3 text-[14px] leading-7 ${t.role === 'user' ? 'bg-teal text-white' : 'bg-canvas text-ink'}`} dir="auto">
                  {t.content || (streaming && i === turns.length - 1 ? <span className="text-muted">در حال تحلیل داده‌ها…</span> : null)}
                </div>
                {t.draft && <DraftCard draft={t.draft} onUse={() => setEditing(t.draft!)} />}
              </div>
            ))}
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-col gap-2 border-t border-canvas pt-3">
            <label htmlFor="cp-input" className="sr-only">پیام</label>
            <textarea
              id="cp-input"
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send()
                }
              }}
              placeholder="مثلاً: هفته گذشته چند درخواست از واحد مالی به تأیید مدیر نیاز داشت؟"
              className="w-full resize-y rounded-[12px] bg-canvas p-4 text-[14px] placeholder:text-muted focus:outline-2 focus:outline-teal"
            />
            <div className="flex flex-wrap items-center gap-2">
              {streaming ? <Button variant="secondary" onClick={() => abortRef.current?.abort()}>توقف</Button> : <Button onClick={() => void send()} disabled={!input.trim()}>ارسال</Button>}
              {turns.length > 0 && !streaming && <Button variant="ghost" onClick={() => setTurns([])}>گفتگوی جدید</Button>}
              <span className="text-[12px] text-muted">پاسخ‌ها از داده‌های در دسترس نقش شما ساخته می‌شوند و پرسش‌ها در ردپای حسابرسی ثبت می‌شوند.</span>
            </div>
          </div>
        </section>
        <div className="flex flex-col gap-[14px]">
          <Sources />
          <Card title="قابلیت‌ها">
            <ul className="flex flex-col gap-2 text-[13px] text-muted">
              <li><Badge tone="ok">پرسش از داده</Badge> روندها، تیم‌ها، هزینه و ریسک</li>
              <li><Badge tone="warn">توضیح تصمیم</Badge> دلیل مسدود یا تأیید یک رویداد</li>
              <li><Badge tone="neutral">ساخت سیاست</Badge> پیش‌نویس، شبیه‌سازی و ارسال برای انتشار</li>
            </ul>
          </Card>
        </div>
      </div>

      <Dialog open={!!editing} title="بازبینی پیش‌نویس سیاست" onClose={() => setEditing(null)}>
        {editing && <PolicyEditor initial={editing} onCancel={() => setEditing(null)} onSaved={(p) => { setEditing(null); setSimulating(p) }} />}
      </Dialog>
      <Dialog open={!!simulating} title={`شبیه‌سازی «${simulating?.name ?? ''}»`} onClose={() => setSimulating(null)}>
        {simulating && (
          <div className="flex flex-col gap-4">
            <SimulationPanel policyId={simulating.id} />
            {publish.error && <Alert>{publish.error}</Alert>}
            {publish.notice ? (
              <Alert tone="ok">{publish.notice}</Alert>
            ) : (
              <div className="flex flex-wrap items-center gap-2 border-t border-canvas pt-4">
                <Button disabled={publish.busy} onClick={() => void publish.run(() => governance.publishPolicy(simulating.id), 'برای تأیید نفر دوم ارسال شد. پس از تأیید، سیاست منتشر می‌شود.')}>درخواست انتشار</Button>
                <a href="#/policies" className="text-[13px] text-teal hover:underline">مشاهده در سیاست‌ها</a>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  )
}
