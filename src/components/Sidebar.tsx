import { useGateway } from '@/lib/gateway'
import type { Role } from '@/lib/gov-types'
import { allRoles, canView, navGroups, roleLabels } from '@/lib/roles'

export default function Sidebar({ current, open, onNavigate }: { current: string; open: boolean; onNavigate: () => void }) {
  const { connection, prefs, me, role, roles, governance, switchDemoRole } = useGateway()
  const status = connection?.mode === 'service' ? 'متصل به بک‌اند' : connection?.mode === 'direct' ? 'حالت توسعه' : 'حالت نمایشی'
  return (
    <nav
      aria-label="ناوبری اصلی"
      className={`${open ? 'flex' : 'hidden'} w-full shrink-0 flex-col gap-[18px] bg-nav p-[22px] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[256px] lg:overflow-y-auto`}
    >
      <div className="hidden flex-col gap-[18px] lg:flex">
        <p className="font-fa-bold text-[25px] font-bold text-white" dir="ltr" style={{ textAlign: 'right' }}>
          AEGIS AI
        </p>
        <p className="font-fa-bold text-[10px] font-bold text-nav-sub">حکمرانی سازمانی هوش مصنوعی</p>
        <div className="h-px rounded-[3px] bg-nav-line" />
      </div>
      <p className="font-fa-bold text-[10px] font-bold text-nav-sub">{prefs.orgName} / فضای کاری</p>
      <div className="flex flex-col gap-5">
        {navGroups.map((g) => {
          const items = g.pages.filter((p) => canView(p.id, roles) || (p.id === 'settings' && !!connection))
          if (!items.length) return null
          return (
            <div key={g.label} className="flex flex-col gap-1.5">
              <p className="px-[10px] text-[11px] text-nav-sub">{g.label}</p>
              <ul className="flex flex-col gap-1">
                {items.map((p) => {
                  const active = p.id === current
                  return (
                    <li key={p.id}>
                      <a
                        href={`#/${p.id}`}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-[38px] items-center rounded-[7px] px-[10px] py-2 text-[14px] transition-colors focus-visible:outline-nav-active-text ${
                          active ? 'bg-nav-active font-fa-bold font-bold text-nav-active-text' : 'text-nav-text hover:bg-white/5'
                        }`}
                      >
                        {p.label}
                      </a>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
      <div className="mt-auto flex flex-col gap-2 rounded-[10px] bg-white/5 p-3 text-[12px] text-nav-text">
        <div className="flex flex-col gap-0.5">
          <span className="font-fa-bold text-[13px] font-bold text-white">{me?.name ?? '—'}</span>
          <span className="text-nav-sub">{role ? roleLabels[role] : 'بدون نقش در کنسول'}</span>
        </div>
        {governance.demo && (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-nav-sub">مشاهده به‌عنوان (نمایشی)</span>
            <select
              value={role ?? ''}
              onChange={(e) => switchDemoRole(e.target.value as Role)}
              className="h-8 rounded-[6px] border border-nav-line bg-nav px-2 text-[12px] text-nav-text focus:outline-none"
            >
              {allRoles.map((r) => (
                <option key={r} value={r}>
                  {roleLabels[r]}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex items-center gap-2 border-t border-nav-line pt-2">
          <span className={`size-2 shrink-0 rounded-full ${connection?.mode === 'service' ? 'bg-[#4fd1b5]' : connection?.mode === 'direct' ? 'bg-[#f08c6c]' : 'bg-[#e7b14a]'}`} aria-hidden />
          {status}
        </div>
      </div>
    </nav>
  )
}
