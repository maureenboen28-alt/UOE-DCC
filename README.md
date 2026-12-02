# University of Eldoret Digital Content Creators Club Management System

Members-only mobile-first system for the University of Eldoret Digital Content Creators Club to develop creators, publish opportunities, run productions and events, collect registration fees, and account for project funds.

## Project Structure

```
/uoe-digital-content-creators-club
├── .env.example          # Environment variables template
├── .gitignore            # Git ignore patterns
├── next.config.js        # Next.js configuration
├── package.json          # Project dependencies and scripts
├── prisma/
│   ├── migrations/       # Additive database migrations
│   ├── schema.prisma     # Prisma data model
│   └── seed.ts           # Fictional sample data
├── src/
│   ├── app/              # Next.js App Router pages and route handlers
│   ├── components/       # Shared and feature UI
│   ├── lib/              # Auth, data access helpers, permissions, validation
│   ├── modules/          # Feature schemas, services, repositories, and actions
│   └── proxy.ts          # Route-level session gate
├── tests/                # Vitest, helper, and integration tests
└── docs/                 # Feature data models and operating rules
```

## Installation

1. Clone the repository
2. Copy `.env.example` to `.env.local` and fill in the required variables
3. Run `npm install` to install dependencies
4. Run `npm run db:migrate` to create database tables
5. Run `npm run db:seed` to populate with sample data
6. Run `npm run dev` to start the development server

## Installable app

The production site can be installed from a supported mobile or desktop browser. It uses a web app manifest, home-screen icons, and standalone display mode. The service worker is registered only in production.

For privacy, the service worker does not cache application pages, sign-in routes, API/auth endpoints, or personalized responses. It caches only the static offline page and icons, plus Next.js build assets explicitly marked public and immutable. When offline, opening a page shows a basic offline message; member data is not available offline.

To check locally, run `npm run build` and `npm run start`, then open the site in a browser and inspect **Application → Manifest** and **Application → Service Workers** in DevTools. Production behavior requires HTTPS. To check the offline fallback, enable DevTools’ offline network mode and navigate to a page; check **Application → Cache Storage** to confirm no application pages or API responses are stored.

### Push notifications

Members and staff can explicitly enable notifications on each device from their
signed-in home page. Committee members can send a generic club update, and one
daily Vercel Cron run checks for scheduled rehearsals starting in the next 24
hours (06:00 UTC / 09:00 Nairobi). Lock-screen text is generic; users must sign in to view details. Delivery
is limited to active, consented accounts that opted in, and may arrive while
they are signed out.

Configure Firebase Cloud Messaging for web and add these variables in Vercel:
`NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`,
`NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`,
`NEXT_PUBLIC_FIREBASE_APP_ID`, and `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.
Add `FIREBASE_SERVICE_ACCOUNT_JSON` as a server-only secret and `CRON_SECRET`
as a long random secret. Never add service-account credentials to a
`NEXT_PUBLIC_` variable or source control. Add the site’s production and
preview domains to Firebase’s authorized web domains. Vercel Cron runs on the
production deployment; test a preview manually only with a preview database,
test Firebase project, and test devices, because the endpoint sends real pushes.
iPhone/iPad users need
iOS 16.4 or later and must install the app to the Home Screen before opting in.

The additive `20261023200000_push_notifications` migration creates only the
push-subscription and delivery tables. Review the SQL before applying it to a
database; do not apply it to production without explicit approval.

### Updating a Super Admin login

If you have authorized database access and need to change the Super Admin login,
run `npm run db:reset-admin-password` from an interactive terminal. It loads
the local environment, displays the database host/name (never the connection
credentials), asks for the current and new login emails, confirms the database,
and prompts for the new password without echoing it. It updates only an existing,
active `SUPER_ADMIN` account and clears its failed-login lockout; it does not
create accounts, change roles, or activate users. Before running it for a
deployment, configure `DATABASE_URL` for that deployment's database, verify the
displayed target carefully, then restore your local development configuration.
Never put a password in a command argument, environment file, or source control.

## Existing Features

### Content Creators Club

The `/creators-club` dashboard and `/creators-club/jobs` workspace use the additive migrations `202611170002_creators_club_phase1`,
`202611170003_creators_club_approval_backup`, and `202611170004_creators_club_notifications`.
Apply migrations with `npm.cmd run db:migrate` in PowerShell after configuring the local
database. The migrations create role assignments, creator profiles and creator
skills, job roles, jobs, assignments, deliverables, manual payments, private
in-app notifications, and an audit trail. They add a pending-approval state and
a foreign key for backup creators. The initial migration seeds the seven standard production roles with a zero default
rate; set the actual KES rates before creators accept open jobs.

The dashboard metrics and analytics use live job, payment, and budget data.
Some dashboard labels and presentation settings remain editable by a
Chairperson or Super Admin; changes are stored in `Setting` and recorded in the
Creators Club audit log. Seed rates and financial settings must be reviewed
before real work is assigned.

Grant access by adding `ClubRoleAssignment` records for existing users. Create a
`ClubCreator` profile for each creator and link their `ClubCreatorRole` records
to the seeded `ClubJobRole` entries. This can be done in Prisma Studio with
`npx.cmd prisma studio` or through your approved database administration workflow.
Chairperson and Team Lead roles can create/assign/review jobs; Treasurer can
record payments; Viewer/Auditor has read-only access; Creator can see open jobs
and their own work. A global Super Admin retains administrative access. Do not
grant creators-club roles to users who should not see this module.

Manual operating check:

1. Open `/creators-club` and confirm the Studio overview matches the supplied
   layout. Confirm live metrics use the selected period. As Chairperson, edit
   several dashboard labels, save, and reload to confirm the values persist. Sign in as
   Team Lead and confirm the dashboard editor is unavailable. Open `/creators-club/jobs`.
   Sign in as a Team Lead and create a job, request creator suggestions for a
   role, assign a recommended creator, and duplicate the job. Try assigning the
   same creator to an overlapping date range; it should be rejected.
2. Submit `/club-job-request` as an active, consented user. Confirm it appears
   as pending approval for Club managers, stays off the creator job board, and
   becomes an open job only after a Team Lead or Chairperson approves it.
3. Sign in as that Creator. Confirm open jobs are visible, accept an open job
   using one of the creator's registered roles, and confirm the assigned jobs
   and payment details for other creators are not visible. Decline a direct
   assignment with a backup creator and confirm only that backup receives an
   in-app notification. Check in and submit an HTTPS delivery link.
4. Sign in as a Team Lead, request a revision, then approve a resubmitted
   delivery with all three scores. A payment must be blocked before approval.
5. Sign in as a Treasurer, record the approved amount as pending and as paid.
   Confirm the receipt uniqueness constraint rejects a reused M-Pesa receipt.
6. Sign in as Viewer/Auditor and confirm the workspace is read-only. Try each
   role's actions using a different account to confirm the server rejects them.

The Creators Club code also includes Daraja B2C payout batches and C2B receipt
matching, client STK invoice links, optional SMS notifications, budgets and
expenses with approvals and receipt storage, analytics, creator statements,
opt-in portfolios, equipment tracking, audit logs, and paginated exports.
Before live operation, verify the deployed database migration status, configure
the required storage and payment services, and complete a full Daraja sandbox
transfer and callback on a public HTTPS deployment. The sandbox callback flow
has not been verified end to end.
### Database Schema
- **User**: Authentication with roles (MEMBER, COMMITTEE, SUPER_ADMIN)
- **Member**: Club member records with Kenyan phone format validation
- **Invite**: User invitation system
- **Rehearsal**: Schedule management with check-in codes
- **Attendance**: Present/absent tracking with committee review
- **FeeSetting**: Configurable fees (Registration and Subscription)
- **Payment**: Payment processing with M-Pesa integration support
- **Setting**: Club-wide configuration settings
- **AuditLog**: Activity tracking

### Core Functionality
- Secure authentication with Auth.js
- Kenyan phone number normalization
- Role-based access control
- Zod validation for all inputs
- Africa/Nairobi timezone handling
- Money stored as whole Kenya shillings
- Index optimization for common queries
- Existing records receive creation/update timestamps through an additive migration; existing finance amounts remain whole KES integers.

Apply the `202610230004_model_timestamps` migration with `npm run db:migrate`.

## Phase 1: Seasons and Member History

- Season and season-specific membership records preserve each member's status and club position across annual rollovers.
- New members and imported members are linked to the selected current season. Successful payments are attributed to their season and reflected in the season fee totals.
- The Super Admin manages seasons at `/admin/rollover`; Committee and Super Admin can review member attendance and payment summaries at `/admin/members/[id]`.
- Member attendance summaries use the same closed-rehearsal eligibility and excused-absence rules as analytics. Monetary totals are whole KES.
- Season lifecycle changes are audited. New-season membership snapshots are stored as a SHA-256 digest; the previous season's membership rows remain unchanged.
- Access is enforced through the central permissions layer: `seasons:manage` is Super Admin-only, while `members:read` and `payments:manage` are available to Committee and Super Admin.

Read [docs/seasons.md](./docs/seasons.md) for the model, rollover rules, and manual verification steps.

## Phase 2: Meetings and Governance

- Committee and Super Admin can manage meetings, agenda items, attendance, quorum, minutes, motions, and action items at `/admin/meetings`.
- Eligible active-season members are frozen into the meeting attendance register at creation. Quorum percentage is configurable per meeting; the required count is rounded up.
- Minutes can be saved as drafts and published only after the meeting is completed and quorum has been reached. Approval is audited and locks the meeting record.
- Committee and Super Admin can view approved minutes and record motion decisions; motions require quorum. Action items can be assigned to frozen eligible members, tracked, and audited.
- Signed-in members can view approved minutes and only their own action items at `/member/meetings`.
- Permissions are centralized: `meetings:manage` is available to Committee and Super Admin; `meetings:read` is available to all authenticated roles. Suspended/inactive accounts remain subject to the existing access restrictions.

Read [docs/meetings.md](./docs/meetings.md) for lifecycle, quorum, visibility, and manual verification details.

## Phase 3: Elections and Secret-Ballot Voting

- Committee and Super Admin manage elections at `/admin/elections`; members nominate themselves and vote at `/member/elections`.
- An election progresses through draft, nominations open, voting open, closed, and results published. Active-season and fee-current eligibility settings are frozen when voting opens.
- Each eligible member submits one ballot containing one choice per office. Candidate, abstain, and none-of-the-above choices are supported; each office has a configurable tie rule. Unique voter/office receipts and ballot/office choices enforce one selection per office.
- Voter receipts and ballots are stored in separate tables with no foreign key or ballot identifier connecting them. The application exposes only aggregate results after a Committee member or Super Admin approves and publishes them. A candidate cannot approve their own results.
- Election lifecycle and nomination-review changes are audited. Individual choices are never written to the audit log.

Apply the additive `202610230002_elections_secret_ballot` migration with `npm run db:migrate`. Read [docs/elections.md](./docs/elections.md) for the data model, voting rules, routes, and manual checks.

## Phase 4: Productions and Shows

- Committee and Super Admin manage productions at `/admin/productions`; production detail includes script versions and rights notes, roles and casting/understudies, crew, tasks, rehearsal links, show dates, call sheets, assets, and post-show notes.
- Production and task lifecycles are validated in the service. Important changes are audited; asset check-out/check-in is row-locked to prevent simultaneous conflicting movements.
- Call sheets can include only active members in the current season. Members can view only their own upcoming calls for active productions at `/member/productions`.
- Assets may be assigned to a production or retained in the shared club register. Existing rehearsal and attendance workflows remain unchanged; rehearsal links are optional.
- Permissions are centralized: `productions:manage` is available to Committee and Super Admin; `productions:read` is available to members and higher roles.

Apply the additive `20261022090436_production_entities` migration with `npm run db:migrate`. Read [docs/productions.md](./docs/productions.md) for the data model, lifecycle rules, routes, and manual checks.

## Phase 5: Complete Finance

- Committee and Super Admin manage season/production budgets, categorized income and expense entries, reimbursement approval and payment, fundraising campaigns, donations, and sponsorships at `/admin/finance`.
- Active current-season members submit and track their own reimbursement requests at `/member/reimbursements`. Approved reimbursements are marked paid with a payment reference and create a finance expense entry.
- Ticket types, sales, guest lists, and partial refunds are tracked for scheduled production shows. Ticket capacity and cumulative refund limits are enforced by services and database constraints where applicable.
- Payment and box-office statement entries reconcile against successful member payments or ticket sales using exact method/reference/amount matches. Reports export CSV for all finance records, a season, a production, or a combined scope.
- Finance permissions are centralized: `finance:manage` is Committee and Super Admin; `fees:manage` is Super Admin-only; `reimbursements:request` is for signed-in member roles and requires active current-season membership. Online registration M-Pesa uses server-side Daraja STK Push when configured; it is unavailable otherwise. Creator and reimbursement payouts are not initiated by M-Pesa.

Apply the additive `202610230003_phase5_finance_operations` migration with `npm run db:migrate`. Read [docs/finance.md](./docs/finance.md) for the data model, money rules, routes, manual checks, and limitations.

## Creators, registration payments, and University project funds

- Current-season active members have creator profiles, member-only directories, verified follower leaderboards, and private application and assignment progress.
- Committee members publish opportunities, review applications, verify follower submissions, review deliverables, and record creator compensation separately from reimbursements and registration fees.
- Committee members can register University of Eldoret project awards, actual receipts, commitments, and expenses. Actual ledger entries remain linked to the allocation and any applicable production/event; only received funds count as available cash.
- Online registration fees use Daraja STK Push only when server-side credentials, a callback token, and a public HTTPS `AUTH_URL` are configured. The callback validates the provider transaction and queries its status before a payment can be marked successful. No live-payment capability is implied by local setup.

Creators Club finance officers can create a client invoice link from a job's detail page. The client enters a Kenyan M-Pesa number and starts an STK Push for the job budget. A payment becomes `PAID` only after the callback matches the invoice's checkout ID, merchant ID, phone, and exact amount, and the STK query confirms success. The invoice status is separate from the job's creator-payout workflow. Configure `MPESA_ENV`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `CLUB_MPESA_CALLBACK_TOKEN`, and a public HTTPS `AUTH_URL`; Safaricom must be able to reach `/api/creators-club/mpesa/stk/result/<token>`. Do not use localhost for live callbacks. The public invoice URL is `/pay/creators-club/<random-token>`; only its hash is stored.

Apply the additive `202611170001_creator_payments_funds` migration with `npm run db:migrate` only against the intended non-production database after reviewing the SQL and taking the required backup. Do not apply it to Production without an approved release and recovery plan. See [docs/creators-and-funds.md](./docs/creators-and-funds.md) for workflows and [docs/finance.md](./docs/finance.md) for payment setup and existing finance behavior.

### Sample Data
- One Super Administrator
- Five sample members (including alumni, pending, active)
- Three rehearsals (scheduled, open, closed)
- Example fees (Registration: 500 KES, Subscription: 200 KES monthly)
- Default club settings

## Environment Variables

For local development, copy `.env.example` to the git-ignored `.env.local` and
keep `AUTH_URL=http://localhost:3000`. Use development Neon credentials and a
local `AUTH_SECRET`; never commit `.env.local`.

Configure Vercel environment variables separately in the project's Vercel
Settings → Environment Variables. For the Production environment set:

- `AUTH_URL=https://YOUR_PRODUCTION_DOMAIN`
- `AUTH_TRUST_HOST=true`
- `AUTH_SECRET` to a strong secret stored only in Vercel, distinct from the
  local secret
- `DATABASE_URL` to the production Neon pooled connection
- `DATABASE_URL_UNPOOLED` to the direct production Neon connection for
  migrations

Use a separate Neon development branch for local credentials and the production
branch for Vercel. Apply migrations to each intended database only after
checking which connection is active with `npm run db:migrate`. If using Vercel
Preview deployments for sign-in, set `AUTH_URL` to that preview's origin in its
Preview environment. The app uses relative routes; no production URL should be
hardcoded into local configuration. Keep all secrets out of GitHub. M-Pesa
variables are optional and live payment processing remains disabled in this
phase.

Copy `.env.example` to `.env.local`, then set the local values described above. Use the Vercel project settings for production values; never paste real credentials into this document.

### Rehearsal QR check-in

When a committee member opens a rehearsal, the session page shows a QR code
alongside the existing four-digit code. Members can scan it with their phone
camera to open that rehearsal's attendance page with the code prefilled; they
must still sign in and submit the check-in. Manual code entry remains available.
The QR is a convenience for people who can see the admin screen, not a GPS
boundary or anti-cheat guarantee; it can be photographed and shared.

## API Endpoints

The application provides RESTful API endpoints for:
- Member management (create, read, update)
- Rehearsal scheduling
- Attendance marking and review
- Payment processing
- User authentication

## Testing

Run the following commands:

```bash
# Type checking
npm run typecheck

# Build application
npm run build

# Run application
npm run start
```

## Technology Stack

- Next.js (App Router) with TypeScript
- Tailwind CSS for styling
- Prisma ORM with PostgreSQL
- Auth.js for authentication
- Zod for validation
- React with client components

## Assumptions

1. The application runs on a free tier, so server operations are optimized for performance
2. All dates are calculated and displayed in Africa/Nairobi timezone
3. Money is stored as integers (whole Kenya shillings)
4. Fee amounts are controlled by the committee through the database
5. There is no public signup - all users are added by committee members
6. Mobile-first design with large tap targets for ease of use
7. Kenyan phone numbers are normalized to the format 2547XXXXXXXX

## Project Notes

The project is being extended incrementally. New feature work uses `src/modules/<feature>/` with validation schemas, business services, Prisma repositories, and thin server actions. Pages and components call server actions or read services rather than Prisma directly. Existing `src/lib/` feature services are migrated gradually to avoid breaking established workflows.

## Architecture Rules

Use these rules as the default standard for all code in the repository:

- App routes may call service functions.
- Services may call repositories.
- Repositories may call Prisma.
- Utilities should avoid database access unless they are truly shared, non-domain helpers.
- Components should not call Prisma directly and should not contain business logic.
- Each feature module should expose a narrow public API built around repository/service boundaries.
- Permission and access checks should be centralized rather than repeated across routes, components, and services.
- Keep `src/lib/` focused on cross-cutting utilities like dates, validation, formatting, auth helpers, and generic permission primitives.
- Prefer thin route orchestration and domain logic inside the owning module.

This keeps the architecture consistent as the project grows and prevents new logic from reintroducing legacy patterns.

## License

MIT License
# Creators Club payments (Daraja sandbox)

The Creators Club payout worker only processes payments explicitly added to a
batch by a Treasurer/Chairperson. Batches at or above
`CLUB_PAYOUT_DUAL_APPROVAL_KES` require approval from a different finance
officer. Daraja timeouts are marked for reconciliation and must not be blindly
retried because the provider may have processed the transfer.

For local UI work set `CLUB_MPESA_MOCK_MODE=true`; this only prevents sending a
real request outside production, it does not synthesize a successful result.
Use Daraja sandbox credentials and an HTTPS deployed callback URL for end to
end sandbox verification. Set `MPESA_ENV=sandbox`, consumer key/secret,
shortcode, B2C initiator and encrypted security credential, an HTTPS
`AUTH_URL`, and a random callback token of at least 32 characters. Register
C2B URLs from an authenticated Chairperson/Treasurer session. The scheduled
`/api/cron/creators-club-payouts` endpoint requires `CRON_SECRET` and dispatches
queued items; configure its schedule to meet the provider's desired processing
latency. Result and timeout callbacks are token protected.

Optional receipt texts use the Africa's Talking-compatible API. Configure
`CLUB_SMS_USERNAME`, `CLUB_SMS_API_KEY`, `CLUB_SMS_ENV`, and optional sender ID.
SMS is best effort; the in-app notification and payment record remain the
source of truth. Incoming C2B receipts are deduplicated by M-Pesa receipt and
matched only when both the job reference and exact KES amount match. Other
receipts appear in the unmatched list for finance reconciliation.
