import { useState } from 'react'
import { PageHeader, StatCard, StatGrid, Tabs } from '@/components/ui'
import { n } from '@/lib/format'
import { useGatewayData } from '@/lib/gateway'
import Keys from './access/Keys'
import { Customers, Organizations } from './access/Organizations'
import Teams from './access/Teams'
import Users from './access/Users'

type Tab = 'teams' | 'keys' | 'users' | 'orgs' | 'customers'

export default function Access() {
  const [tab, setTab] = useState<Tab>('teams')
  const teams = useGatewayData((g) => g.teams())
  const keys = useGatewayData((g) => g.keys())
  const users = useGatewayData((g) => g.users())
  const models = useGatewayData((g) => g.models())
  const modelNames = [...new Set((models.data ?? []).map((m) => m.name))]
  const keyList = keys.data ?? []

  return (
    <>
      <PageHeader title="دسترسی و تیم‌ها" subtitle="هویت کاربران سازمانی و دسترسی‌های محدودشده API را مدیریت کنید." />
      <StatGrid>
        <StatCard label="تیم‌ها" loading={!teams.data && teams.loading} value={n(teams.data?.length ?? 0)} hint={`${n((teams.data ?? []).filter((t) => !t.blocked).length)} فعال`} />
        <StatCard label="کلیدهای API" loading={!keys.data && keys.loading} value={n(keyList.length)} hint="دارای دامنه دسترسی" />
        <StatCard label="کاربران" loading={!users.data && users.loading} value={users.error ? '—' : n(users.data?.total ?? 0)} hint="فهرست کاربران درگاه مدل‌ها" />
        <StatCard label="مسدودشده" loading={!keys.data && keys.loading} value={n(keyList.filter((k) => k.blocked).length)} tone="warn" hint="کلیدهای معلق" />
      </StatGrid>
      <Tabs<Tab>
        label="بخش‌های دسترسی"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'teams', label: 'تیم‌ها', count: teams.data?.length },
          { id: 'keys', label: 'کلیدهای API', count: keys.data?.length },
          { id: 'users', label: 'کاربران', count: users.data?.total },
          { id: 'orgs', label: 'سازمان‌ها' },
          { id: 'customers', label: 'مشتریان نهایی' },
        ]}
      />
      {tab === 'teams' && <Teams modelNames={modelNames} />}
      {tab === 'keys' && <Keys modelNames={modelNames} />}
      {tab === 'users' && <Users modelNames={modelNames} />}
      {tab === 'orgs' && <Organizations modelNames={modelNames} />}
      {tab === 'customers' && <Customers />}
    </>
  )
}
