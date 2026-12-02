'use client'

import { useState } from 'react'

type Receipt = { storageKey: string; fileName: string; contentType: string; sizeBytes: number }

export function ReceiptUpload() {
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function upload(file?: File) {
    setReceipt(null)
    if (!file) return
    if (file.size > 10 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      setStatus('Choose a PDF, JPEG or PNG file under 10 MB.')
      return
    }
    setBusy(true); setStatus('Preparing secure upload…')
    try {
      const prepared = await fetch('/api/creators-club/finance/receipts/upload-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName: file.name, contentType: file.type, sizeBytes: file.size }) })
      const data = await prepared.json()
      if (!prepared.ok) throw new Error(data.error || 'Could not prepare upload.')
      setStatus('Uploading receipt…')
      const uploaded = await fetch(data.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file })
      if (!uploaded.ok) throw new Error('Private receipt upload failed.')
      setReceipt({ storageKey: data.storageKey, fileName: data.fileName, contentType: data.contentType, sizeBytes: file.size })
      setStatus(`Private receipt ready: ${file.name}`)
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Upload failed.') }
    finally { setBusy(false) }
  }

  return <div className="space-y-1"><label className="block text-xs font-medium">Private receipt upload (PDF/JPEG/PNG, max 10 MB)<input className="mt-1 block w-full rounded border p-2" type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={(event) => void upload(event.target.files?.[0])}/></label><p aria-live="polite" className="text-xs text-slate-600">{status}</p>{receipt && <><input type="hidden" name="receiptStorageKey" value={receipt.storageKey}/><input type="hidden" name="receiptFileName" value={receipt.fileName}/><input type="hidden" name="receiptContentType" value={receipt.contentType}/><input type="hidden" name="receiptSizeBytes" value={receipt.sizeBytes}/></>}</div>
}
