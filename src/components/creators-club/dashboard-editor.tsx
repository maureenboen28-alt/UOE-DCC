'use client'

import { useActionState, useEffect, useState } from 'react'
import { SubmitButton } from '@/components/submit-button'
import { saveClubDashboardAction } from '@/modules/creators-club/actions'
import type { DashboardConfigActionState } from '@/modules/creators-club/actions'
import type { ClubDashboardConfig } from '@/modules/creators-club/dashboard-config'

const inputClass = 'min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900'
const labelClass = 'mb-1 block text-xs font-medium text-slate-600'

export function DashboardEditor({ initialConfig }: { initialConfig: ClubDashboardConfig }) {
  const [config, setConfig] = useState(initialConfig)
  const [open, setOpen] = useState(false)
  const [state, formAction] = useActionState<DashboardConfigActionState, FormData>(saveClubDashboardAction, {})
  // The save action is the external event that closes the editor after success.
  useEffect(() => { if (state.success) setOpen(false) }, [state.success])

  const updateMetric = (index: number, field: 'label' | 'value' | 'note', value: string) => setConfig((current) => ({
    ...current, metrics: current.metrics.map((item, i) => i === index ? { ...item, [field]: value } : item),
  }))
  const updateLabel = (field: keyof ClubDashboardConfig['labels'], value: string) => setConfig((current) => ({
    ...current, labels: { ...current.labels, [field]: value },
  }))
  const updateScheduleDay = (index: number, value: string) => setConfig((current) => ({
    ...current, schedule: current.schedule.map((day, i) => i === index ? { ...day, day: value } : day),
  }))
  const updateScheduleItem = (dayIndex: number, itemIndex: number, field: 'title' | 'detail' | 'highlight', value: string | boolean) => setConfig((current) => ({
    ...current, schedule: current.schedule.map((day, i) => i === dayIndex ? {
      ...day, items: day.items.map((item, j) => j === itemIndex ? { ...item, [field]: value } : item),
    } : day),
  }))
  const updatePayment = (index: number, field: 'label' | 'count', value: string) => setConfig((current) => ({
    ...current, payments: current.payments.map((item, i) => i === index ? { ...item, [field]: value } : item),
  }))
  const updateWorkload = (index: number, field: 'name' | 'jobs' | 'progress', value: string) => setConfig((current) => ({
    ...current, workload: current.workload.map((item, i) => i === index ? { ...item, [field]: field === 'name' ? value : Number(value) } : item),
  }))
  const updateBudget = (index: number, field: 'name' | 'remaining' | 'progress', value: string) => setConfig((current) => ({
    ...current, budgets: current.budgets.map((item, i) => i === index ? { ...item, [field]: field === 'progress' ? Number(value) : value } : item),
  }))
  const updateLeader = (index: number, field: 'name' | 'rating', value: string) => setConfig((current) => ({
    ...current, leaderboard: current.leaderboard.map((item, i) => i === index ? { ...item, [field]: value } : item),
  }))

  return <div>
    <button type="button" onClick={() => setOpen((value) => !value)} className="inline-flex min-h-11 items-center rounded-xl border border-[#d8deed] bg-white px-4 text-sm font-semibold text-[#19266b] hover:bg-slate-50">
      {open ? 'Close editor' : 'Edit dashboard'}
    </button>
    {open && <form action={formAction} className="mt-4 space-y-5 rounded-2xl border border-[#dce2ef] bg-white p-4 shadow-sm sm:p-6">
      <input type="hidden" name="configJson" value={JSON.stringify(config)} />
      <div><h2 className="mb-1 text-lg font-bold text-[#19266b]">Edit dashboard fields</h2><p className="text-sm text-slate-600">Changes are saved for everyone with dashboard access and recorded in the audit log.</p></div>

      <fieldset className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-3"><legend className="font-semibold text-[#19266b]">Dashboard headings and labels</legend>
        {(Object.keys(config.labels) as Array<keyof ClubDashboardConfig['labels']>).map((field) => <label key={field}>
          <span className={labelClass}>{field.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}</span>
          <input className={inputClass} value={config.labels[field]} maxLength={80} onChange={(e) => updateLabel(field, e.target.value)} />
        </label>)}
      </fieldset>

      <fieldset className="space-y-3"><legend className="mb-2 font-semibold text-[#19266b]">Summary cards</legend>
        {config.metrics.map((item, i) => <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
          <label><span className={labelClass}>Card {i + 1} label</span><input className={inputClass} value={item.label} maxLength={80} onChange={(e) => updateMetric(i, 'label', e.target.value)} /></label>
          <label><span className={labelClass}>Value</span><input className={inputClass} value={item.value} maxLength={80} onChange={(e) => updateMetric(i, 'value', e.target.value)} /></label>
          <label><span className={labelClass}>Note</span><input className={inputClass} value={item.note} maxLength={120} onChange={(e) => updateMetric(i, 'note', e.target.value)} /></label>
        </div>)}
      </fieldset>

      <fieldset className="space-y-3"><legend className="mb-2 font-semibold text-[#19266b]">Shoot schedule</legend>
        {config.schedule.map((day, i) => <div key={i} className="space-y-2 rounded-xl bg-slate-50 p-3">
          <label className="block max-w-40"><span className={labelClass}>Day</span><input className={inputClass} value={day.day} maxLength={80} onChange={(e) => updateScheduleDay(i, e.target.value)} /></label>
          {day.items.map((item, j) => <div key={j} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <label><span className={labelClass}>Event {j + 1}</span><input className={inputClass} value={item.title} maxLength={80} onChange={(e) => updateScheduleItem(i, j, 'title', e.target.value)} /></label>
            <label><span className={labelClass}>Details</span><input className={inputClass} value={item.detail} maxLength={100} onChange={(e) => updateScheduleItem(i, j, 'detail', e.target.value)} /></label>
            <label className="flex min-h-10 items-center gap-2 self-end text-sm"><input type="checkbox" checked={item.highlight} onChange={(e) => updateScheduleItem(i, j, 'highlight', e.target.checked)} /> Highlight</label>
          </div>)}
        </div>)}
      </fieldset>

      <fieldset className="space-y-2"><legend className="mb-2 font-semibold text-[#19266b]">Payment pipeline</legend>
        {config.payments.map((item, i) => <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
          <label><span className={labelClass}>Row label</span><input className={inputClass} value={item.label} maxLength={80} onChange={(e) => updatePayment(i, 'label', e.target.value)} /></label>
          <label><span className={labelClass}>Count</span><input className={inputClass} value={item.count} maxLength={12} onChange={(e) => updatePayment(i, 'count', e.target.value)} /></label>
        </div>)}
      </fieldset>

      <fieldset className="space-y-2"><legend className="mb-2 font-semibold text-[#19266b]">Creator workload</legend>
        {config.workload.map((item, i) => <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
          <label><span className={labelClass}>Creator label</span><input className={inputClass} value={item.name} maxLength={80} onChange={(e) => updateWorkload(i, 'name', e.target.value)} /></label>
          <label><span className={labelClass}>Jobs</span><input className={inputClass} type="number" min="0" max="999" value={item.jobs} onChange={(e) => updateWorkload(i, 'jobs', e.target.value)} /></label>
          <label><span className={labelClass}>Bar fill (%)</span><input className={inputClass} type="number" min="0" max="100" value={item.progress} onChange={(e) => updateWorkload(i, 'progress', e.target.value)} /></label>
        </div>)}
      </fieldset>

      <fieldset className="space-y-2"><legend className="mb-2 font-semibold text-[#19266b]">Budget buckets</legend>
        {config.budgets.map((item, i) => <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-3">
          <label><span className={labelClass}>Bucket name</span><input className={inputClass} value={item.name} maxLength={80} onChange={(e) => updateBudget(i, 'name', e.target.value)} /></label>
          <label><span className={labelClass}>Remaining text</span><input className={inputClass} value={item.remaining} maxLength={80} onChange={(e) => updateBudget(i, 'remaining', e.target.value)} /></label>
          <label><span className={labelClass}>Bar fill (%)</span><input className={inputClass} type="number" min="0" max="100" value={item.progress} onChange={(e) => updateBudget(i, 'progress', e.target.value)} /></label>
        </div>)}
      </fieldset>

      <fieldset className="space-y-2"><legend className="mb-2 font-semibold text-[#19266b]">Leaderboard</legend>
        {config.leaderboard.map((item, i) => <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
          <label><span className={labelClass}>Rank {i + 1} creator</span><input className={inputClass} value={item.name} maxLength={80} onChange={(e) => updateLeader(i, 'name', e.target.value)} /></label>
          <label><span className={labelClass}>Rating</span><input className={inputClass} value={item.rating} maxLength={8} onChange={(e) => updateLeader(i, 'rating', e.target.value)} /></label>
        </div>)}
        <label className="block max-w-md"><span className={labelClass}>Creator of the Month</span><input className={inputClass} value={config.creatorOfMonth} maxLength={80} onChange={(e) => setConfig((current) => ({ ...current, creatorOfMonth: e.target.value }))} /></label>
      </fieldset>

      {state.error && <p className="error" role="alert">{state.error}</p>}
      {state.success && <p className="text-sm font-medium text-emerald-700" role="status">Dashboard saved.</p>}
      <div className="flex flex-wrap gap-2"><SubmitButton>Save dashboard</SubmitButton><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>}
  </div>
}
