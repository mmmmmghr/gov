import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex flex-col gap-2">
        <h1 className="font-fa-bold text-[32px] font-bold leading-normal text-ink">{title}</h1>
        <p className="text-[14px] leading-normal text-muted">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-[14px] sm:grid-cols-2 xl:grid-cols-4">{children}</div>
}

export function StatCard({ label, value, hint, tone = 'teal', loading }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'teal' | 'danger' | 'warn'; loading?: boolean }) {
  const toneClass = tone === 'danger' ? 'text-danger' : tone === 'warn' ? 'text-warn' : 'text-teal'
  return (
    <div className="flex min-h-[112px] flex-col gap-2 rounded-[12px] bg-white p-4">
      <p className="font-fa-bold text-[12px] font-bold text-muted">{label}</p>
      {loading ? (
        <span className="my-1 block h-7 w-24 animate-pulse rounded-md bg-canvas" aria-label="در حال بارگذاری" />
      ) : (
        <p className="font-fa-bold text-[27px] font-bold leading-normal text-ink">{value}</p>
      )}
      {hint !== undefined && <p className={`text-[11px] ${toneClass}`}>{hint}</p>}
    </div>
  )
}

export function Card({ title, subtitle, actions, children, className = '' }: { title?: string; subtitle?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col gap-3 rounded-[12px] bg-white p-5 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            {title && <h2 className="font-fa-bold text-[18px] font-bold text-ink">{title}</h2>}
            {subtitle && <p className="text-[12px] text-muted">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function SectionTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-fa-bold text-[19px] font-bold text-ink">{children}</h2>
      {actions}
    </div>
  )
}

export type Column<T> = { key: string; header: string; render: (row: T) => ReactNode; className?: string }

export function DataTable<T>({ columns, rows, rowKey, loading, empty = 'داده‌ای برای نمایش وجود ندارد.' }: { columns: Column<T>[]; rows: T[] | null; rowKey: (row: T) => string; loading?: boolean; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-[12px] bg-white">
      <table className="w-full min-w-[720px] border-collapse text-right">
        <thead>
          <tr className="bg-mint">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`h-[50px] px-3 font-fa-bold text-[12px] font-bold text-teal first:pr-5 last:pl-5 ${c.className ?? ''}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && !rows?.length
            ? Array.from({ length: 3 }, (_, i) => (
                <tr key={i} className="h-[58px]">
                  <td colSpan={columns.length} className="px-5">
                    <span className="block h-4 animate-pulse rounded bg-canvas" />
                  </td>
                </tr>
              ))
            : rows?.length
              ? rows.map((row) => (
                  <tr key={rowKey(row)} className="h-[58px] border-t border-canvas first:border-t-0">
                    {columns.map((c) => (
                      <td key={c.key} className={`px-3 text-[13px] text-ink first:pr-5 last:pl-5 ${c.className ?? ''}`}>
                        {c.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              : (
                  <tr>
                    <td colSpan={columns.length} className="px-5 py-10 text-center text-[13px] text-muted">
                      {empty}
                    </td>
                  </tr>
                )}
        </tbody>
      </table>
    </div>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; size?: 'md' | 'sm' }

export function Button({ variant = 'primary', size = 'md', className = '', ...props }: BtnProps) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-[12px] font-fa-bold font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50'
  const sizes = size === 'sm' ? 'h-8 rounded-[8px] px-3 text-[12px]' : 'h-[46px] px-5 text-[14px]'
  const variants = {
    primary: 'bg-teal text-white hover:bg-[#066a65] focus-visible:outline-teal',
    secondary: 'bg-mint text-teal hover:bg-[#d3eee9] focus-visible:outline-teal',
    danger: 'bg-[#fbeaec] text-danger hover:bg-[#f5d5d9] focus-visible:outline-danger',
    ghost: 'text-muted hover:bg-canvas hover:text-ink',
  }[variant]
  return <button type="button" className={`${base} ${sizes} ${variants} ${className}`} {...props} />
}

export function Badge({ tone, children }: { tone: 'ok' | 'warn' | 'danger' | 'neutral'; children: ReactNode }) {
  const cls = {
    ok: 'bg-mint text-teal',
    warn: 'bg-[#fdf1e1] text-warn',
    danger: 'bg-[#fbeaec] text-danger',
    neutral: 'bg-canvas text-muted',
  }[tone]
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 font-fa-bold text-[12px] font-bold ${cls}`}>{children}</span>
}

export function Alert({ tone = 'danger', children, action }: { tone?: 'danger' | 'info' | 'ok'; children: ReactNode; action?: ReactNode }) {
  const cls = tone === 'danger' ? 'bg-[#fbeaec] text-danger' : tone === 'ok' ? 'bg-mint text-teal' : 'bg-white text-muted'
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] px-4 py-3 text-[13px] ${cls}`}>
      <div>{children}</div>
      {action}
    </div>
  )
}

const fieldCls = 'h-[46px] w-full rounded-[10px] border border-line bg-canvas px-3 text-[14px] text-ink placeholder:text-muted focus:border-teal focus:bg-white focus:outline-none'

export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-fa-bold text-[12px] font-bold text-muted">
        {label}
      </label>
      <input id={id} className={fieldCls} {...props} />
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
    </div>
  )
}

export function Select({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-fa-bold text-[12px] font-bold text-muted">
        {label}
      </label>
      <select id={id} className={fieldCls} {...props}>
        {children}
      </select>
    </div>
  )
}

export function ModelPicker({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 font-fa-bold text-[12px] font-bold text-muted">مدل‌های مجاز (خالی = همه مدل‌ها)</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((m) => {
          const on = value.includes(m)
          return (
            <button
              key={m}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== m) : [...value, m])}
              className={`rounded-full border px-3 py-1.5 text-[12px] ${on ? 'border-teal bg-mint text-teal' : 'border-line bg-white text-muted hover:text-ink'}`}
              dir="ltr"
            >
              {m}
            </button>
          )
        })}
        {!options.length && <span className="text-[12px] text-muted">مدلی ثبت نشده است.</span>}
      </div>
    </fieldset>
  )
}

export function Dialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      dir="rtl"
      className="m-auto w-[min(560px,calc(100vw-32px))] rounded-[16px] bg-white p-0 text-ink backdrop:bg-nav/60"
    >
      <div className="flex flex-col gap-5 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-fa-bold text-[20px] font-bold">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="بستن">
            ✕
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Bar({ value, tone = 'teal' }: { value: number; tone?: 'teal' | 'danger' | 'warn' }) {
  const color = tone === 'danger' ? 'bg-danger' : tone === 'warn' ? 'bg-warn' : 'bg-teal'
  return (
    <div className="h-[7px] w-full overflow-hidden rounded-[3px] bg-canvas">
      <div className={`h-full rounded-[3px] ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 rounded-[12px] bg-white p-1">
      {tabs.map((t) => {
        const active = t.id === value
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={`flex h-10 items-center gap-2 rounded-[9px] px-4 text-[13px] transition-colors focus-visible:outline-teal ${active ? 'bg-nav-active font-fa-bold font-bold text-nav-active-text' : 'text-muted hover:bg-canvas hover:text-ink'}`}
          >
            {t.label}
            {t.count !== undefined && <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-white/15' : 'bg-canvas'}`}>{new Intl.NumberFormat('fa-IR').format(t.count)}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function TextArea({ label, hint, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-fa-bold text-[12px] font-bold text-muted">
        {label}
      </label>
      <textarea id={id} className="min-h-24 w-full rounded-[10px] border border-line bg-canvas p-3 text-[14px] text-ink placeholder:text-muted focus:border-teal focus:bg-white focus:outline-none" {...props} />
      {hint && <p className="text-[12px] text-muted">{hint}</p>}
    </div>
  )
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-ink">
      <input type="checkbox" className="size-4 accent-teal" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

export function FormActions({ busy, submitLabel, busyLabel = 'در حال ذخیره…', onCancel }: { busy: boolean; submitLabel: string; busyLabel?: string; onCancel: () => void }) {
  return (
    <div className="flex gap-2">
      <Button type="submit" disabled={busy}>
        {busy ? busyLabel : submitLabel}
      </Button>
      <Button variant="ghost" onClick={onCancel}>
        انصراف
      </Button>
    </div>
  )
}

export function SecretReveal({ secret, onClose, note = 'این مقدار فقط یک‌بار نمایش داده می‌شود؛ آن را در محل امن نگه دارید.' }: { secret: string; onClose: () => void; note?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="ok">{note}</Alert>
      <code dir="ltr" className="break-all rounded-[10px] bg-canvas p-3 font-mono text-[13px]">
        {secret}
      </code>
      <div className="flex gap-2">
        <Button onClick={() => navigator.clipboard.writeText(secret).then(() => setCopied(true))}>{copied ? 'کپی شد' : 'کپی کلید'}</Button>
        <Button variant="ghost" onClick={onClose}>
          بستن
        </Button>
      </div>
    </div>
  )
}

export function Grid2({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div>
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">{children}</div>
}

export function Notices({ error, notice, onDismiss }: { error: string | null; notice: string | null; onDismiss: () => void }) {
  if (error) return <Alert>{error}</Alert>
  if (notice)
    return (
      <Alert tone="ok" action={<Button size="sm" variant="ghost" onClick={onDismiss}>بستن</Button>}>
        {notice}
      </Alert>
    )
  return null
}
