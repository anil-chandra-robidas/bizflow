# BizFlow ERP — Final Security Audit

**Audit date:** 2026-12-17
**Status:** PASS for implemented scope

## Authentication and authorization

- JWT authentication and live membership/permission loading remain intact.
- Company override fields are rejected.
- User/role operations remain company-scoped and transactional.
- Last-admin protection remains PASS.
- Settings company writes require `settings:manage`; profile writes require authenticated membership.

## Tenant isolation

- Migration 004 replay and source references use tenant-composite foreign keys.
- Sale/Finance replay events are keyed by company and actor.
- Purchase replay behavior remains unchanged and company-scoped.
- Manual Finance entries reject source IDs and reserved source categories.

## Idempotency

- Manual Finance income/expense creation requires a valid key.
- Sale create/payment replay is implemented; missing-key behavior remains compatibility-gated by `SALE_KEY_COMPATIBILITY_CUTOFF_UTC`.
- Replay is actor/company-scoped and exact successful response replay is stored atomically.
- Payload mismatch returns 409.

## Password security

- Password changes verify the current bcrypt hash.
- New passwords use bcrypt cost 12.
- Password change increments `token_version`.
- No password hash is returned.

## Known limitations

- Invitation delivery remains deferred.
- Sales missing-key cutoff date is not configured because no coordinated release date was supplied.
- No billing provider or external payment integration was added.
