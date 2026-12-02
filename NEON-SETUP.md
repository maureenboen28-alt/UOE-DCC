# Neon Database Configuration

The app uses PostgreSQL through Prisma and can use Neon as its database provider.

## Local configuration

1. Copy `.env.example` to `.env.local`.
2. Set `DATABASE_URL` to the pooled connection string for application runtime.
3. Set `DATABASE_URL_UNPOOLED` to the direct connection string for Prisma schema operations.
4. Keep `.env.local` private. It is git-ignored; never put real connection strings in source files, docs, issue reports, or client-side variables.

Use the Neon dashboard to obtain connection strings for the intended development or staging branch. Do not use production credentials for local tests or builds.

## Schema changes

The creator, payment, and university-fund schema changes are in the additive migration `prisma/migrations/202611170001_creator_payments_funds/`. It also conditionally updates the legacy club setting and season label when they exactly match the old defaults. The migration has not been applied as part of this implementation. Review it and test it against a disposable or staging database before applying it through the deployment process. Do not reset the database or rewrite applied migrations.

## Credential hygiene

`.env.example` contains placeholders only. If a database credential has been committed or shared, rotate it in Neon and remove the exposed value from repository history according to your incident-response process.