# Phase 12 Invitation Schema Proposal

**Status:** Owner-approved for proposal and isolated PostgreSQL 19 validation only. Not a numbered migration; not applied to `bizflow_erp` or any other configured database.

## Verified constraints and blockers

- Current migrations in `database/migrations/` are 001–003; the configured database records those three as applied. Phase 10's Migration 004 gate remains unresolved and must not be bypassed.
- The migration runner executes lexicographically sorted three-digit SQL files and records checksums. Creating a later-numbered file before resolving the pending 004 gate risks applying migrations out of order.
- Current `company_memberships` has `invited` status but no invitation table, token hash, expiry, or redemption record.
- No mail transport/provider or mail dependency was found in `server/src` or `server/package.json`. The owner chose to defer invitation delivery; invitation send/resend must remain unavailable until an approved real provider is configured.
- The configured database has 44 permission rows. The seed contains an additional `employees:salary:read` definition not present in the current catalog. This catalog drift must not be silently corrected or introduced by Phase 12.

## Proposed contract

Create a new company-scoped invitation table only after migration-number authorization. Do not add invitation columns to global `users` or overload the password-reset token fields.

| Column | Proposed type | Purpose |
|---|---|---|
| `id` | `BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | Invitation identifier. |
| `company_id` | `BIGINT NOT NULL` | Tenant scope. |
| `email` | `VARCHAR(255) NOT NULL` | Normalized lowercase target email. |
| `role_id` | `BIGINT NOT NULL` | Approved company-scoped role selected by inviter. |
| `invited_by_user_id` | `BIGINT NOT NULL` | Actor; composite FK to that user's membership in this company. |
| `token_hash` | `CHAR(64) NOT NULL` | SHA-256 hex digest of a random 32-byte one-time token; raw token is never persisted. |
| `status` | `VARCHAR(20) NOT NULL DEFAULT 'pending'` | `pending`, `accepted`, `revoked`, or `expired`. |
| `expires_at` | `TIMESTAMPTZ NOT NULL` | Owner-approved 72-hour expiry. |
| `accepted_user_id` | `BIGINT` | Accepted global user identity, nullable for revoked/expired invites. |
| `accepted_at`, `revoked_at` | `TIMESTAMPTZ` | Lifecycle audit timestamps. |
| `created_at`, `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Record lifecycle timestamps; `updated_at` should use the existing trigger convention. |

### Proposed PostgreSQL DDL (proposal only)

```sql
CREATE TABLE company_invitations (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id          BIGINT NOT NULL,
    email               VARCHAR(255) NOT NULL,
    role_id             BIGINT NOT NULL,
    invited_by_user_id  BIGINT NOT NULL,
    token_hash          CHAR(64) NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
    expires_at          TIMESTAMPTZ NOT NULL,
    accepted_user_id    BIGINT,
    accepted_at         TIMESTAMPTZ,
    revoked_at          TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_company_invitations_email_normalized
        CHECK (email = LOWER(email)),
    CONSTRAINT chk_company_invitations_token_hash_hex
        CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT chk_company_invitations_acceptance_state
        CHECK ((status = 'accepted') = (accepted_at IS NOT NULL)),
    CONSTRAINT chk_company_invitations_revocation_state
        CHECK ((status = 'revoked') = (revoked_at IS NOT NULL)),
    CONSTRAINT fk_company_invitations_company
        FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE RESTRICT,
    CONSTRAINT fk_company_invitations_role_company
        FOREIGN KEY (role_id, company_id)
        REFERENCES roles(id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_company_invitations_inviter_company
        FOREIGN KEY (invited_by_user_id, company_id)
        REFERENCES company_memberships(user_id, company_id) ON DELETE RESTRICT,
    CONSTRAINT fk_company_invitations_accepted_user
        FOREIGN KEY (accepted_user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT uq_company_invitations_token_hash UNIQUE (token_hash)
);

CREATE UNIQUE INDEX uq_company_invitations_pending_email
    ON company_invitations (company_id, email)
    WHERE status = 'pending';

CREATE INDEX idx_company_invitations_company_status_expiry
    ON company_invitations (company_id, status, expires_at);

CREATE TRIGGER trg_company_invitations_updated_at
    BEFORE UPDATE ON company_invitations
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

Expired pending rows must be transitioned to `expired` within the transaction that evaluates an invitation or creates a replacement; a time-dependent `NOW()` predicate is not used in the partial unique index. Resend revokes/retires the previous token and rotates the hash before delivery; it must not return success if delivery fails. The acceptance transaction must lock the invitation and compare the submitted token's SHA-256 hash, require `status='pending' AND expires_at > NOW()`, then atomically mark it accepted and create/activate the membership. Replays, revoked tokens, and expired tokens must fail. Existing suspended memberships and globally suspended users must not be silently reactivated.

The invitation record is not itself a membership. On acceptance, the service must verify the global email identity and role/company relation, then create or activate only the company membership. The user must set credentials through the approved acceptance flow if no global identity exists. No raw token may be returned by an administrative JSON API, included in audit values, or written to application logs.

## Tenant and privilege integrity

- `company_id` references `companies`.
- `(role_id, company_id)` references the existing unique `(roles.id, roles.company_id)` pair.
- `(invited_by_user_id, company_id)` references existing unique `(company_memberships.user_id, company_memberships.company_id)`.
- Invited role lookup must be scoped by `req.companyId`, and role permissions must pass the owner-approved actor-permission subset rule.
- Global `accepted_user_id` references `users` only for audit; acceptance must additionally verify normalized email equality in the service.
- Role deletion remains blocked while invitations reference it (`RESTRICT`); application must explicitly reject deletion of system roles and assigned roles.

## Forward and rollback plan

Forward change is additive and does not alter current users, memberships, roles, permissions, or migration files. Indexes and composite FKs are created with the new table. The migration must be validated against PostgreSQL 19 and existing migrations 001–003 before being assigned a migration number.

Rollback before any invitation is created can drop the trigger, indexes, and new table only. After invitations have been issued, dropping the table loses pending and invitation audit history; prefer a forward-fix or require explicit data-disposition approval. Dropping this table must never delete global users or memberships.

**Migration numbering gate:** Do not create or apply Migration 004. Phase 10 reserved it pending owner approval and validation. Because the runner sorts/executes numbered files and 004 is absent, do not create 005 ahead of it. An owner must resolve the Phase 10 gate and migration sequence before this proposal can become a checked-in migration. No migration file is authorized by the current approval.

## Isolated validation plan

Owner approval covers a disposable PostgreSQL 19 test only, not writes to the configured database. Validation will:

1. Start a temporary cluster in an isolated session directory and verify `SELECT version()` identifies PostgreSQL 19 and the expected disposable test database.
2. Apply migrations 001–003 unchanged to the disposable database.
3. Execute the proposed DDL there without registering it as an application migration.
4. Verify table columns, indexes, checks, trigger, and composite FKs in `pg_catalog`.
5. Test accepted/revoked/expired status constraints, company-scoped role/inviter FK rejection, duplicate pending email rejection within one company, same email allowed in different companies, and token-hash uniqueness.
6. Exercise a transaction-level one-time claim predicate twice and verify the second redemption affects zero rows.
7. Roll back/drop only the proposal table in the disposable cluster and verify the pre-existing schema remains intact.
8. Stop and remove only the explicitly created disposable cluster.

This plan does not test email delivery. Invitation API implementation remains blocked until a real approved mail provider is verified; the proposal is not permission to fake delivery or expose raw tokens.

## Isolated validation evidence

Executed on 2026-12-15 using installed PostgreSQL 19 (`server_version_num=190000`) in disposable database `bizflow_phase12_test`. Applied unchanged migrations 001–003, extracted and executed the SQL block above, then checked:

- table, 13 columns, pending-email unique index, and `updated_at` trigger;
- role/company and inviter/company composite FK rejection for cross-tenant references;
- duplicate pending email rejected within a tenant while the same email is allowed in another tenant;
- malformed token hash and invalid status rejected by constraints;
- transaction rollback restores a pending token, first redemption succeeds, and replay affects zero rows;
- expired and revoked invitations cannot be redeemed, and a replacement can be created after the expired row is transitioned;
- dropping the proposed table leaves existing RBAC tables intact.

**Result: PASS for the stated isolated schema/SQL checks.** The disposable cluster was stopped and removed. No configured/live database was changed. The initial validation run stopped on an incorrect test expectation of 14 columns; the corrected run asserted 13 and passed all checks. This is schema-proposal evidence only, not approval to create or apply a numbered migration.
