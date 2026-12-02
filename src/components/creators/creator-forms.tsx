'use client'

import { useActionState, type ReactNode } from 'react'
import { SubmitButton } from '@/components/submit-button'
import {
  applyForCreatorOpportunityAction, createCreatorOpportunityAction, payCreatorAssignmentAction,
  respondToCreatorAssignmentAction, reviewCreatorApplicationAction, reviewCreatorDeliverableAction,
  reviewFollowerAccountAction, saveCreatorProfileAction, submitCreatorDeliverableAction,
  submitFollowerAccountAction, updateCreatorApplicationAction, withdrawCreatorApplicationAction,
} from '@/modules/creators/actions'
import type { CreatorActionState } from '@/modules/creators/actions'

type Action = (state: CreatorActionState, form: FormData) => Promise<CreatorActionState>

function Form({ action: serverAction, children, submit, className = 'card space-y-3' }: {
  action: Action; children: ReactNode; submit: string; className?: string
}) {
  const [state, action] = useActionState(serverAction, {})
  return <form action={action} className={className}>
    {children}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.success && <p className="text-sm text-emerald-800" role="status">{state.message}</p>}
    <SubmitButton>{submit}</SubmitButton>
  </form>
}

export function CreatorProfileForm({ profile }: {
  profile: { bio: string | null; skills: string[]; availability: string | null; portfolioUrl: string | null } | null
}) {
  return <Form action={saveCreatorProfileAction} submit="Save creator profile">
    <h2>My creator profile</h2>
    <div><label className="label" htmlFor="creator-bio">About your work</label>
      <textarea className="input" id="creator-bio" name="bio" rows={3} maxLength={600} defaultValue={profile?.bio ?? ''} /></div>
    <div><label className="label" htmlFor="creator-skills">Skills (comma-separated)</label>
      <input className="input" id="creator-skills" name="skills" maxLength={800} defaultValue={profile?.skills.join(', ') ?? ''} placeholder="Video, editing, photography" /></div>
    <div><label className="label" htmlFor="creator-availability">Availability</label>
      <input className="input" id="creator-availability" name="availability" maxLength={300} defaultValue={profile?.availability ?? ''} /></div>
    <div><label className="label" htmlFor="creator-portfolio">Portfolio link (HTTPS)</label>
      <input className="input" id="creator-portfolio" name="portfolioUrl" type="url" maxLength={500} defaultValue={profile?.portfolioUrl ?? ''} /></div>
  </Form>
}

const platforms = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'FACEBOOK', 'X', 'LINKEDIN', 'OTHER'] as const

export function FollowerAccountForm() {
  return <Form action={submitFollowerAccountAction} submit="Submit account for verification">
    <h2>Social account and followers</h2>
    <p className="text-sm text-slate-600">Use a public account handle and count. The committee verifies the count; never submit your social-media password.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor="follower-platform">Platform</label>
        <select className="input" id="follower-platform" name="platform">{platforms.map((platform) => <option key={platform} value={platform}>{platform}</option>)}</select></div>
      <div><label className="label" htmlFor="follower-handle">Public handle</label>
        <input className="input" id="follower-handle" name="handle" maxLength={100} required /></div>
      <div><label className="label" htmlFor="follower-count">Follower count</label>
        <input className="input" id="follower-count" name="followerCount" type="number" min="0" max="2000000000" step="1" required /></div>
      <div><label className="label" htmlFor="follower-evidence">Public evidence link (optional)</label>
        <input className="input" id="follower-evidence" name="evidenceUrl" type="url" maxLength={500} /></div>
    </div>
  </Form>
}

export function ApplyForm({ opportunityId }: { opportunityId: string }) {
  return <Form action={applyForCreatorOpportunityAction} submit="Apply">
    <input type="hidden" name="opportunityId" value={opportunityId} />
    <label className="label" htmlFor={`proposal-${opportunityId}`}>Why are you a fit?</label>
    <textarea className="input" id={`proposal-${opportunityId}`} name="proposal" rows={3} maxLength={2000} minLength={10} required />
  </Form>
}

export function ApplicationEditForm({ applicationId, proposal }: { applicationId: string; proposal: string }) {
  return <Form action={updateCreatorApplicationAction} submit="Update application" className="space-y-2">
    <input type="hidden" name="applicationId" value={applicationId} />
    <label className="label" htmlFor={`proposal-edit-${applicationId}`}>Application statement</label>
    <textarea className="input" id={`proposal-edit-${applicationId}`} name="proposal" rows={3} maxLength={2000} minLength={10} defaultValue={proposal} required />
  </Form>
}

export function WithdrawApplicationForm({ applicationId }: { applicationId: string }) {
  return <Form action={withdrawCreatorApplicationAction} submit="Withdraw application" className="space-y-2">
    <input type="hidden" name="applicationId" value={applicationId} />
  </Form>
}

export function AssignmentResponseForm({ assignmentId, decision, label }: {
  assignmentId: string; decision: 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS'; label: string
}) {
  return <Form action={respondToCreatorAssignmentAction} submit={label} className="space-y-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <input type="hidden" name="decision" value={decision} />
  </Form>
}

export function DeliverableForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={submitCreatorDeliverableAction} submit="Submit deliverable" className="space-y-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <label className="label" htmlFor={`deliverable-${assignmentId}`}>Secure link to deliverable</label>
    <input className="input" id={`deliverable-${assignmentId}`} name="deliverableUrl" type="url" placeholder="https://" required />
  </Form>
}

export function CreateOpportunityForm({ productions, festivals, allocations, today }: {
  productions: Array<{ id: string; title: string }>
  festivals: Array<{ id: string; name: string; year: number }>
  allocations: Array<{ id: string; projectName: string; awardAmount: number }>
  today: string
}) {
  return <Form action={createCreatorOpportunityAction} submit="Publish opportunity">
    <h2>Publish creator opportunity</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className="label" htmlFor="opportunity-title">Role or opportunity</label>
        <input className="input" id="opportunity-title" name="title" maxLength={120} required /></div>
      <div><label className="label" htmlFor="opportunity-project">Project name</label>
        <input className="input" id="opportunity-project" name="projectName" maxLength={120} required /></div>
      <div><label className="label" htmlFor="opportunity-production">Production (optional)</label>
        <select className="input" id="opportunity-production" name="productionId" defaultValue=""><option value="">No linked production</option>
          {productions.map((production) => <option key={production.id} value={production.id}>{production.title}</option>)}</select></div>
      <div><label className="label" htmlFor="opportunity-festival">Festival/event (optional)</label>
        <select className="input" id="opportunity-festival" name="festivalId" defaultValue=""><option value="">No linked event</option>
          {festivals.map((festival) => <option key={festival.id} value={festival.id}>{festival.name} · {festival.year}</option>)}</select></div>
      <div><label className="label" htmlFor="opportunity-allocation">University project allocation (optional)</label>
        <select className="input" id="opportunity-allocation" name="fundAllocationId" defaultValue=""><option value="">No restricted allocation</option>
          {allocations.map((allocation) => <option key={allocation.id} value={allocation.id}>{allocation.projectName} · KES {allocation.awardAmount}</option>)}</select></div>
      <div><label className="label" htmlFor="opportunity-deadline">Application deadline</label>
        <input className="input" id="opportunity-deadline" name="deadline" type="date" min={today} required /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label" htmlFor="opportunity-fee-min">Minimum fee (KES)</label>
          <input className="input" id="opportunity-fee-min" name="feeMin" type="number" min="0" step="1" /></div>
        <div><label className="label" htmlFor="opportunity-fee-max">Maximum fee (KES)</label>
          <input className="input" id="opportunity-fee-max" name="feeMax" type="number" min="0" step="1" /></div>
      </div>
    </div>
    <div><label className="label" htmlFor="opportunity-brief">Creative brief</label>
      <textarea className="input" id="opportunity-brief" name="brief" rows={4} maxLength={3000} minLength={10} required /></div>
    <div><label className="label" htmlFor="opportunity-skills">Skills (comma-separated)</label>
      <input className="input" id="opportunity-skills" name="requiredSkills" maxLength={800} /></div>
    <div><label className="label" htmlFor="opportunity-deliverables">Deliverables</label>
      <textarea className="input" id="opportunity-deliverables" name="deliverables" rows={3} maxLength={1500} required /></div>
    <div><label className="label" htmlFor="opportunity-criteria">Selection criteria</label>
      <textarea className="input" id="opportunity-criteria" name="selectionCriteria" rows={2} maxLength={1500} /></div>
    <p className="text-sm text-slate-600">Only active current-season members can apply. Follower count is not an automatic selection criterion.</p>
  </Form>
}

export function ApplicationDecisionForm({ applicationId, feeMin, feeMax }: {
  applicationId: string; feeMin: number | null; feeMax: number | null
}) {
  return <Form action={reviewCreatorApplicationAction} submit="Save decision" className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
    <input type="hidden" name="applicationId" value={applicationId} />
    <div className="grid gap-2 sm:grid-cols-2">
      <div><label className="label" htmlFor={`decision-${applicationId}`}>Decision</label>
        <select className="input" id={`decision-${applicationId}`} name="decision">
          <option value="SHORTLISTED">Shortlist</option><option value="DECLINED">Decline</option><option value="SELECTED">Select and create assignment</option>
        </select></div>
      <div><label className="label" htmlFor={`fee-${applicationId}`}>Agreed fee (KES) for selection</label>
        <input className="input" id={`fee-${applicationId}`} name="agreedFee" type="number" min={feeMin ?? 0} max={feeMax ?? 2000000000} step="1" /></div>
    </div>
    <div><label className="label" htmlFor={`note-${applicationId}`}>Decision note (optional)</label>
      <input className="input" id={`note-${applicationId}`} name="note" maxLength={500} /></div>
  </Form>
}

export function FollowerReviewForm({ accountId }: { accountId: string }) {
  return <Form action={reviewFollowerAccountAction} submit="Save verification" className="mt-2 space-y-2">
    <input type="hidden" name="accountId" value={accountId} />
    <div><label className="label" htmlFor={`review-${accountId}`}>Review</label>
      <select className="input" id={`review-${accountId}`} name="decision"><option value="VERIFIED">Verify submitted count</option><option value="REJECTED">Reject; member may resubmit</option></select></div>
    <div><label className="label" htmlFor={`review-note-${accountId}`}>Note</label>
      <input className="input" id={`review-note-${accountId}`} name="note" maxLength={300} /></div>
  </Form>
}

export function DeliverableReviewForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={reviewCreatorDeliverableAction} submit="Save review" className="mt-2 space-y-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <div><label className="label" htmlFor={`review-assignment-${assignmentId}`}>Review decision</label>
      <select className="input" id={`review-assignment-${assignmentId}`} name="decision">
        <option value="APPROVED">Approve deliverable</option><option value="REVISION_REQUESTED">Request revision</option>
      </select></div>
    <div><label className="label" htmlFor={`review-note-assignment-${assignmentId}`}>Feedback</label>
      <input className="input" id={`review-note-assignment-${assignmentId}`} name="note" maxLength={500} required /></div>
  </Form>
}

export function PayCreatorAssignmentForm({ assignmentId }: { assignmentId: string }) {
  return <Form action={payCreatorAssignmentAction} submit="Record compensation payment" className="mt-2 space-y-2">
    <input type="hidden" name="assignmentId" value={assignmentId} />
    <label className="label" htmlFor={`payment-reference-${assignmentId}`}>Payment/receipt reference</label>
    <input className="input" id={`payment-reference-${assignmentId}`} name="paymentReference" maxLength={120} required />
  </Form>
}
