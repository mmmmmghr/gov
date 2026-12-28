import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Field, Grid2, PageHeader, Select, Tabs, TextArea } from '@/components/ui'
import { money, n, numOrNull } from '@/lib/format'
import { useGateway, useGatewayData } from '@/lib/gateway'
import type { ChatMessage, ModelEntry, RerankHit } from '@/lib/types'

type Turn = ChatMessage & { meta?: string }
type Mode = 'chat' | 'embedding' | 'image' | 'speech' | 'transcribe' | 'rerank'

const selectCls = 'h-10 min-w-48 rounded-[10px] border border-line bg-canvas px-3 text-[13px] focus:border-teal focus:outline-none'

function useModelChoice(models: ModelEntry[], match: (m: ModelEntry) => boolean) {
  const names = [...new Set(models.filter(match).map((m) => m.name))]
  const [model, setModel] = useState('')
  useEffect(() => {
    if (names.length && !names.includes(model)) setModel(names[0])
  }, [names.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  return { names, model, setModel }
}

function ModelSelect({ id, names, value, onChange, disabled, loading }: { id: string; names: string[]; value: string; onChange: (v: string) => void; disabled?: boolean; loading: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-[12px] text-muted">مدل</label>
      <select id={id} dir="ltr" className={selectCls} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled || !names.length}>
        {!names.length && <option value="">{loading ? 'در حال بارگذاری…' : 'مدلی در دسترس نیست'}</option>}
        {names.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </div>
  )
}

function Chat({ models, loading, testKey }: { models: ModelEntry[]; loading: boolean; testKey: string }) {
  const { gateway, prefs } = useGateway()
  const { names, model, setModel } = useModelChoice(models, (m) => m.mode === 'chat' || m.mode === 'completion' || !m.mode)
  const [input, setInput] = useState('')
  const [system, setSystem] = useState('')
  const [temperature, setTemperature] = useState('')
  const [maxTokens, setMaxTokens] = useState('')
  const [showParams, setShowParams] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [turns])

  useEffect(() => () => abortRef.current?.abort(), [gateway])

  function patchLast(patch: (t: Turn) => Turn) {
    setTurns((t) => {
      const copy = [...t]
      copy[copy.length - 1] = patch(copy[copy.length - 1])
      return copy
    })
  }

  async function send() {
    const text = input.trim()
    if (!text || !model || streaming) return
    setError(null)
    const history: ChatMessage[] = [...turns.map(({ role, content }) => ({ role, content })), { role: 'user', content: text }]
    const payload: ChatMessage[] = system.trim() ? [{ role: 'system', content: system.trim() }, ...history] : history
    setTurns([...history, { role: 'assistant', content: '' }])
    setInput('')
    setStreaming(true)
    const controller = new AbortController()
    abortRef.current = controller
    const started = performance.now()
    try {
      const result = await gateway.chat(
        model,
        payload,
        { temperature: numOrNull(temperature), maxTokens: numOrNull(maxTokens), apiKey: testKey.trim() || null },
        (delta) => patchLast((last) => ({ ...last, content: last.content + delta })),
        controller.signal,
      )
      const secs = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format((performance.now() - started) / 1000)
      const parts = [model, `${secs} ثانیه`]
      if (result.tokens) parts.push(`${n(result.tokens)} توکن`)
      if (result.cost !== null) parts.push(money(result.cost, prefs.rate))
      patchLast((last) => ({ ...last, meta: parts.join(' · ') }))
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        patchLast((last) => ({ ...last, meta: 'متوقف شد' }))
      } else {
        setError((e as Error).message)
        setTurns((t) => (t[t.length - 1]?.content ? t : t.slice(0, -1)))
      }
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-[12px] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-3">
          <h2 className="font-fa-bold text-[17px] font-bold text-ink">مدل تأییدشده / {gateway.demo ? 'محیط نمایشی' : 'درگاه مدل‌ها'}</h2>
          <p className="text-[13px] text-muted">پیام‌های شما پیش از ارسال از کنترل‌های دسترسی، هزینه و حفاظت داده عبور می‌کنند.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ModelSelect id="pg-model" names={names} value={model} onChange={setModel} disabled={streaming} loading={loading} />
          <Button size="sm" variant="ghost" className="h-10" aria-expanded={showParams} onClick={() => setShowParams((s) => !s)}>
            {showParams ? 'بستن پارامترها' : 'پارامترها'}
          </Button>
          {turns.length > 0 && (
            <Button size="sm" variant="ghost" className="h-10" onClick={() => setTurns([])} disabled={streaming}>
              گفتگوی جدید
            </Button>
          )}
        </div>
      </div>

      {showParams && (
        <div className="flex flex-col gap-4 rounded-[12px] border border-line p-4">
          <TextArea label="دستور سیستمی (System prompt)" value={system} onChange={(e) => setSystem(e.target.value)} placeholder="مثلاً: تو دستیار واحد مالی هستی و فقط به فارسی پاسخ می‌دهی." />
          <Grid2>
            <Field label="Temperature (۰ تا ۲)" type="number" min={0} max={2} step={0.1} dir="ltr" value={temperature} onChange={(e) => setTemperature(e.target.value)} placeholder="پیش‌فرض مدل" />
            <Field label="حداکثر توکن پاسخ" type="number" min={1} dir="ltr" value={maxTokens} onChange={(e) => setMaxTokens(e.target.value)} placeholder="پیش‌فرض مدل" />
          </Grid2>
        </div>
      )}

      {turns.length > 0 && (
        <div ref={listRef} className="flex max-h-[460px] flex-col gap-3 overflow-y-auto py-2" aria-live="polite">
          {turns.map((t, i) => (
            <div key={i} className={`flex flex-col gap-1 ${t.role === 'user' ? 'items-start' : 'items-end'}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-[12px] px-4 py-3 text-[14px] leading-7 ${t.role === 'user' ? 'bg-teal text-white' : 'bg-canvas text-ink'}`} dir="auto">
                {t.content || (streaming && i === turns.length - 1 ? <span className="text-muted">در حال دریافت پاسخ…</span> : null)}
              </div>
              {t.meta && <span className="text-[11px] text-muted" dir="auto">{t.meta}</span>}
            </div>
          ))}
        </div>
      )}

      <label htmlFor="pg-input" className="sr-only">پیام</label>
      <textarea
        id="pg-input"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            void send()
          }
        }}
        rows={5}
        placeholder="پرسش خود را با استفاده از داده‌های غیرحساس سازمانی بنویسید."
        className="min-h-[160px] w-full resize-y rounded-[12px] bg-canvas p-5 text-[15px] text-ink placeholder:text-muted focus:outline-2 focus:outline-teal"
      />
      {error && <Alert>{error}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        {streaming ? (
          <Button variant="secondary" className="h-[50px] w-[150px]" onClick={() => abortRef.current?.abort()}>توقف پاسخ</Button>
        ) : (
          <Button className="h-[50px] w-[150px]" onClick={send} disabled={!input.trim() || !model}>ارسال درخواست</Button>
        )}
        <span className="text-[12px] text-muted">Enter برای ارسال · Shift+Enter برای خط جدید</span>
      </div>
      <p className="text-[12px] text-muted">تصمیم‌های درگاه و میزان استفاده در گزارش حسابرسی ثبت می‌شوند.</p>
    </section>
  )
}

function Embedding({ models, loading, testKey }: { models: ModelEntry[]; loading: boolean; testKey: string }) {
  const { gateway } = useGateway()
  const { names, model, setModel } = useModelChoice(models, (m) => m.mode === 'embedding')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ dimensions: number; preview: number[]; tokens: number | null } | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setResult(await gateway.embed(model, input, testKey.trim() || null))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[12px] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-fa-bold text-[17px] font-bold">آزمایش Embedding</h2>
        <ModelSelect id="emb-model" names={names} value={model} onChange={setModel} loading={loading} />
      </div>
      <TextArea label="متن ورودی" value={input} onChange={(e) => setInput(e.target.value)} placeholder="متنی برای تبدیل به بردار بنویسید." />
      {error && <Alert>{error}</Alert>}
      <div>
        <Button onClick={run} disabled={busy || !input.trim() || !model}>{busy ? 'در حال محاسبه…' : 'محاسبه بردار'}</Button>
      </div>
      {result && (
        <div className="flex flex-col gap-2 rounded-[12px] bg-canvas p-4 text-[13px]">
          <p>
            ابعاد بردار: <b>{n(result.dimensions)}</b>
            {result.tokens !== null && <> · توکن: <b>{n(result.tokens)}</b></>}
          </p>
          <code dir="ltr" className="break-all font-mono text-[12px] text-muted">[{result.preview.join(', ')}{result.dimensions > result.preview.length ? ', …' : ''}]</code>
        </div>
      )}
    </section>
  )
}

function ImageGen({ models, loading, testKey }: { models: ModelEntry[]; loading: boolean; testKey: string }) {
  const { gateway } = useGateway()
  const { names, model, setModel } = useModelChoice(models, (m) => m.mode === 'image_generation')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState('1024x1024')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ src: string; revisedPrompt: string | null } | null>(null)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setResult(await gateway.image(model, prompt, size, testKey.trim() || null))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[12px] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-fa-bold text-[17px] font-bold">آزمایش تولید تصویر</h2>
        <ModelSelect id="img-model" names={names} value={model} onChange={setModel} loading={loading} />
      </div>
      <TextArea label="توصیف تصویر" value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="یک دفتر کار مدرن با نور طبیعی…" />
      <div className="max-w-64">
        <Select label="اندازه" value={size} onChange={(e) => setSize(e.target.value)} dir="ltr">
          <option value="1024x1024">1024 × 1024</option>
          <option value="1792x1024">1792 × 1024</option>
          <option value="1024x1792">1024 × 1792</option>
          <option value="512x512">512 × 512</option>
        </Select>
      </div>
      {error && <Alert>{error}</Alert>}
      <div>
        <Button onClick={run} disabled={busy || !prompt.trim() || !model}>{busy ? 'در حال تولید…' : 'تولید تصویر'}</Button>
      </div>
      {result && (
        <figure className="flex flex-col gap-2">
          <img src={result.src} alt={prompt} className="max-h-[512px] w-auto self-start rounded-[12px]" />
          {result.revisedPrompt && <figcaption className="text-[12px] text-muted" dir="auto">{result.revisedPrompt}</figcaption>}
        </figure>
      )}
    </section>
  )
}

function Speech({ models, loading, testKey }: { models: ModelEntry[]; loading: boolean; testKey: string }) {
  const { gateway } = useGateway()
  const { names, model, setModel } = useModelChoice(models, (m) => m.mode === 'audio_speech')
  const [input, setInput] = useState('')
  const [voice, setVoice] = useState('alloy')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => () => { if (src) URL.revokeObjectURL(src) }, [src])

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setSrc(URL.createObjectURL(await gateway.speech(model, input, voice, testKey.trim() || null)))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[12px] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-fa-bold text-[17px] font-bold">تبدیل متن به گفتار</h2>
        <ModelSelect id="tts-model" names={names} value={model} onChange={setModel} loading={loading} />
      </div>
      <TextArea label="متن" value={input} onChange={(e) => setInput(e.target.value)} placeholder="متنی برای خواندن بنویسید." />
      <div className="max-w-64">
        <Select label="صدا" dir="ltr" value={voice} onChange={(e) => setVoice(e.target.value)}>
          {['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].map((v) => <option key={v} value={v}>{v}</option>)}
        </Select>
      </div>
      {error && <Alert>{error}</Alert>}
      <div>
        <Button onClick={run} disabled={busy || !input.trim() || !model}>{busy ? 'در حال تولید…' : 'تولید صدا'}</Button>
      </div>
      {src && <audio controls src={src} className="w-full max-w-md" />}
    </section>
  )
}

function Transcribe({ models, loading, testKey }: { models: ModelEntry[]; loading: boolean; testKey: string }) {
  const { gateway } = useGateway()
  const { names, model, setModel } = useModelChoice(models, (m) => m.mode === 'audio_transcription')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState<string | null>(null)

  async function run() {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      setText(await gateway.transcribe(model, file, testKey.trim() || null))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[12px] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-fa-bold text-[17px] font-bold">تبدیل گفتار به متن</h2>
        <ModelSelect id="stt-model" names={names} value={model} onChange={setModel} loading={loading} />
      </div>
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-[12px] border-2 border-dashed border-line bg-canvas px-5 py-8 text-center text-[13px] text-muted hover:border-teal">
        <span className="font-fa-bold font-bold text-ink">{file ? file.name : 'انتخاب فایل صوتی'}</span>
        <span>mp3، wav، m4a، webm · حداکثر ۲۵ مگابایت</span>
        <input type="file" accept="audio/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      {error && <Alert>{error}</Alert>}
      <div>
        <Button onClick={run} disabled={busy || !file || !model}>{busy ? 'در حال پردازش…' : 'استخراج متن'}</Button>
      </div>
      {text !== null && <p className="whitespace-pre-wrap rounded-[12px] bg-canvas p-4 text-[14px] leading-7" dir="auto">{text || 'متنی تشخیص داده نشد.'}</p>}
    </section>
  )
}

function Rerank({ models, loading, testKey }: { models: ModelEntry[]; loading: boolean; testKey: string }) {
  const { gateway } = useGateway()
  const { names, model, setModel } = useModelChoice(models, (m) => m.mode === 'rerank')
  const [query, setQuery] = useState('')
  const [docs, setDocs] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hits, setHits] = useState<RerankHit[] | null>(null)
  const documents = docs.split('\n').map((d) => d.trim()).filter(Boolean)

  async function run() {
    setBusy(true)
    setError(null)
    try {
      setHits(await gateway.rerank(model, query, documents, testKey.trim() || null))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-[12px] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-fa-bold text-[17px] font-bold">رتبه‌بندی مجدد اسناد</h2>
        <ModelSelect id="rr-model" names={names} value={model} onChange={setModel} loading={loading} />
      </div>
      <Field label="پرسش" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="سیاست مرخصی کارکنان" />
      <TextArea label="اسناد (هر خط یک سند)" value={docs} onChange={(e) => setDocs(e.target.value)} rows={6} hint={`${n(documents.length)} سند`} />
      {error && <Alert>{error}</Alert>}
      <div>
        <Button onClick={run} disabled={busy || !query.trim() || documents.length < 2 || !model}>{busy ? 'در حال رتبه‌بندی…' : 'رتبه‌بندی'}</Button>
      </div>
      {hits && (
        <ol className="flex flex-col gap-2">
          {hits.map((h, i) => (
            <li key={h.index} className="flex items-start gap-3 rounded-[10px] bg-canvas p-3 text-[13px]">
              <span className="font-fa-bold w-6 shrink-0 font-bold text-teal">{n(i + 1)}</span>
              <span className="min-w-0 flex-1" dir="auto">{h.text}</span>
              <span dir="ltr" className="shrink-0 font-mono text-[12px] text-muted">{h.score.toFixed(3)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export default function Playground() {
  const models = useGatewayData((g) => g.models())
  const [mode, setMode] = useState<Mode>('chat')
  const [testKey, setTestKey] = useState('')
  const list = models.data ?? []
  const props = { models: list, loading: models.loading, testKey }

  return (
    <>
      <PageHeader title="محیط آزمایش" subtitle="از طریق درگاه حکمرانی‌شده به مدل‌های تأییدشده هوش مصنوعی دسترسی داشته باشید." />
      {models.error && <Alert>{models.error}</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Tabs<Mode>
          label="نوع آزمایش"
          value={mode}
          onChange={setMode}
          tabs={[
            { id: 'chat', label: 'گفتگو' },
            { id: 'embedding', label: 'Embedding' },
            { id: 'image', label: 'تولید تصویر' },
            { id: 'speech', label: 'متن به گفتار' },
            { id: 'transcribe', label: 'گفتار به متن' },
            { id: 'rerank', label: 'Rerank' },
          ]}
        />
        <div className="w-full max-w-sm">
          <Field
            label="آزمایش با کلید مجازی (اختیاری)"
            type="password"
            dir="ltr"
            autoComplete="off"
            placeholder="sk-..."
            value={testKey}
            onChange={(e) => setTestKey(e.target.value)}
            hint="برای سنجش محدودیت‌ها و سیاست‌های یک تیم یا کلید خاص."
          />
        </div>
      </div>
      {mode === 'chat' && <Chat {...props} />}
      {mode === 'embedding' && <Embedding {...props} />}
      {mode === 'image' && <ImageGen {...props} />}
      {mode === 'speech' && <Speech {...props} />}
      {mode === 'transcribe' && <Transcribe {...props} />}
      {mode === 'rerank' && <Rerank {...props} />}
    </>
  )
}
