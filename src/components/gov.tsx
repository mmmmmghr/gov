import type { ReactNode } from 'react'
import { Badge, Button } from '@/components/ui'
import type { Decision, Severity } from '@/lib/gov-types'

export const decisionLabel: Record<Decision, string> = { allow: 'عبور آزاد', attest: 'پذیرش مسئولیت', approval: 'تأیید مدیر', block: 'مسدود' }
export const decisionTone: Record<Decision, 'ok' | 'warn' | 'danger' | 'neutral'> = { allow: 'ok', attest: 'warn', approval: 'warn', block: 'danger' }
export const severityLabel: Record<Severity, string> = { low: 'کم', medium: 'متوسط', high: 'زیاد', critical: 'بحرانی' }
export const severityTone: Record<Severity, 'ok' | 'warn' | 'danger' | 'neutral'> = { low: 'neutral', medium: 'warn', high: 'danger', critical: 'danger' }

export function DecisionBadge({ d }: { d: Decision }) {
  return <Badge tone={decisionTone[d]}>{decisionLabel[d]}</Badge>
}

export function SeverityBadge({ s }: { s: Severity }) {
  return <Badge tone={severityTone[s]}>{severityLabel[s]}</Badge>
}

export function scoreTone(score: number) {
  return score >= 70 ? 'text-danger' : score >= 40 ? 'text-warn' : 'text-teal'
}

export function Score({ value }: { value: number }) {
  return <span className={`font-fa-bold font-bold tabular-nums ${scoreTone(value)}`}>{new Intl.NumberFormat('fa-IR').format(value)}</span>
}

/** Horizontal 0–100 band showing the four decision zones of a level. */
export function RiskBands({ allow, attest, approval, marker }: { allow: number; attest: number; approval: number; marker?: number }) {
  const seg = [
    { w: allow, c: 'bg-teal', l: 'عبور آزاد' },
    { w: attest - allow, c: 'bg-[#e7b14a]', l: 'پذیرش مسئولیت' },
    { w: approval - attest, c: 'bg-[#e0803a]', l: 'تأیید مدیر' },
    { w: 100 - approval, c: 'bg-danger', l: 'مسدود' },
  ]
  return (
    <div className="relative" dir="ltr">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full" role="img" aria-label={`عبور تا ${allow}، پذیرش مسئولیت تا ${attest}، تأیید مدیر تا ${approval}، بالاتر مسدود`}>
        {seg.map((s) => (
          <div key={s.l} className={s.c} style={{ width: `${Math.max(0, s.w)}%` }} title={s.l} />
        ))}
      </div>
      {marker !== undefined && <div className="absolute -top-1 h-4.5 w-1 rounded-full bg-ink ring-2 ring-white" style={{ left: `calc(${Math.min(100, Math.max(0, marker))}% - 2px)` }} />}
    </div>
  )
}

export function BandLegend() {
  const items = [
    ['bg-teal', 'عبور آزاد'],
    ['bg-[#e7b14a]', 'پذیرش مسئولیت'],
    ['bg-[#e0803a]', 'تأیید مدیر'],
    ['bg-danger', 'مسدود'],
  ]
  return (
    <div className="flex flex-wrap gap-4 text-[12px] text-muted">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5">
          <span className={`size-2.5 rounded-full ${c}`} aria-hidden />
          {l}
        </span>
      ))}
    </div>
  )
}

export function Sparkline({ values, tone = 'teal' }: { values: number[]; tone?: 'teal' | 'danger' | 'warn' }) {
  const max = Math.max(...values, 1)
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${30 - (v / max) * 28}`).join(' ')
  const color = tone === 'danger' ? 'var(--color-danger)' : tone === 'warn' ? 'var(--color-warn)' : 'var(--color-teal)'
  return (
    <svg viewBox="0 0 100 32" className="h-8 w-24" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function ExportButtons({ onCsv, onXlsx, disabled }: { onCsv: () => void; onXlsx: () => void; disabled?: boolean }) {
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="secondary" onClick={onXlsx} disabled={disabled}>
        خروجی Excel
      </Button>
      <Button size="sm" variant="ghost" onClick={onCsv} disabled={disabled}>
        CSV
      </Button>
    </div>
  )
}

export function KeyValue({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-3 border-b border-canvas pb-2">
          <dt className="text-muted">{k}</dt>
          <dd className="text-left">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

export const toman = (v: number) => `${new Intl.NumberFormat('fa-IR').format(Math.round(v))} تومان`
export const compactToman = (v: number) =>
  v >= 1e9 ? `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v / 1e9)} میلیارد تومان` : v >= 1e6 ? `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v / 1e6)} میلیون تومان` : toman(v)
