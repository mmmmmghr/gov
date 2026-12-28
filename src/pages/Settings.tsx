import { useState } from 'react'
import { Alert, Badge, Button, Card, Field, PageHeader } from '@/components/ui'
import { dateTime } from '@/lib/format'
import { HttpGovernance, consoleRedirectUri, ssoStartUrl } from '@/lib/governance'
import { rememberServiceUrl, savedServiceUrl, useGateway, useGatewayData } from '@/lib/gateway'
import { gatewayRoles, hasAnyRole, roleLabels } from '@/lib/roles'


function SystemStatus() {
  const health = useGatewayData((g) => g.systemHealth(), [], 60000)
  const h = health.data
  const ok = (v: string | null | undefined) => !!v && /connected|healthy/i.test(v)
  const rows: [string, React.ReactNode][] = h
    ? [
        ['وضعیت درگاه', ok(h.status) ? <Badge tone="ok">سالم</Badge> : <Badge tone="danger">{h.status}</Badge>],
        ['نسخهٔ درگاه مدل‌ها', <span dir="ltr">{h.version ?? '—'}</span>],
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
  const { connection, connect, signOut, prefs, setPrefs, me, role, roles } = useGateway()
  const [serviceUrl, setServiceUrl] = useState(connection?.serviceUrl ?? savedServiceUrl())
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [rate, setRate] = useState(prefs.rate ? String(prefs.rate) : '')
  const [org, setOrg] = useState(prefs.orgName)
  const [saved, setSaved] = useState(false)

  // Plain http is only acceptable for a service on this machine.
  const urlError = (u: string) => {
    let url: URL
    try {
      url = new URL(u.trim())
    } catch {
      return 'آدرس سرویس حکمرانی معتبر نیست.'
    }
    if (url.protocol === 'https:') return null
    if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null
    return 'آدرس سرویس حکمرانی باید با https:// شروع شود (http فقط برای localhost).'
  }

  function startSso() {
    const err = urlError(serviceUrl)
    if (err) return setResult({ ok: false, text: err })
    rememberServiceUrl(serviceUrl)
    window.location.assign(ssoStartUrl(serviceUrl))
  }

  async function useToken(e: React.FormEvent) {
    e.preventDefault()
    const err = urlError(serviceUrl)
    if (err) return setResult({ ok: false, text: err })
    if (!token.trim()) return setResult({ ok: false, text: 'توکن نشست را وارد کنید.' })
    setBusy(true)
    setResult(null)
    try {
      const url = serviceUrl.trim().replace(/\/+$/, '')
      const who = await new HttpGovernance(url, token.trim(), () => undefined).me()
      if (!who.role) return setResult({ ok: false, text: 'توکن معتبر است، اما سرویس برای این حساب نقشی در کنسول اعلام نکرده است.' })
      connect({ mode: 'service', serviceUrl: url, token: token.trim(), expiresAt: null, email: who.email })
      setToken('')
      const revocable = token.trim().startsWith('gs_')
      setResult({
        ok: revocable,
        text: `وارد شدید: ${who.name} · ${roleLabels[who.role]}${revocable ? '' : '. توجه: این توکن نشست سرویس حکمرانی (gs_…) نیست؛ خروج آن را باطل نمی‌کند و تا زمان انقضای خود معتبر می‌ماند.'}`,
      })
    } catch (err) {
      setResult({ ok: false, text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    setBusy(true)
    setResult(null)
    // The outcome is shown as an app-level notice, because this page reloads after sign-out.
    await signOut()
    setBusy(false)
  }

  return (
    <>
      <PageHeader title="تنظیمات" subtitle="اتصال به سرویس حکمرانی، ورود سازمانی و تنظیمات پیش‌فرض سازمان." />

      <Card title="اتصال به سرویس حکمرانی">
        <div className="flex items-center gap-2 text-[14px]">
          <span className={`size-2.5 rounded-full ${connection ? 'bg-teal' : 'bg-[#e7b14a]'}`} aria-hidden />
          {connection ? (
            <span>
              متصل به سرویس حکمرانی با ورود سازمانی · <b>{me?.name ?? '…'}</b> ({role ? roles.map((r) => roleLabels[r]).join('، ') : 'بدون نقش در کنسول'})
              {connection.expiresAt && <span className="text-muted"> · اعتبار نشست تا {dateTime(new Date(connection.expiresAt).toISOString())}</span>}
            </span>
          ) : (
            <span className="text-muted">متصل نیست · داده‌های نمایشی نمایش داده می‌شوند.</span>
          )}
        </div>

        <div className="grid max-w-[640px] gap-4">
          <p className="text-[13px] text-muted">
            ورود سازمانی در سرویس حکمرانی انجام می‌شود و کنسول فقط یک نشست کوتاه‌مدت و قابل ابطال می‌گیرد. کلید اصلی درگاه مدل‌ها فقط میان سرویس حکمرانی و درگاه نگهداری می‌شود و در هیچ حالتی از این مرورگر دریافت یا ارسال نمی‌شود؛ مدیریت درگاه هم از همین سرویس و بر اساس نقش شما انجام می‌شود.
          </p>
          <Field label="آدرس سرویس حکمرانی" dir="ltr" placeholder="https://governance.example.ir" value={serviceUrl} onChange={(e) => setServiceUrl(e.target.value)} autoComplete="url" hint={`مبدأ این کنسول (${new URL(consoleRedirectUri()).origin}) باید در SSO_REDIRECT_ORIGINS سرویس ثبت شده باشد.`} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={startSso} disabled={busy}>{connection ? 'ورود دوباره با حساب سازمانی' : 'ورود با حساب سازمانی'}</Button>
            {connection && <Button variant="danger" onClick={() => void leave()} disabled={busy}>{busy ? 'در حال خروج و درخواست ابطال…' : 'خروج و درخواست ابطال نشست'}</Button>}
          </div>
          <details className="rounded-[10px] border border-line p-4 text-[13px]">
            <summary className="cursor-pointer font-fa-bold font-bold text-muted">ورود با توکن نشست (برای یکپارچه‌سازی و آزمون)</summary>
            <form onSubmit={useToken} className="mt-4 grid gap-3">
              <Field label="توکن نشست" type="password" dir="ltr" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} hint="نشست کوتاه‌مدتی که سرویس حکمرانی پس از ورود سازمانی صادر می‌کند (نه کلید درگاه مدل‌ها). فقط تا بستن این زبانه نگهداری می‌شود." />
              <div><Button type="submit" variant="secondary" disabled={busy}>{busy ? 'در حال بررسی…' : 'بررسی و ورود'}</Button></div>
            </form>
          </details>
        </div>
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
