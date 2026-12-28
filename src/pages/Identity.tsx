import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, Check, DataTable, Dialog, Field, FormActions, Grid2, Notices, PageHeader, SecretReveal, Select, Tabs, TextArea } from '@/components/ui'
import { KeyValue } from '@/components/gov'
import { dateTime, n } from '@/lib/format'
import { useAction, useGateway, useGovData, useWritable } from '@/lib/gateway'
import type { IdentityConfig, IdentitySecrets, Mapping, Role } from '@/lib/gov-types'
import { allRoles, roleLabels } from '@/lib/roles'
import { consoleRedirectUri } from '@/lib/governance'

type Tab = 'sso' | 'ldap' | 'scim' | 'mappings'

function serviceBase(c: ReturnType<typeof useGateway>['connection']) {
  return c?.mode === 'service' ? c.serviceUrl : 'https://governance.example.ir'
}

function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-fa-bold text-[12px] font-bold text-muted">{label}</span>
      <div className="flex items-center gap-2">
        <code dir="ltr" className="min-w-0 flex-1 truncate rounded-[10px] bg-canvas px-3 py-2.5 font-mono text-[12px]">{value}</code>
        <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true))}>{copied ? 'کپی شد' : 'کپی'}</Button>
      </div>
    </div>
  )
}

function SyncCard() {
  const { governance } = useGateway()
  const sync = useGovData((g) => g.syncStatus(), [], 30000)
  const action = useAction()
  const writable = useWritable()
  const s = sync.data
  return (
    <Card
      title="همگام‌سازی فهرست کاربران"
      subtitle="کاربران، گروه‌ها و مدیر هر فرد از Active Directory یا SCIM خوانده و با نگاشت‌ها به تیم، سطح و نقش تبدیل می‌شوند."
      actions={writable && <Button size="sm" variant="secondary" disabled={action.busy || s?.running} onClick={() => void action.run(() => governance.runSync(), 'همگام‌سازی انجام شد.')}>{action.busy || s?.running ? 'در حال همگام‌سازی…' : 'همگام‌سازی اکنون'}</Button>}
    >
      {sync.error && <Alert>{sync.error}</Alert>}
      <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
      {s && (
        <>
          <KeyValue rows={[['آخرین اجرا', s.lastRun ? dateTime(s.lastRun) : 'هرگز'], ['کاربران', n(s.users)], ['گروه‌ها', n(s.groups)], ['وضعیت', s.running ? <Badge tone="warn">در حال اجرا</Badge> : s.errors.length ? <Badge tone="warn">با هشدار</Badge> : <Badge tone="ok">موفق</Badge>]]} />
          {s.errors.map((e) => <p key={e} className="text-[12px] text-warn">{e}</p>)}
        </>
      )}
    </Card>
  )
}

function ConfigForms({ tab }: { tab: 'sso' | 'ldap' | 'scim' }) {
  const { governance, connection } = useGateway()
  const cfg = useGovData((g) => g.identity())
  const action = useAction()
  const writable = useWritable()
  const [f, setF] = useState<IdentityConfig | null>(null)
  const [secrets, setSecrets] = useState<IdentitySecrets>({})
  const [scimToken, setScimToken] = useState<string | null>(null)
  useEffect(() => {
    if (cfg.data) setF(cfg.data)
  }, [cfg.data])
  if (cfg.error && !f) return <Alert>{cfg.error}</Alert>
  if (!f) return <p className="rounded-[12px] bg-white p-6 text-center text-[13px] text-muted">در حال بارگذاری…</p>
  const base = serviceBase(connection).replace(/\/+$/, '')

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const r = await action.run(() => governance.saveIdentity(f!, secrets), 'تنظیمات هویت ذخیره شد.')
    if (r.ok) setSecrets({})
  }

  const sso = f.sso
  const ldap = f.ldap
  const setSso = (p: Partial<IdentityConfig['sso']>) => setF({ ...f, sso: { ...sso, ...p } })
  const setLdap = (p: Partial<IdentityConfig['ldap']>) => setF({ ...f, ldap: { ...ldap, ...p } })
  const secretHint = (set: boolean) => (set ? 'ذخیره شده است؛ برای تغییر مقدار جدید وارد کنید.' : 'هنوز ثبت نشده است.')

  return (
    <form onSubmit={save} className="flex flex-col gap-[14px]">
      <fieldset disabled={!writable} className="contents">
        {tab === 'sso' && (
          <>
            <Card title="ورود یکپارچه سازمانی (SSO)" subtitle="کنسول، پورتال اعضا و سرویس حکمرانی همگی از همین ارائه‌دهنده هویت استفاده می‌کنند.">
              <div className="flex flex-col gap-4">
                <Check label="ورود یکپارچه فعال باشد" checked={sso.enabled} onChange={(v) => setSso({ enabled: v })} />
                <Select label="پروتکل" value={sso.protocol} onChange={(e) => setSso({ protocol: e.target.value as 'oidc' | 'saml' })}>
                  <option value="oidc">OpenID Connect (Keycloak، Azure AD، ADFS ۲۰۱۶+)</option>
                  <option value="saml">SAML 2.0 (ADFS، Shibboleth)</option>
                </Select>
                {sso.protocol === 'oidc' ? (
                  <>
                    <Field label="Issuer URL" dir="ltr" placeholder="https://sso.example.ir/realms/org" value={sso.oidc.issuer} onChange={(e) => setSso({ oidc: { ...sso.oidc, issuer: e.target.value } })} />
                    <Grid2>
                      <Field label="Client ID" dir="ltr" value={sso.oidc.clientId} onChange={(e) => setSso({ oidc: { ...sso.oidc, clientId: e.target.value } })} />
                      <Field label="Client secret" type="password" dir="ltr" autoComplete="off" value={secrets.oidcClientSecret ?? ''} onChange={(e) => setSecrets({ ...secrets, oidcClientSecret: e.target.value })} hint={secretHint(sso.oidc.clientSecretSet)} />
                    </Grid2>
                    <Field label="Scopes" dir="ltr" value={sso.oidc.scopes} onChange={(e) => setSso({ oidc: { ...sso.oidc, scopes: e.target.value } })} hint="برای نگاشت گروه‌ها، claim گروه‌ها (groups) باید در توکن باشد." />
                  </>
                ) : (
                  <>
                    <Field label="Metadata URL" dir="ltr" placeholder="https://adfs.example.ir/FederationMetadata/2007-06/FederationMetadata.xml" value={sso.saml.metadataUrl} onChange={(e) => setSso({ saml: { ...sso.saml, metadataUrl: e.target.value } })} />
                    <Grid2>
                      <Field label="IdP Entity ID" dir="ltr" value={sso.saml.entityId} onChange={(e) => setSso({ saml: { ...sso.saml, entityId: e.target.value } })} />
                      <Field label="IdP SSO URL" dir="ltr" value={sso.saml.ssoUrl} onChange={(e) => setSso({ saml: { ...sso.saml, ssoUrl: e.target.value } })} />
                    </Grid2>
                    <TextArea label="گواهی امضای IdP (PEM)" dir="ltr" rows={3} value={secrets.samlCertificate ?? ''} onChange={(e) => setSecrets({ ...secrets, samlCertificate: e.target.value })} hint={secretHint(sso.saml.certificateSet)} />
                  </>
                )}
                <Check label="ورود فقط با SSO (غیرفعال کردن ورود محلی به‌جز حساب اضطراری)" checked={sso.enforce} onChange={(v) => setSso({ enforce: v })} />
              </div>
            </Card>
            <Card title="اطلاعات سرویس‌دهنده برای ثبت در ارائه‌دهنده هویت">
              {sso.protocol === 'oidc' ? (
                <Grid2>
                  <CopyValue label="Redirect URI (ثبت در ارائه‌دهندهٔ هویت)" value={`${base}/v1/auth/sso/callback`} />
                  <CopyValue label="مبدأ کنسول (SSO_REDIRECT_ORIGINS در سرویس)" value={new URL(consoleRedirectUri()).origin} />
                </Grid2>
              ) : (
                <Grid2>
                  <CopyValue label="SP Entity ID" value={`${base}/v1/auth/saml/metadata`} />
                  <CopyValue label="ACS URL" value={`${base}/v1/auth/saml/acs`} />
                </Grid2>
              )}
            </Card>
          </>
        )}
        {tab === 'ldap' && (
          <Card title="Active Directory / LDAP" subtitle="برای خواندن گروه‌ها، ساختار سازمانی و مدیر هر فرد.">
            <div className="flex flex-col gap-4">
              <Check label="همگام‌سازی با Active Directory فعال باشد" checked={ldap.enabled} onChange={(v) => setLdap({ enabled: v })} />
              <Grid2>
                <Field label="آدرس سرور" dir="ltr" placeholder="ldaps://dc01.corp.example.ir:636" value={ldap.url} onChange={(e) => setLdap({ url: e.target.value })} />
                <Field label="Base DN" dir="ltr" value={ldap.baseDn} onChange={(e) => setLdap({ baseDn: e.target.value })} />
              </Grid2>
              <Grid2>
                <Field label="Bind DN (حساب سرویس)" dir="ltr" value={ldap.bindDn} onChange={(e) => setLdap({ bindDn: e.target.value })} />
                <Field label="رمز حساب سرویس" type="password" dir="ltr" autoComplete="off" value={secrets.ldapBindPassword ?? ''} onChange={(e) => setSecrets({ ...secrets, ldapBindPassword: e.target.value })} hint={secretHint(ldap.bindPasswordSet)} />
              </Grid2>
              <Field label="فیلتر کاربران" dir="ltr" value={ldap.userFilter} onChange={(e) => setLdap({ userFilter: e.target.value })} />
              <Grid2>
                <Field label="فیلتر گروه‌ها" dir="ltr" value={ldap.groupFilter} onChange={(e) => setLdap({ groupFilter: e.target.value })} />
                <Field label="ویژگی مدیر" dir="ltr" value={ldap.managerAttribute} onChange={(e) => setLdap({ managerAttribute: e.target.value })} hint="مدیر مستقیم هر فرد برای صف تأیید و داشبورد تیم" />
              </Grid2>
              <Grid2>
                <Field label="فاصله همگام‌سازی (دقیقه)" type="number" min={5} dir="ltr" value={ldap.syncIntervalMin} onChange={(e) => setLdap({ syncIntervalMin: Number(e.target.value) })} />
                <div className="flex items-end pb-3"><Check label="اتصال رمزنگاری‌شده (LDAPS / StartTLS)" checked={ldap.tls} onChange={(v) => setLdap({ tls: v })} /></div>
              </Grid2>
            </div>
          </Card>
        )}
        {tab === 'scim' && (
          <Card title="SCIM 2.0" subtitle="ارائه‌دهنده هویت، کاربران و گروه‌ها را به‌صورت خودکار ایجاد، به‌روزرسانی و غیرفعال می‌کند.">
            <div className="flex flex-col gap-4">
              <Check label="SCIM فعال باشد" checked={f.scim.enabled} onChange={(v) => setF({ ...f, scim: { ...f.scim, enabled: v } })} />
              <CopyValue label="SCIM base URL" value={`${base}/scim/v2`} />
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={f.scim.tokenSet ? 'ok' : 'neutral'}>{f.scim.tokenSet ? 'توکن صادر شده است' : 'توکن صادر نشده'}</Badge>
                {writable && (
                  <Button size="sm" variant="secondary" disabled={action.busy} onClick={async () => { const r = await action.run(() => governance.rotateScimToken()); if (r.ok) setScimToken(r.value) }}>
                    {f.scim.tokenSet ? 'صدور توکن جدید' : 'صدور توکن'}
                  </Button>
                )}
              </div>
              {f.scim.tokenSet && <p className="text-[12px] text-muted">صدور توکن جدید، توکن قبلی را بلافاصله باطل می‌کند.</p>}
            </div>
          </Card>
        )}
      </fieldset>
      {writable && tab !== 'scim' && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={action.busy}>{action.busy ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}</Button>
          <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />
        </div>
      )}
      {tab === 'scim' && action.error && <Alert>{action.error}</Alert>}
      <Dialog open={!!scimToken} title="توکن SCIM" onClose={() => setScimToken(null)}>
        {scimToken && <SecretReveal secret={scimToken} onClose={() => setScimToken(null)} />}
      </Dialog>
    </form>
  )
}

function Mappings() {
  const { governance } = useGateway()
  const maps = useGovData((g) => g.mappings.list())
  const teams = useGovData((g) => g.teams())
  const levels = useGovData((g) => g.levels.list())
  const action = useAction()
  const writable = useWritable()
  const [f, setF] = useState<Mapping | null>(null)
  const teamName = (id: string | null) => (id ? teams.data?.find((t) => t.id === id)?.name ?? id : '—')
  const levelName = (id: string | null) => (id ? levels.data?.find((l) => l.id === id)?.name ?? id : '—')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!f || !f.match.trim()) return action.setError('الگوی تطبیق را وارد کنید.')
    if (!f.teamId && !f.levelId && !f.role) return action.setError('دست‌کم یکی از تیم، سطح یا نقش را تعیین کنید.')
    const r = await action.run(() => governance.mappings.save({ ...f, match: f.match.trim() }), 'نگاشت ذخیره شد. در همگام‌سازی بعدی اعمال می‌شود.')
    if (r.ok) setF(null)
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-[13px] text-muted">هر فرد بر اساس گروه‌ها یا ویژگی‌هایش در فهرست سازمانی به تیم، سطح و نقش نگاشت می‌شود. اگر چند نگاشت منطبق شود، بالاترین سطح و همه تیم‌ها اعمال می‌شوند.</p>
        {writable && <Button onClick={() => { action.setError(null); setF({ id: '', source: 'group', match: '', teamId: null, levelId: null, role: null }) }}>نگاشت جدید</Button>}
      </div>
      {maps.error && <Alert>{maps.error}</Alert>}
      {!f && <Notices error={action.error} notice={action.notice} onDismiss={() => action.setNotice(null)} />}
      <DataTable<Mapping>
        loading={maps.loading}
        rows={maps.data}
        rowKey={(m) => m.id}
        empty="نگاشتی تعریف نشده است."
        columns={[
          { key: 's', header: 'منبع', render: (m) => (m.source === 'group' ? 'گروه' : 'ویژگی') },
          { key: 'm', header: 'الگو', className: 'max-w-[320px]', render: (m) => <span dir="ltr" className="block truncate font-mono text-[12px]" title={m.match}>{m.match}</span> },
          { key: 't', header: 'تیم', render: (m) => teamName(m.teamId) },
          { key: 'l', header: 'سطح', render: (m) => levelName(m.levelId) },
          { key: 'r', header: 'نقش در کنسول', render: (m) => (m.role ? roleLabels[m.role] : '—') },
          {
            key: 'x',
            header: '',
            render: (m) =>
              writable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { action.setError(null); setF(m) }}>ویرایش</Button>
                  <Button size="sm" variant="danger" disabled={action.busy} onClick={() => action.confirmRun('این نگاشت حذف شود؟', () => governance.mappings.remove(m.id), 'نگاشت حذف شد.')}>حذف</Button>
                </div>
              ),
          },
        ]}
      />
      <Dialog open={!!f} title={f?.id ? 'ویرایش نگاشت' : 'نگاشت جدید'} onClose={() => setF(null)}>
        {f && (
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Select label="منبع" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value as Mapping['source'] })}>
              <option value="group">عضویت در گروه</option>
              <option value="attribute">ویژگی کاربر</option>
            </Select>
            <Field label={f.source === 'group' ? 'DN یا نام گروه' : 'ویژگی=مقدار (* مجاز است)'} dir="ltr" placeholder={f.source === 'group' ? 'CN=Finance,OU=Groups,DC=corp,DC=example,DC=ir' : 'department=مالی'} value={f.match} onChange={(e) => setF({ ...f, match: e.target.value })} />
            <Grid2>
              <Select label="تیم" value={f.teamId ?? ''} onChange={(e) => setF({ ...f, teamId: e.target.value || null })}>
                <option value="">بدون تغییر</option>
                {(teams.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
              <Select label="سطح سازمانی" value={f.levelId ?? ''} onChange={(e) => setF({ ...f, levelId: e.target.value || null })}>
                <option value="">بدون تغییر</option>
                {(levels.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
            </Grid2>
            <Select label="نقش در کنسول حکمرانی" value={f.role ?? ''} onChange={(e) => setF({ ...f, role: (e.target.value || null) as Role | null })}>
              <option value="">بدون نقش مدیریتی (فقط پورتال اعضا)</option>
              {allRoles.map((r) => <option key={r} value={r}>{roleLabels[r]}</option>)}
            </Select>
            {action.error && <Alert>{action.error}</Alert>}
            <FormActions busy={action.busy} submitLabel="ذخیره نگاشت" onCancel={() => setF(null)} />
          </form>
        )}
      </Dialog>
    </>
  )
}

export default function Identity() {
  const [tab, setTab] = useState<Tab>('sso')
  return (
    <>
      <PageHeader title="هویت و ورود یکپارچه" subtitle="اتصال به ارائه‌دهنده هویت سازمان، Active Directory و SCIM، و نگاشت گروه‌ها به تیم، سطح، مدیر و نقش." />
      <Tabs<Tab>
        label="بخش"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'sso', label: 'ورود یکپارچه' },
          { id: 'ldap', label: 'Active Directory / LDAP' },
          { id: 'scim', label: 'SCIM' },
          { id: 'mappings', label: 'نگاشت گروه‌ها و ویژگی‌ها' },
        ]}
      />
      {tab === 'mappings' ? <Mappings /> : <ConfigForms key={tab} tab={tab} />}
      <SyncCard />
    </>
  )
}
