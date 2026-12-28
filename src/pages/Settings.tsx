import { useState } from 'react'
import { Alert, Badge, Button, Card, Field, PageHeader, Tabs } from '@/components/ui'
import { dateTime } from '@/lib/format'
import { HttpGovernance } from '@/lib/governance'
import { LiteLLMGateway } from '@/lib/litellm'
import { directModeAvailable, rememberOidc, rememberServiceUrl, savedOidc, savedServiceUrl, useGateway, useGatewayData } from '@/lib/gateway'
import { DEFAULT_CLIENT_ID, beginLogin, redirectUri } from '@/lib/oidc'
import { gatewayRoles, hasAnyRole, roleLabels } from '@/lib/roles'

function SystemStatus() {
  const health = useGatewayData((g) => g.systemHealth(), [], 60000)
  const h = health.data
  const ok = (v: string | null | undefined) => !!v && /connected|healthy/i.test(v)
  const rows: [string, React.ReactNode][] = h
    ? [
        ['وضعیت درگاه', ok(h.status) ? <Badge tone="ok">سالم</Badge> : <Badge tone="danger">{h.status}</Badge>],
        ['نسخه بک‌اند', <span dir="ltr">{h.version ?? '—'}</span>],
        ['پایگاه داده', h.db ? (ok(h.db) ? <Badge tone="ok">متصل</Badge> : <Badge tone="danger">{h.db}</Badge>) : '—'],
        ['کش', h.cachePing ? (h.cachePing.ok ? <Badge tone="ok"><span dir="ltr">{h.cachePing.detail}</span></Badge> : <span className="text-[12px] text-muted">{h.cache && h.cache !== 'None' ? h.cachePing.detail : 'غیرفعال'}</span>) : '—'],
        ['ثبت و پایش (Callbacks)', h.callbacks.length ? <span dir="ltr">{h.callbacks.join(', ')}</span> : 'تنظیم نشده'],
      ]
    : []
  return (
    <Card title="سلامت سامانه" actions={<Button size="sm" variant="secondary" onClick={health.reload} disabled={health.loading}>{health.loading ? 'در حال بررسی…' : 'بررسی دوباره'}</Button>}>
      {health.error && <Alert>{health.error}</Alert>}
      {!h && health.loading && <p className="text-[13px] text-muted">در حال بررسی…</p>}
      {h && (
        <dl className="grid max-w-[640px] grid-cols-1 gap-y-3 text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 border-b border-canvas pb-2">
              <dt className="text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  )
}

export default function Settings() {
  const { connection, connect, disconnect, signOut, prefs, setPrefs, me, role, roles } = useGateway()
  const [mode, setMode] = useState<'service' | 'direct'>(directModeAvailable && connection?.mode === 'direct' ? 'direct' : 'service')
  const [serviceUrl, setServiceUrl] = useState(connection?.mode === 'service' ? connection.serviceUrl : savedServiceUrl())
  const [issuer, setIssuer] = useState(() => savedOidc().issuer)
  const [clientId, setClientId] = useState(() => savedOidc().clientId)
  const [token, setToken] = useState('')
  const [baseUrl, setBaseUrl] = useState(connection?.mode === 'direct' ? connection.baseUrl : '')
  const [apiKey, setApiKey] = useState('')
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [rate, setRate] = useState(prefs.rate ? String(prefs.rate) : '')
  const [org, setOrg] = useState(prefs.orgName)
  const [saved, setSaved] = useState(false)

  const validUrl = (u: string) => /^https?:\/\//.test(u.trim())

  async function startSso() {
    if (!validUrl(serviceUrl)) return setResult({ ok: false, text: 'آدرس سرویس حکمرانی باید با http:// یا https:// شروع شود.' })
    if (!validUrl(issuer)) return setResult({ ok: false, text: 'آدرس صادرکنندهٔ هویت (Issuer) باید با http:// یا https:// شروع شود.' })
    rememberServiceUrl(serviceUrl)
    rememberOidc({ issuer, clientId })
    setTesting(true)
    setResult(null)
    try {
      await beginLogin({ issuer, clientId: clientId.trim() || DEFAULT_CLIENT_ID, serviceUrl })
    } catch (err) {
      setResult({ ok: false, text: (err as Error).message })
      setTesting(false)
    }
  }

  async function useToken(e: React.FormEvent) {
    e.preventDefault()
    if (!validUrl(serviceUrl)) return setResult({ ok: false, text: 'آدرس سرویس حکمرانی باید با http:// یا https:// شروع شود.' })
    if (!token.trim()) return setResult({ ok: false, text: 'توکن نشست را وارد کنید.' })
    setTesting(true)
    setResult(null)
    try {
      const url = serviceUrl.trim().replace(/\/+$/, '')
      const who = await new HttpGovernance(url, token.trim(), () => undefined).me()
      if (!who.role) return setResult({ ok: false, text: 'توکن معتبر است، اما این حساب نقشی در کنسول حکمرانی ندارد.' })
      connect({ mode: 'service', serviceUrl: url, token: token.trim(), expiresAt: null, email: who.email })
      setToken('')
      setResult({ ok: true, text: `وارد شدید: ${who.name} · ${roleLabels[who.role]}` })
    } catch (err) {
      setResult({ ok: false, text: (err as Error).message })
    } finally {
      setTesting(false)
    }
  }

  async function connectDirect(e: React.FormEvent) {
    e.preventDefault()
    const url = baseUrl.trim()
    const key = apiKey.trim() || (connection?.mode === 'direct' ? connection.apiKey : '')
    if (!validUrl(url)) return setResult({ ok: false, text: 'آدرس باید با http:// یا https:// شروع شود.' })
    if (!key) return setResult({ ok: false, text: 'کلید دسترسی را وارد کنید.' })
    setTesting(true)
    setResult(null)
    try {
      const h = await new LiteLLMGateway(url, key).health()
      connect({ mode: 'direct', baseUrl: url, apiKey: key })
      setApiKey('')
      setResult({ ok: true, text: `اتصال توسعه برقرار شد${h.version ? ` · نسخه بک‌اند ${h.version}` : ''}` })
    } catch (err) {
      setResult({ ok: false, text: (err as Error).message })
    } finally {
      setTesting(false)
    }
  }

  return (
    <>
      <PageHeader title="تنظیمات" subtitle="اتصال به بک‌اند، ورود سازمانی و تنظیمات پیش‌فرض سازمان." />

      <Card title="اتصال به بک‌اند">
        <div className="flex items-center gap-2 text-[14px]">
          <span className={`size-2.5 rounded-full ${connection?.mode === 'service' ? 'bg-teal' : connection ? 'bg-[#f08c6c]' : 'bg-[#e7b14a]'}`} aria-hidden />
          {connection?.mode === 'service' ? (
            <span>
              متصل به بک‌اند با ورود سازمانی · <b>{me?.name ?? '…'}</b> ({role ? roles.map((r) => roleLabels[r]).join('، ') : 'بدون نقش در کنسول'})
              {connection.expiresAt && <span className="text-muted"> · اعتبار نشست تا {dateTime(new Date(connection.expiresAt).toISOString())}</span>}
            </span>
          ) : connection?.mode === 'direct' ? (
            <span>حالت توسعه · <span dir="ltr" className="font-mono text-[13px]">{connection.baseUrl}</span></span>
          ) : (
            <span className="text-muted">متصل نیست · داده‌های نمایشی نمایش داده می‌شوند.</span>
          )}
        </div>

        {directModeAvailable && (
          <Tabs<'service' | 'direct'>
            label="روش اتصال"
            value={mode}
            onChange={(m) => { setMode(m); setResult(null) }}
            tabs={[
              { id: 'service', label: 'ورود سازمانی' },
              { id: 'direct', label: 'حالت توسعهٔ محلی' },
            ]}
          />
        )}

        {mode === 'service' || !directModeAvailable ? (
          <div className="grid max-w-[640px] gap-4">
            <p className="text-[13px] text-muted">کنسول با حساب سازمانی شما (OIDC با PKCE) وارد می‌شود و با توکن همان ورود به سرویس حکمرانی وصل می‌شود. کلیدهای اصلی بک‌اند فقط در سمت سرور نگهداری می‌شوند و هرگز به مرورگر نمی‌رسند؛ مدیریت درگاه هم از همین سرویس و بر اساس نقش شما انجام می‌شود.</p>
            <Field label="آدرس سرویس حکمرانی" dir="ltr" placeholder="https://governance.example.ir" value={serviceUrl} onChange={(e) => setServiceUrl(e.target.value)} autoComplete="url" />
            <Field label="صادرکنندهٔ هویت (Issuer)" dir="ltr" placeholder="https://sso.example.ir/realms/governance" value={issuer} onChange={(e) => setIssuer(e.target.value)} autoComplete="url" hint="همان مقدار OIDC_ISSUER در سرویس حکمرانی." />
            <Field label="شناسهٔ کلاینت کنسول (Client ID)" dir="ltr" value={clientId} onChange={(e) => setClientId(e.target.value)} hint={`کلاینت عمومی با PKCE. آدرس بازگشت این کنسول که باید در ارائه‌دهندهٔ هویت ثبت شده باشد: ${redirectUri()}`} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void startSso()} disabled={testing}>{testing ? 'در حال انتقال…' : connection?.mode === 'service' ? 'ورود دوباره با حساب سازمانی' : 'ورود با حساب سازمانی'}</Button>
              {connection && <Button variant="danger" onClick={() => { setResult(null); signOut() }}>خروج و قطع اتصال</Button>}
            </div>
            <details className="rounded-[10px] border border-line p-4 text-[13px]">
              <summary className="cursor-pointer font-fa-bold font-bold text-muted">ورود با توکن دسترسی (برای یکپارچه‌سازی و آزمون)</summary>
              <form onSubmit={useToken} className="mt-4 grid gap-3">
                <Field label="توکن دسترسی OIDC" type="password" dir="ltr" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} hint="توکن دسترسی کوتاه‌مدتی که ارائه‌دهندهٔ هویت سازمان صادر کرده است (نه کلید اصلی بک‌اند). فقط تا بستن این زبانه نگهداری می‌شود." />
                <div><Button type="submit" variant="secondary" disabled={testing}>{testing ? 'در حال بررسی…' : 'بررسی و ورود'}</Button></div>
              </form>
            </details>
          </div>
        ) : (
          <form onSubmit={connectDirect} className="grid max-w-[640px] gap-4">
            <Alert>این حالت فقط برای توسعه و آزمون است: کلید اصلی بک‌اند مستقیم از مرورگر ارسال می‌شود. کلید ذخیره نمی‌شود و با بستن یا بارگذاری دوباره صفحه پاک می‌شود. بخش‌های حکمرانی در این حالت نمایشی هستند.</Alert>
            <Field label="آدرس بک‌اند" dir="ltr" placeholder="https://api.example.ir" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} autoComplete="url" />
            <Field
              label="کلید دسترسی مدیر"
              type="password"
              dir="ltr"
              placeholder={connection?.mode === 'direct' ? '•••••••• (برای حفظ کلید فعلی خالی بگذارید)' : 'sk-...'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              autoComplete="off"
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary" disabled={testing}>{testing ? 'در حال بررسی…' : 'اتصال در حالت توسعه'}</Button>
              {connection && <Button variant="danger" onClick={() => { disconnect(); setResult(null) }}>قطع اتصال</Button>}
            </div>
          </form>
        )}
        {result && <Alert tone={result.ok ? 'ok' : 'danger'}>{result.text}</Alert>}
      </Card>

      {hasAnyRole(roles, gatewayRoles) && <SystemStatus />}

      <Card title="تنظیمات پیش‌فرض سازمان">
        <form
          className="grid max-w-[640px] gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            setPrefs({ rate: Number(rate) || 0, orgName: org.trim() || 'سازمان نمونه' })
            setSaved(true)
            setTimeout(() => setSaved(false), 2500)
          }}
        >
          <Field label="نام سازمان" value={org} onChange={(e) => setOrg(e.target.value)} />
          <Field
            label="نرخ نمایش هزینه‌های درگاه (تومان به ازای هر دلار)"
            type="number"
            min={0}
            dir="ltr"
            placeholder="مثلاً 100000"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            hint="فقط برای نمایش مبالغ صفحات درگاه است. نرخ رسمی روزانه برای شارژبک و صورت‌حساب در «مالی و حسابداری» تعیین می‌شود."
          />
          <div className="flex items-center gap-3">
            <Button type="submit">ذخیره تنظیمات</Button>
            {saved && <span role="status" className="text-[13px] text-teal">ذخیره شد.</span>}
          </div>
        </form>
      </Card>
    </>
  )
}
