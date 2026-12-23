import { DashboardApp } from '@/components/dashboard-app'
import { getDashboardSession } from '@/lib/session'

export default async function Page() {
  const session = await getDashboardSession()
  return <DashboardApp key={session?.user.id ?? 'signed-out'} initialSession={session} />
}
