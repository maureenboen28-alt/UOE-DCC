import { NextResponse } from 'next/server'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { getClubFinanceWorkspace } from '@/modules/creators-club/finance-service'
import { prisma } from '@/lib/db'

function escapeCsv(value: string) {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export async function GET(request: Request) {
  try {
    await getClubFinanceWorkspace()
    const [payments, income, expenses, disbursements, allocations, allBudgets] = await Promise.all([
      prisma.clubPayment.findMany({ where: { status: { in: ['PAID', 'PENDING', 'FAILED', 'DISPUTED'] } }, orderBy: { initiatedAt: 'desc' }, take: 500, include: { creator: { include: { user: { select: { name: true } } } }, assignment: { include: { job: { select: { title: true } } } } } }),
      prisma.clubIncomingPayment.findMany({ orderBy: { receivedAt: 'desc' }, take: 500, select: { accountReference: true, amount: true, status: true, mpesaReceipt: true } }),
      prisma.clubExpense.findMany({ orderBy: { createdAt: 'desc' }, take: 5000, include: { budget: { select: { name: true, fiscalYear: true, category: true, allocated: true, reserved: true } } } }),
      prisma.clubSchoolDisbursement.findMany({ orderBy: { receivedAt: 'desc' }, take: 5000, include: { budget: { select: { name: true, fiscalYear: true } } } }),
      prisma.clubBudgetAllocation.findMany({ orderBy: { createdAt: 'desc' }, take: 5000, include: { budget: { select: { name: true, fiscalYear: true } } } }),
      prisma.clubBudget.findMany({ orderBy: { fiscalYear: 'desc' }, take: 5000, select: { name: true, fiscalYear: true, source: true, category: true, allocated: true, reserved: true } }),
    ])
    const rows = [['Budget', 'Year', 'Category', 'Allocated KES', 'Spent KES', 'Remaining KES', 'Expense', 'Amount KES', 'Status', 'Receipt']]
    for (const budget of allBudgets) rows.push([`Budget (${budget.source})`, String(budget.fiscalYear), budget.category, String(budget.allocated), String(budget.reserved), String(Math.max(0, budget.allocated - budget.reserved)), budget.name, '', '', ''])
    for (const item of allocations) rows.push(['Budget allocation', String(item.budget.fiscalYear), item.category, '', '', '', item.budget.name, String(item.amount), '', ''])
    for (const expense of expenses) rows.push([expense.budget.name, String(expense.budget.fiscalYear), expense.budget.category, String(expense.budget.allocated), String(expense.budget.reserved), String(Math.max(0, expense.budget.allocated - expense.budget.reserved)), expense.title, String(expense.amount), expense.status, expense.receiptUrl || ''])
    for (const item of disbursements) rows.push(['School disbursement', String(item.budget.fiscalYear), item.purpose, '', '', '', item.budget.name, String(item.amount), item.reference || '', item.receivedAt.toISOString()])
    for (const payment of payments) rows.push(['Creator payout', '', payment.creator.user.name, '', '', '', payment.assignment.job.title, String(payment.amount), payment.status, payment.mpesaReceipt || payment.reference || ''])
    for (const item of income) rows.push(['Incoming client payment', '', item.accountReference, '', '', '', '', String(item.amount), item.status, item.mpesaReceipt])
    const format = new URL(request.url).searchParams.get('format')
    if (format === 'pdf') {
      const pdf = await PDFDocument.create()
      const font = await pdf.embedFont(StandardFonts.Helvetica)
      let page = pdf.addPage()
      let y = page.getHeight() - 40
      for (const row of rows) {
        const line = row.join(' | ').replace(/[\r\n]/g, ' ').slice(0, 130)
        if (y < 40) { page = pdf.addPage(); y = page.getHeight() - 40 }
        page.drawText(line, { x: 30, y, size: 8, font, maxWidth: page.getWidth() - 60 })
        y -= 14
      }
      const bytes = await pdf.save()
      let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      return new NextResponse(binary, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="creators-club-finance.pdf"' } })
    }
    const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')
    return new NextResponse(`\uFEFF${csv}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="creators-club-finance.csv"' } })
  } catch {
    return NextResponse.json({ error: 'Finance export is unavailable.' }, { status: 403 })
  }
}
