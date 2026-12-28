import { useEffect, useState } from 'react'
import Sidebar from '@/components/Sidebar'
import { Card } from '@/components/ui'
import { GatewayProvider, WritableContext, useGateway } from '@/lib/gateway'
import { canView, canWrite, pages, roleLabels } from '@/lib/roles'
import Overview from '@/pages/Overview'
import Budget from '@/pages/Budget'
import Policies from '@/pages/Policies'
import Inventory from '@/pages/Inventory'
import Access from '@/pages/Access'
import Audit from '@/pages/Audit'
import Playground from '@/pages/Playground'
import Settings from '@/pages/Settings'
import GatewayConfig from '@/pages/GatewayConfig'
import Levels from '@/pages/Levels'
import Gatekeeper from '@/pages/Gatekeeper'
import Approvals from '@/pages/Approvals'
import Routing from '@/pages/Routing'
import Finance from '@/pages/Finance'
import Manager from '@/pages/Manager'
import Copilot from '@/pages/Copilot'
import Identity from '@/pages/Identity'

const components: Record<string, () => React.ReactNode> = {
  overview: Overview,
  manager: Manager,
  copilot: Copilot,
  policies: Policies,
  levels: Levels,
  gatekeeper: Gatekeeper,
  approvals: Approvals,
  audit: Audit,
  finance: Finance,
  budget: Budget,
  inventory: Inventory,
  access: Access,
  routing: Routing,
  gateway: GatewayConfig,
  playground: Playground,
  identity: Identity,
  settings: Settings,
}

function readRoute(): string {
  const id = window.location.hash.replace(/^#\/?/, '')
  return pages.find((p) => p.id === id)?.id ?? 'overview'
}

function Banners({ route }: { route: string }) {
  const { connection, sessionNotice, role, roles, meError } = useGateway()
  return (
    <>
      {sessionNotice && <div role="alert" className="rounded-[12px] bg-[#fbeaec] px-4 py-3 text-[13px] text-danger">{sessionNotice}</div>}
      {connection?.mode === 'service' && meError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#fbeaec] px-4 py-3 text-[13px] text-danger">
          <span>سرویس حکمرانی پاسخ نداد: {meError} تا برقراری دوباره، هیچ داده‌ای نمایش داده نمی‌شود و کنسول به داده‌های نمایشی برنمی‌گردد.</span>
          <a href="#/settings" className="font-fa-bold font-bold underline-offset-4 hover:underline">تنظیمات اتصال</a>
        </div>
      )}
      {!connection && route !== 'settings' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#f1dcb4] bg-[#fdf6e9] px-4 py-3 text-[13px] text-[#7a4a00]">
          <span>داده‌های این صفحه نمایشی هستند. برای نمایش داده‌های زنده، بک‌اند خود را متصل کنید.</span>
          <a href="#/settings" className="font-fa-bold font-bold text-teal underline-offset-4 hover:underline">
            اتصال به بک‌اند
          </a>
        </div>
      )}
      {connection?.mode === 'direct' && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#f3c9bd] bg-[#fdf0ec] px-4 py-3 text-[13px] text-[#8a2f14]">
          <span>حالت توسعه: کلید اصلی بک‌اند مستقیم از این مرورگر ارسال می‌شود. فقط در محیط آزمایشی استفاده کنید. بخش‌های حکمرانی در این حالت نمایشی هستند.</span>
          <a href="#/settings" className="font-fa-bold font-bold underline-offset-4 hover:underline">ورود سازمانی</a>
        </div>
      )}
      {role && canView(route, roles) && !canWrite(route, roles) && route !== 'overview' && (
        <div className="rounded-[12px] bg-white px-4 py-3 text-[13px] text-muted">نقش شما ({roleLabels[role]}) در این بخش فقط دسترسی مشاهده دارد.</div>
      )}
    </>
  )
}

function Shell() {
  const { connection, role, roles, meLoaded, meError } = useGateway()
  const [route, setRoute] = useState<string>(readRoute)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    document.title = `${pages.find((p) => p.id === route)?.label} · AEGIS AI`
  }, [route])

  const Page = components[route]
  // Settings stays reachable so a user without a role (or during an outage) can sign in again.
  const allowed = canView(route, roles) || (route === 'settings' && !!connection)

  return (
    <div dir="rtl" lang="fa" className="flex min-h-dvh flex-col bg-canvas text-ink lg:flex-row">
      <div className="flex items-center justify-between bg-nav px-5 py-4 lg:hidden">
        <span className="font-fa-bold text-[20px] font-bold text-white">AEGIS AI</span>
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-expanded={menuOpen}
          className="rounded-[7px] px-3 py-2 text-[14px] text-nav-text hover:bg-white/5"
        >
          {menuOpen ? 'بستن منو' : 'منو'}
        </button>
      </div>
      <Sidebar current={route} open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto flex max-w-[1136px] flex-col gap-[22px]">
          <Banners route={route} />
          <WritableContext.Provider value={canWrite(route, roles) || (route === 'settings' && !!connection)}>
            {!meLoaded ? (
              <p className="rounded-[12px] bg-white p-6 text-center text-[13px] text-muted">در حال بارگذاری…</p>
            ) : allowed ? (
              <Page key={route} />
            ) : (
              <Card title="دسترسی محدود">
                <p className="text-[14px] text-muted">
                  {role
                    ? `نقش «${roleLabels[role]}» به این بخش دسترسی ندارد. در صورت نیاز با مالک سازمان تماس بگیرید.`
                    : meError
                      ? 'تا وقتی پروفایل شما از سرویس حکمرانی دریافت نشود، دسترسی به کنسول بسته است.'
                      : 'حساب شما نقشی در کنسول حکمرانی ندارد. برای دریافت نقش (مثلاً حسابرس یا مدیر مالی) با مدیر پلتفرم تماس بگیرید.'}
                </p>
                <a href="#/overview" className="font-fa-bold text-[14px] font-bold text-teal hover:underline">بازگشت به نمای کلی</a>
              </Card>
            )}
          </WritableContext.Provider>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <GatewayProvider>
      <Shell />
    </GatewayProvider>
  )
}
