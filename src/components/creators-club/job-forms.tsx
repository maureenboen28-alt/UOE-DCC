'use client'

import { useActionState, type ReactNode } from 'react'
import { SubmitButton } from '@/components/submit-button'
import {
  createClubJobAction, duplicateClubJobAction, assignClubCreatorAction,
  acceptOpenClubJobAction,
  suggestClubCreatorsAction,
  createClubCreatorAction,
  approveClubClientRequestAction, submitClubClientRequestAction,
  updateClubJobAction,
  decideClubAssignmentAction, checkInClubAssignmentAction, submitClubDeliverableAction,
  startClubReviewAction,
  reviewClubDeliverableAction, recordManualClubPaymentAction,
} from '@/modules/creators-club/actions'
import type { ClubActionState, ClubSuggestionState } from '@/modules/creators-club/actions'

type Action = (state: ClubActionState, form: FormData) => Promise<ClubActionState>

function Form({ action, submit, children, className = 'card space-y-3' }: {
  action: Action; submit: string; children: ReactNode; className?: string
}) {
  const [state, formAction] = useActionState(action, {})
  return <form action={formAction} className={className}>
    {children}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.success && <p className="text-sm text-emerald-800" role="status">{state.message}</p>}
    <SubmitButton>{submit}</SubmitButton>
  </form>
}

export function ClubJobCreateForm() {
  return <Form action={createClubJobAction} submit="Create job">
    <h2>Create filming or content job</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor="club-title">Title</label><input className="input" id="club-title" name="title" minLength={3} maxLength={120} required /></div>
      <div><label className="label" htmlFor="club-type">Job type</label><input className="input" id="club-type" name="type" maxLength={80} placeholder="Photography, filming, editing" required /></div>
      <div><label className="label" htmlFor="club-requester">Requester/client</label><input className="input" id="club-requester" name="requester" maxLength={120} required /></div>
      <div><label className="label" htmlFor="club-venue">Venue</label><input className="input" id="club-venue" name="venue" maxLength={180} required /></div>
      <div><label className="label" htmlFor="club-starts">Start date and time</label><input className="input" id="club-starts" name="startsAt" type="datetime-local" required /></div>
      <div><label className="label" htmlFor="club-deadline">Delivery deadline</label><input className="input" id="club-deadline" name="deadline" type="datetime-local" required /></div>
      <div><label className="label" htmlFor="club-budget">Approved budget (KES)</label><input className="input" id="club-budget" name="budget" type="number" min="0" step="1" required /></div>
    </div>
    <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="isClientRequest" /> This came from a client or event request</label>
  </Form>
}

export function ClubClientRequestForm() {
  return <Form action={submitClubClientRequestAction} submit="Send request">
    <h2>Request content coverage</h2>
    <p className="text-sm text-slate-600">Your request will be reviewed by the Content Creators Club before it appears on the job board.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor="request-title">Event or request title</label><input className="input" id="request-title" name="title" minLength={3} maxLength={120} required /></div>
      <div><label className="label" htmlFor="request-type">Coverage needed</label><input className="input" id="request-type" name="type" maxLength={80} required /></div>
      <div><label className="label" htmlFor="requester">Requester/client name</label><input className="input" id="requester" name="requester" maxLength={120} required /></div>
      <div><label className="label" htmlFor="request-venue">Venue</label><input className="input" id="request-venue" name="venue" maxLength={180} required /></div>
      <div><label className="label" htmlFor="request-start">Event date and time</label><input className="input" id="request-start" name="startsAt" type="datetime-local" required /></div>
      <div><label className="label" htmlFor="request-deadline">Delivery deadline</label><input className="input" id="request-deadline" name="deadline" type="datetime-local" required /></div>
      <div><label className="label" htmlFor="request-budget">Proposed budget (KES)</label><input className="input" id="request-budget" name="budget" type="number" min="0" step="1" required /></div>
    </div>
  </Form>
}

export function CreatorOnboardingForm({ candidates, roles }: {
  candidates: Array<{ id: string; name: string; email: string }>
  roles: Array<{ id: string; name: string }>
}) {
  return <Form action={createClubCreatorAction} submit="Create creator profile">
    <h2>Add a creator</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor="creator-user">Existing user</label><select className="input" id="creator-user" name="userId" required><option value="">Choose user</option>{candidates.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.email}</option>)}</select></div>
      <div><label className="label" htmlFor="creator-phone">M-Pesa phone</label><input className="input" id="creator-phone" name="phone" type="tel" placeholder="07xx xxx xxx" maxLength={16} required /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="creator-equipment">Equipment owned (comma separated)</label><input className="input" id="creator-equipment" name="equipmentOwned" maxLength={500} placeholder="Camera, tripod, microphone" /></div>
    </div>
    <fieldset className="space-y-2"><legend className="label">Skills and roles</legend><div className="grid gap-2 sm:grid-cols-2">{roles.map((role) => <label key={role.id} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-3"><input type="checkbox" name="roleIds" value={role.id} />{role.name}</label>)}</div></fieldset>
  </Form>
}

export function ApproveClubRequestForm({ jobId }: { jobId: string }) {
  return <Form action={approveClubClientRequestAction} submit="Approve and open job" className="space-y-2">
    <input type="hidden" name="jobId" value={jobId} />
  </Form>
}

export function EditClubJobForm({ job }: { job: {
  id: string; title: string; type: string; requester: string; venue: string;
  startsAt: Date; deadline: Date; budget: number; isClientRequest: boolean
} }) {
  const localDateTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  return <Form action={updateClubJobAction} submit="Save job changes" className="card space-y-3">
    <h3>Edit job details</h3>
    <input type="hidden" name="jobId" value={job.id} />
    <div className="grid gap-3 sm:grid-cols-2">
      <input className="input" name="title" aria-label="Job title" defaultValue={job.title} minLength={3} maxLength={120} required />
      <input className="input" name="type" aria-label="Job type" defaultValue={job.type} maxLength={80} required />
      <input className="input" name="requester" aria-label="Requester" defaultValue={job.requester} maxLength={120} required />
      <input className="input" name="venue" aria-label="Venue" defaultValue={job.venue} maxLength={180} required />
      <input className="input" name="startsAt" aria-label="Start date and time" type="datetime-local" defaultValue={localDateTime(job.startsAt)} required />
      <input className="input" name="deadline" aria-label="Delivery deadline" type="datetime-local" defaultValue={localDateTime(job.deadline)} required />
      <input className="input" name="budget" aria-label="Budget in KES" type="number" min="0" step="1" defaultValue={job.budget} required />
    </div>
    <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="isClientRequest" defaultChecked={job.isClientRequest} /> Client or event request</label>
  </Form>
}

export function DuplicateClubJobForm({ jobId }: { jobId: string }) {
  return <Form action={duplicateClubJobAction} submit="Duplicate recurring job" className="space-y-2">
    <input type="hidden" name="jobId" value={jobId} />
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor={`duplicate-start-${jobId}`}>New start</label><input className="input" id={`duplicate-start-${jobId}`} name="startsAt" type="datetime-local" required /></div>
      <div><label className="label" htmlFor={`duplicate-deadline-${jobId}`}>New deadline</label><input className="input" id={`duplicate-deadline-${jobId}`} name="deadline" type="datetime-local" required /></div>
    </div>
  </Form>
}

export function OpenJobAcceptForm({ jobId, roles }: { jobId: string; roles: Array<{ id: string; name: string; defaultRate: number }> }) {
  if (!roles.length) return <p className="mt-3 text-sm text-slate-600">Your creator profile needs a role before you can accept this job.</p>
  return <Form action={acceptOpenClubJobAction} submit="Accept this job">
    <input type="hidden" name="jobId" value={jobId} />
    <label className="label" htmlFor={`open-job-role-${jobId}`}>Role and agreed rate (KES)</label>
    <select className="input" id={`open-job-role-${jobId}`} name="roleId" required>
      {roles.map((role) => <option key={role.id} value={role.id}>{role.name} — KES {role.defaultRate}</option>)}
    </select>
  </Form>
}

export function AssignClubCreatorForm({ jobId, creators, roles }: {
  jobId: string
  creators: Array<{ id: string; user: { name: string }; roleLinks: Array<{ roleId: string }> }>
  roles: Array<{ id: string; name: string; defaultRate: number }>
}) {
  return <Form action={assignClubCreatorAction} submit="Assign creator">
    <input type="hidden" name="jobId" value={jobId} />
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor={`assign-creator-${jobId}`}>Creator</label><select className="input" id={`assign-creator-${jobId}`} name="creatorId" required><option value="">Select creator</option>{creators.map((creator) => <option key={creator.id} value={creator.id}>{creator.user.name}</option>)}</select></div>
      <div><label className="label" htmlFor={`assign-role-${jobId}`}>Role</label><select className="input" id={`assign-role-${jobId}`} name="roleId" required><option value="">Select role</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></div>
      <div><label className="label" htmlFor={`assign-backup-${jobId}`}>Backup creator</label><select className="input" id={`assign-backup-${jobId}`} name="backupCreatorId"><option value="">None</option>{creators.map((creator) => <option key={creator.id} value={creator.id}>{creator.user.name}</option>)}</select></div>
      <div><label className="label" htmlFor={`assign-rate-${jobId}`}>Agreed amount (KES)</label><input className="input" id={`assign-rate-${jobId}`} name="agreedAmount" type="number" min="0" step="1" required /></div>
    </div>
  </Form>
}

export function SmartCreatorSuggestions({ jobId, roles }: { jobId: string; roles: Array<{ id: string; name: string }> }) {
  const [state, formAction] = useActionState<ClubSuggestionState, FormData>(suggestClubCreatorsAction, {})
  if (!roles.length) return null
  return <form action={formAction} className="space-y-2 rounded-lg border border-slate-200 p-3">
    <input type="hidden" name="jobId" value={jobId} />
    <label className="label" htmlFor={`suggest-role-${jobId}`}>Creator suggestions by role</label>
    <div className="flex flex-wrap gap-2">
      <select className="input max-w-64" id={`suggest-role-${jobId}`} name="roleId">{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select>
      <SubmitButton>Rank available creators</SubmitButton>
    </div>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.names && (state.names.length ? <ol className="list-decimal space-y-1 pl-5 text-sm">{state.names.map((name) => <li key={name}>{name}</li>)}</ol> : <p className="text-sm text-slate-600">No available creators match this role.</p>)}
  </form>
}

export function AssignmentDecisionForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={decideClubAssignmentAction} submit="Update assignment" className="flex flex-wrap gap-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <select className="input max-w-52" name="decision" aria-label="Assignment decision"><option value="ACCEPTED">Accept</option><option value="DECLINED">Decline</option></select>
  </Form>
}

export function CheckInForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={checkInClubAssignmentAction} submit="I've arrived" className="space-y-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
  </Form>
}

export function DeliverableSubmitForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={submitClubDeliverableAction} submit="Submit delivery">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <div><label className="label" htmlFor={`delivery-link-${assignmentId}`}>Delivery link (HTTPS)</label><input className="input" id={`delivery-link-${assignmentId}`} name="link" type="url" maxLength={500} required /></div>
    <div><label className="label" htmlFor={`delivery-note-${assignmentId}`}>Notes</label><textarea className="input" id={`delivery-note-${assignmentId}`} name="notes" rows={3} maxLength={1500} /></div>
  </Form>
}

export function ReviewDeliverableForm({ deliverableId }: { deliverableId: string }) {
  return <Form action={reviewClubDeliverableAction} submit="Save review">
    <input type="hidden" name="deliverableId" value={deliverableId} />
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <select className="input" name="decision" aria-label="Review decision"><option value="APPROVED">Approve</option><option value="REVISION_REQUESTED">Request revision</option></select>
      <input className="input" name="qualityScore" type="number" min="1" max="5" placeholder="Quality 1-5" />
      <input className="input" name="timelinessScore" type="number" min="1" max="5" placeholder="Timeliness 1-5" />
      <input className="input" name="professionalismScore" type="number" min="1" max="5" placeholder="Professionalism 1-5" />
    </div>
    <textarea className="input" name="comment" rows={3} minLength={2} maxLength={1000} required placeholder="Review comments" />
  </Form>
}

export function StartClubReviewForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={startClubReviewAction} submit="Start review" className="space-y-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
  </Form>
}

export function ManualPaymentForm({ assignmentId, agreedAmount }: { assignmentId: string; agreedAmount: number }) {
  return <Form action={recordManualClubPaymentAction} submit="Record payment">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <div className="grid gap-3 sm:grid-cols-2">
      <input className="input" name="amount" type="number" min="0" step="1" defaultValue={agreedAmount} aria-label="Payment amount" required />
      <select className="input" name="method" aria-label="Payment method"><option value="CASH">Cash</option><option value="MPESA">M-Pesa (manual)</option><option value="BANK">Bank</option><option value="OTHER">Other</option></select>
      <input className="input" name="mpesaReceipt" maxLength={80} placeholder="M-Pesa receipt" />
      <input className="input" name="phone" maxLength={20} placeholder="Phone" />
      <input className="input" name="reference" maxLength={120} placeholder="Reference" />
    </div>
    <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="paid" /> Confirm payment has been received/paid</label>
  </Form>
}
