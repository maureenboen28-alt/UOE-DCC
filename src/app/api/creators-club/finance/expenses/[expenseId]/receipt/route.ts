import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireClubActor, ClubServiceError } from '@/modules/creators-club/service'
import { canManageClubPayments } from '@/modules/creators-club/rules'
import { clubExpenseReceiptStorage } from '@/modules/festivals/storage'

export async function GET(_request: Request, context: { params: Promise<{ expenseId: string }> }) {
  try {
    const { roles } = await requireClubActor()
    if (!canManageClubPayments(roles)) return NextResponse.json({ error: 'Finance access is required.' }, { status: 403 })
    const { expenseId } = await context.params
    const expense = await prisma.clubExpense.findUnique({ where: { id: expenseId }, select: { receiptStorageKey: true, receiptFileName: true, receiptContentType: true } })
    if (!expense?.receiptStorageKey || !expense.receiptFileName || !expense.receiptContentType) return NextResponse.json({ error: 'Receipt not found.' }, { status: 404 })
    const url = await clubExpenseReceiptStorage.createDownloadUrl({ storageKey: expense.receiptStorageKey, fileName: expense.receiptFileName, contentType: expense.receiptContentType })
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: error instanceof ClubServiceError ? error.message : 'Could not open receipt.' }, { status: 403 })
  }
}
