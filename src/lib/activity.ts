import type { Activity, SpendLog } from './types'

function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function emptyDays(days: number) {
  const out: string[] = []
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) out.push(dayKey(new Date(now.getTime() - i * 86400000)))
  return out
}

/** Aggregates raw spend logs into the same shape as LiteLLM daily activity. */
export function activityFromLogs(logs: SpendLog[], days: number, sampled: boolean): Activity {
  const daily = new Map(emptyDays(days).map((d) => [d, { date: d, spend: 0, requests: 0, failed: 0, tokens: 0 }]))
  const models = new Map<string, { model: string; spend: number; requests: number; tokens: number }>()
  const totals = { spend: 0, requests: 0, failed: 0, tokens: 0 }
  for (const l of logs) {
    const p = daily.get(dayKey(new Date(l.startTime)))
    if (!p) continue
    p.spend += l.spend
    p.requests += 1
    p.tokens += l.tokens
    if (l.status === 'failure') p.failed += 1
    const m = models.get(l.model) ?? { model: l.model, spend: 0, requests: 0, tokens: 0 }
    m.spend += l.spend
    m.requests += 1
    m.tokens += l.tokens
    models.set(l.model, m)
    totals.spend += l.spend
    totals.requests += 1
    totals.tokens += l.tokens
    if (l.status === 'failure') totals.failed += 1
  }
  return { daily: [...daily.values()], byModel: [...models.values()].sort((a, b) => b.requests - a.requests), totals, sampled }
}
