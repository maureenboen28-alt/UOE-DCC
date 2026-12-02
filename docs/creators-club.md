# Content Creators Club Management - Phase 1

## Scope

Phase 1 adds the `/creators-club` job-management area without replacing the existing member creator-opportunity workflow.

It includes:

- Club-specific RBAC assignments for Chairperson, Treasurer, Team Lead, Creator, and Viewer/Auditor.
- Creator profiles linked to existing users.
- Job roles, jobs, assignments, and backup creators.
- Assignment acceptance or decline, check-in, delivery submission, review, revision, approval, and manual payment recording.
- Double-booking warnings and creator suggestions based on role, rating, availability, and recent workload.
- Additive, indexed Prisma/PostgreSQL tables and a club audit trail.

## Roles

Club roles are stored in `ClubRoleAssignment` and can be assigned independently of existing app roles.

- **Chairperson:** full Phase 1 access.
- **Treasurer:** manual approved-payment recording.
- **Team Lead:** assign jobs and review deliveries.
- **Creator:** accept/decline assigned work, check in, and submit deliveries.
- **Viewer/Auditor:** read-only access.

Existing `COMMITTEE` and `SUPER_ADMIN` users retain appropriate management access for compatibility.

## Migration

From the project root:

```bash
npm run db:migrate
```

Use a staging or disposable database first. The migration is additive and does not reset or rewrite existing data.

## Phase 1 testing

```bash
npm test -- --run tests/creators-club.test.ts
npm run typecheck
```

Because the migration has not been run against your working database unless you apply it, run migration/status commands against a staging database before production.

## Manual payment boundary

Phase 1 records payments manually only after the assignment is approved. It does not initiate Daraja B2C payouts or create incoming-payment callbacks. M-Pesa receipts are unique, and payment amount must match the agreed assignment amount.
