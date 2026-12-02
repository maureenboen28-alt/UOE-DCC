import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireClubActor } from '@/modules/creators-club/service'
import { PDFDocument, StandardFonts } from 'pdf-lib'

export async function GET(request: Request) {
  const { actor, roles } = await requireClubActor()
  if (!roles.includes('CREATOR')) return NextResponse.json({ error: 'Creator access is required.' }, { status: 403 })
  const creator = await prisma.clubCreator.findUnique({ where: { userId: actor.id }, include: { payments: { where: { status: 'PAID' }, orderBy: { paidAt: 'desc' }, take: 5000, include: { assignment: { include: { job: { select: { title: true } } } } } } } })
  const rows = [['Date', 'Job', 'M-Pesa receipt', 'Amount KES'], ...(creator?.payments.map((payment) => [payment.paidAt?.toISOString() || '', payment.assignment.job.title, payment.mpesaReceipt || payment.reference || '', String(payment.amount)]) ?? [])]
  if (new URL(request.url).searchParams.get('format') === 'pdf') {
    const pdf = await PDFDocument.create()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    let page = pdf.addPage()
    let y = page.getHeight() - 40
    page.drawText(`Creators Club earnings statement - ${actor.name}`, { x: 32, y, size: 14, font })
    y -= 24
    for (const row of rows) {
      const line = row.join(' | ').replace(/[\r\n]/g, ' ').slice(0, 140)
      if (y < 40) { page = pdf.addPage(); y = page.getHeight() - 40 }
      page.drawText(line, { x: 30, y, size: 8, font, maxWidth: page.getWidth() - 60 })
      y -= 14
    }
    let binary = ''
    for (const byte of await pdf.save()) binary += String.fromCharCode(byte)
    return new NextResponse(binary, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="creators-club-earnings.pdf"', 'Cache-Control': 'private, no-store' } })
  }
  const csv = rows.map((row) => row.map((value) => { const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value; return `"${safe.replace(/"/g, '""')}"` }).join(',')).join('\r\n')
  return new NextResponse(`\uFEFF${csv}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="creators-club-earnings.csv"' } })
}
