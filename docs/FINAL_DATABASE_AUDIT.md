# BizFlow ERP — Final Database Audit

**Audit date:** 2026-12-17
**Status:** PASS for applied migrations and live 004 integrity

## Migrations

| Migration | Status |
|---|---|
| 001_initial_schema.sql | APPLIED |
| 002_purchase_receipt_events.sql | APPLIED |
| 003_purchase_payment_events.sql | APPLIED |
| 004_financial_write_events.sql | APPLIED live 2026-12-17 |

## Live validation

- Live migration status: 001–004 applied.
- Live `financial_write_events` table: present.
- Live required 004 constraints checked: 3/3 present.
- Live preflight duplicate income payment links: 0.
- Live preflight duplicate expense payment links: 0.
- Live payment/source mismatches: 0.
- Live permission catalog: 45 rows, 45 distinct codes.
- Live missing `employees:salary:read`: 0.

## Migration 004

- Adds income composite identity.
- Adds partial unique indexes for non-null payment links.
- Adds tenant-composite payment/source foreign keys.
- Creates durable `financial_write_events`.
- Preserves migrations 001–003 unchanged.

## Backup and rollback

- Live custom-format PostgreSQL backup was taken before Migration 004.
- Migration 004 was transactional in the migration runner.
- The migration runner uses one advisory lock and one transaction per migration.
- Forward-fix deployment is required; migration rollback is limited to a database restore or separate approved reverse migration.
