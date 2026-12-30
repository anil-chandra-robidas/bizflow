# BizFlow ERP - Phase 10 / Phase 12 Release Gates

**Audit date:** 2026-12-16
**Purpose:** Objective evidence gates for Phase 10 Migration 004, Phase 12 completion, and Phase 13 start authorization.

## Phase 10 Migration 004: NO-GO to GO

Migration 004 may change from NO-GO to GO only when all items below are satisfied:

1. Every unresolved Phase 10 owner decision is explicitly approved or rejected in an owner-signed record.
2. Event scope, key scope, replay semantics, Sales cutoff, retention, and migration operations agree across design and readiness documents.
3. The exact 004 DDL is reviewed and has no source-FK delete-policy contradiction.
4. Migration runner behavior is verified for this migration: transaction, checksum/status, advisory lock, and 004-specific assertions.
5. Clean-database validation succeeds on an isolated `_test` database.
6. Upgrade validation succeeds from migrations 001-003 and the currently applied schema, including fresh representative/pre-migration data.
7. Representative active/archived, duplicate, cross-company, and replay-shaped fixtures pass.
8. Controlled DDL failure is rolled back; no partial object or applied checksum remains.
9. Lock, timeout, backup, restore, deployment, and forward-fix evidence is approved and available.
10. Post-migration schema/data assertions pass for constraints, indexes, FKs, migration status, and required table/catalog inventory.
11. Replay/mismatch/concurrency, Purchase regression, Sales compatibility, and application transaction/rollback tests pass if the approved operations are in scope.
12. No unresolved critical tenant-isolation or financial-integrity issue remains.
13. An owner and technical reviewer inspect a dated evidence package and explicitly authorize GO.

Synthetic PostgreSQL 19 evidence or a successful migration in an isolated database is not, by itself, sufficient.

## Phase 12: COMPLETION

Phase 12 may become COMPLETE only when all items below are satisfied:

1. Company-scoped user, role, membership, permission, and role-assignment functionality is implemented.
2. Backend integration and authorization tests pass.
3. Existing 44-permission catalog and catalog-drift decision are recorded; no unapproved seed permission is silently introduced.
4. Authorization and company-boundary tests pass for cross-company users, memberships, roles, invitations where applicable, and permission changes.
5. Last-admin/last-authority protection is proven under normal, concurrent, and failure scenarios.
6. Membership removal, role reassignment, suspension/reactivation, and self-action behavior are tested and documented.
7. Invitations are either explicitly implemented with token hash, expiry, resend/revoke, acceptance, replay, and approved email delivery, or explicitly excluded by a newer owner approval.
8. A migration number and migration sequence are explicitly approved; no invitation migration bypasses the Phase 10 004 gate.
9. Responsive browser checks are executed and recorded at 1440px, 768px, and 375px on every Phase 12 route.
10. Browser console, layout, loading, empty, error, permission, and deferred-invite states are reviewed.
11. No critical placeholder route remains within the approved Phase 12 scope.
12. An owner-facing completion/evidence record explicitly replaces the current NO-GO status.

## Phase 13: START AUTHORIZATION

Phase 13 may begin only when all items below are satisfied:

1. Phase 13 dependencies are listed and mapped to specific implemented/released capabilities.
2. Phase 10 and Phase 12 satisfy their release gates above.
3. Any Phase 10 or Phase 12 dependency exception has a dated, explicit owner approval, approved scope, risk, expiration/compensating control, and named evidence owner.
4. No exception waives a NO-GO blocker, critical tenant-isolation issue, unresolved owner decision, or required migration validation.
5. Phase 13 work is not inferred from roadmap prose or a kickoff alone.
6. A current gate decision record identifies Phase 13 dependencies as verified and records approval to start.

Until these gates are satisfied, Phase 13 remains **NOT AUTHORIZED**.
