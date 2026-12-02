import { clubExportTables } from '@/modules/creators-club/export-service'
import { requireClubActor } from '@/modules/creators-club/service'
import { canManageClubJobs, canManageClubPayments, canViewAllClubJobs } from '@/modules/creators-club/rules'

export const dynamic = 'force-dynamic'

const labels: Record<(typeof clubExportTables)[number], string> = { creators: 'Creators', roles: 'Creator roles', jobs: 'Jobs', assignments: 'Assignments', deliverables: 'Deliverables', payments: 'Creator payments', 'incoming-payments': 'Incoming payments', budgets: 'Budgets', allocations: 'Budget allocations', expenses: 'Expenses', disbursements: 'School disbursements', equipment: 'Equipment', 'equipment-logs': 'Equipment logs', audit: 'Audit log', notifications: 'My notifications' }

export default async function ClubExportPage() {
  const { roles } = await requireClubActor()
  const allJobs = canViewAllClubJobs(roles)
  const finance = canManageClubPayments(roles)
  const admin = canManageClubJobs(roles)
  const available = clubExportTables.filter((table) => {
    if (['incoming-payments', 'budgets', 'allocations', 'expenses', 'disbursements'].includes(table)) return finance
    if (['creators', 'equipment', 'equipment-logs'].includes(table)) return admin
    if (table === 'audit') return allJobs
    return true
  })
  return <div className="space-y-5"><header><h1>Export Creators Club data</h1><p className="mt-2 text-slate-600">Exports follow your access permissions. Download 500 rows per page and change the page number for larger tables.</p></header><section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{available.map((table) => <form key={table} action="/creators-club/export/download" method="get" className="flex items-center justify-between gap-2 rounded-xl border bg-white p-4"><input type="hidden" name="table" value={table}/><label className="font-semibold text-[#19266b]">{labels[table]}<span className="sr-only"> CSV export</span></label><input aria-label={`${labels[table]} export page number`} className="w-16 rounded border p-2 text-sm" type="number" min="1" name="page" defaultValue="1"/><button className="rounded border px-3 py-2 text-sm">CSV</button></form>)}</section></div>
}
