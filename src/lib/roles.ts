import type { Role } from './gov-types'

export const roleLabels: Record<Role, string> = {
  owner: 'مالک سازمان',
  platform_admin: 'مدیر پلتفرم',
  risk_officer: 'مسئول ریسک و انطباق',
  finance: 'مدیر مالی',
  manager: 'مدیر میانی',
  auditor: 'حسابرس (فقط‌خواندنی)',
}
export const allRoles = Object.keys(roleLabels) as Role[]

/**
 * Service role names (contract v1) mapped to console roles. `policy_admin` is the legacy name of
 * `risk_officer`. `member` and unknown roles grant no console access.
 */
const serviceRoleMap: Record<string, Role> = {
  owner: 'owner',
  platform_admin: 'platform_admin',
  risk_officer: 'risk_officer',
  policy_admin: 'risk_officer',
  finance: 'finance',
  manager: 'manager',
  auditor: 'auditor',
}

export function toConsoleRole(value: unknown): Role | null {
  return typeof value === 'string' ? (serviceRoleMap[value] ?? null) : null
}

export function consoleRoles(serviceRoles: unknown): Role[] {
  const list = Array.isArray(serviceRoles) ? serviceRoles : typeof serviceRoles === 'string' ? [serviceRoles] : []
  return allRoles.filter((r) => list.some((s) => serviceRoleMap[String(s)] === r))
}

/** Highest-ranked role, used for labels and data scoping. */
export function primaryRole(roles: Role[]): Role | null {
  return allRoles.find((r) => roles.includes(r)) ?? null
}

export function hasAnyRole(roles: Role[], allowed: Role[]) {
  return roles.some((r) => allowed.includes(r))
}

const ALL = allRoles
/** Roles the service lets through the gateway admin proxy (/v1/admin/gateway/*): platform_admin only. */
export const gatewayRoles: Role[] = ['platform_admin']

type PageDef = { id: string; label: string; view: Role[]; write: Role[] }

export const navGroups: { label: string; pages: PageDef[] }[] = [
  {
    label: 'پایش',
    pages: [
      { id: 'overview', label: 'نمای کلی', view: ALL, write: [] },
      { id: 'manager', label: 'داشبورد تیم', view: ['owner', 'manager'], write: ['owner', 'manager'] },
      { id: 'copilot', label: 'دستیار هوش مصنوعی', view: ALL, write: ['owner', 'risk_officer'] },
    ],
  },
  {
    label: 'حکمرانی و ریسک',
    pages: [
      { id: 'policies', label: 'سیاست‌ها و پروژه‌ها', view: ['owner', 'risk_officer', 'auditor'], write: ['owner', 'risk_officer'] },
      { id: 'levels', label: 'سطوح و ماتریس ریسک', view: ['owner', 'risk_officer', 'platform_admin', 'auditor'], write: ['owner', 'risk_officer'] },
      { id: 'gatekeeper', label: 'دروازه‌بان', view: ['owner', 'risk_officer', 'platform_admin', 'auditor'], write: ['owner', 'risk_officer', 'platform_admin'] },
      { id: 'approvals', label: 'تأییدها و بدهی ریسک', view: ['owner', 'risk_officer', 'manager', 'auditor'], write: ['owner', 'risk_officer', 'manager'] },
      { id: 'audit', label: 'ردپای حسابرسی', view: ['owner', 'risk_officer', 'platform_admin', 'auditor'], write: ['owner', 'risk_officer', 'auditor'] },
    ],
  },
  {
    label: 'مالی',
    pages: [
      { id: 'finance', label: 'مالی و حسابداری', view: ['owner', 'finance', 'auditor'], write: ['owner', 'finance'] },
      { id: 'budget', label: 'هزینه و بودجه درگاه', view: gatewayRoles, write: gatewayRoles },
    ],
  },
  {
    label: 'زیرساخت',
    pages: [
      { id: 'inventory', label: 'فهرست سامانه‌های هوش مصنوعی', view: gatewayRoles, write: gatewayRoles },
      { id: 'access', label: 'دسترسی و تیم‌ها', view: gatewayRoles, write: gatewayRoles },
      { id: 'routing', label: 'مسیریابی و ارکستریشن', view: ['owner', 'platform_admin', 'risk_officer', 'auditor'], write: ['owner', 'platform_admin'] },
      { id: 'gateway', label: 'پیکربندی درگاه', view: gatewayRoles, write: gatewayRoles },
      { id: 'playground', label: 'محیط آزمایش', view: gatewayRoles, write: gatewayRoles },
    ],
  },
  {
    label: 'سازمان',
    pages: [
      { id: 'identity', label: 'هویت و ورود یکپارچه', view: ['owner', 'platform_admin'], write: ['owner', 'platform_admin'] },
      { id: 'settings', label: 'تنظیمات', view: ALL, write: ALL },
    ],
  },
]

export const pages = navGroups.flatMap((g) => g.pages)
export type PageId = string

export function canView(page: string, roles: Role[]) {
  return hasAnyRole(roles, pages.find((p) => p.id === page)?.view ?? [])
}
export function canWrite(page: string, roles: Role[]) {
  return hasAnyRole(roles, pages.find((p) => p.id === page)?.write ?? [])
}
