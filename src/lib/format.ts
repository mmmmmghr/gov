const faNum = new Intl.NumberFormat('fa-IR')
const faDec = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })

export function n(value: number) {
  return faNum.format(Math.round(value))
}

export function dec(value: number) {
  return faDec.format(value)
}

export function pct(value: number) {
  return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value)}٪`
}

/** LiteLLM reports spend in USD; show Toman when an exchange rate is configured. */
export function money(usd: number, rate: number) {
  if (rate > 0) return `${faNum.format(Math.round((usd * rate) / 1000) * 1000)} تومان`
  const digits = usd !== 0 && Math.abs(usd) < 1 ? 4 : 2
  return `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: Math.abs(usd) < 1 ? 0 : 2 }).format(usd)}`
}

export function relativeTime(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (!Number.isFinite(diff)) return '—'
  if (diff < 60) return 'همین حالا'
  if (diff < 3600) return `${n(diff / 60)} دقیقه پیش`
  if (diff < 86400) return `${n(diff / 3600)} ساعت پیش`
  return `${n(diff / 86400)} روز پیش`
}

export function dateTime(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(d)
}

export const providerLabel: Record<string, string> = {
  openai: 'OpenAI',
  azure: 'Azure OpenAI',
  anthropic: 'Anthropic',
  gemini: 'Google',
  vertex_ai: 'Google Vertex',
  bedrock: 'AWS Bedrock',
  mistral: 'Mistral',
  groq: 'Groq',
  deepseek: 'DeepSeek',
  ollama: 'زیرساخت داخلی',
  ollama_chat: 'زیرساخت داخلی',
  vllm: 'زیرساخت داخلی',
  hosted_vllm: 'زیرساخت داخلی',
  lm_studio: 'زیرساخت داخلی',
}

export const localProviders = new Set(['ollama', 'ollama_chat', 'vllm', 'hosted_vllm', 'lm_studio', 'llamafile', 'xinference'])

export function isLocal(provider: string, apiBase: string | null) {
  if (localProviders.has(provider)) return true
  return !!apiBase && /(localhost|127\.0\.0\.1|10\.\d+|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(apiBase)
}

/** Parses an optional numeric form field. */
export function numOrNull(v: string): number | null {
  if (v.trim() === '') return null
  const x = Number(v)
  return Number.isFinite(x) ? x : null
}

export const roleLabel: Record<string, string> = {
  proxy_admin: 'مدیر کل',
  proxy_admin_viewer: 'ناظر (فقط مشاهده)',
  internal_user: 'کاربر داخلی',
  internal_user_viewer: 'کاربر داخلی (فقط مشاهده)',
  org_admin: 'مدیر سازمان',
  admin: 'مدیر تیم',
  user: 'عضو تیم',
}

export const durationLabel: Record<string, string> = { '1d': 'روزانه', '7d': 'هفتگی', '30d': 'ماهانه', '1mo': 'ماهانه' }
