import { NextResponse } from 'next/server'
import { clubExportTables, getClubExportRows } from '@/modules/creators-club/export-service'

function csvCell(value: unknown) {
  let text = value instanceof Date ? value.toISOString() : typeof value === 'string' ? value : value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (/^[\s]*[=+@\-]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url)
    const table = url.searchParams.get('table')
    if (!table || !clubExportTables.includes(table as (typeof clubExportTables)[number])) return NextResponse.json({ error: 'Choose a supported export table.' }, { status: 400 })
    const page = Math.max(1, Math.min(10_000, Number(url.searchParams.get('page') || 1)))
    const pageSize = Math.max(1, Math.min(500, Number(url.searchParams.get('pageSize') || 500)))
    if (!Number.isInteger(page) || !Number.isInteger(pageSize)) return NextResponse.json({ error: 'Invalid page.' }, { status: 400 })
    const rows = await getClubExportRows(table as (typeof clubExportTables)[number], page, pageSize)
    const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))].filter((key) => !['rawCallback', 'passwordHash'].includes(key))
    const content = [headers.map(csvCell).join(','), ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(','))].join('\r\n')
    const headersOut = new Headers({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="creators-club-${table}-page-${page}.csv"`, 'Cache-Control': 'private, no-store' })
    if (rows.length === pageSize) headersOut.set('X-Next-Page', String(page + 1))
    return new NextResponse(`\uFEFF${content}`, { headers: headersOut })
  } catch {
    return NextResponse.json({ error: 'You do not have access to this export or it could not be generated.' }, { status: 403 })
  }
}
