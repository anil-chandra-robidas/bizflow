# BizFlow ERP - Migration 004 Blocker Matrix

**Review date:** 2026-12-14  
**Overall status:** **NO-GO — Migration 004 remains unapplied and unauthorized for creation**

## Resolved by Read-Only Evidence

| Item | Evidence | Status |
|---|---|---|
| Supplier composite key | Live catalog contains `uq_suppliers_id_company UNIQUE (id, company_id)`. | Resolved; do not add a duplicate supplier key. |
| Payment-link duplicates | Full-row query, with no `deleted_at` filter: income 0 duplicate groups; expenses 0 duplicate groups. | Clear for the queried live snapshot. |
| Archived payment links | Income 2 linked rows, 0 archived; expenses 1 linked row, 0 archived. | No archived link conflict exists in this snapshot; repeat immediately before any separately approved migration. |
| Cross-company source mismatches | Payment→sale/purchase, income→sale/payment, expense→supplier/payment each returned 0. | Clear for the queried live snapshot only. |
| Existing source-link delete actions | Payments→sale/purchase: `RESTRICT`; income→sale/payment and expenses→supplier/payment: `SET NULL`; all inspected FKs use `ON UPDATE NO ACTION`. | Verified; exposes the conflict below. |
| Membership key | `uq_company_memberships_user_company` exists. | Valid event actor/company FK target; active status remains application authorization. |

## Resolved by Isolated PostgreSQL 19 Evidence

| Item | Evidence | Status |
|---|---|---|
| Composite `SET NULL` with a required tenant column | Disposable PostgreSQL 19 test: deleting the parent raised `23502 NOT NULL VIOLATION`; PostgreSQL attempts the action against all composite FK columns. | Resolved: do not use composite source `SET NULL`. |
| Composite `RESTRICT` delete behavior | Disposable test: deleting a referenced parent raised a `RESTRICT` foreign-key violation. | Resolved: suitable for replay/event references. |
| Composite `NO ACTION` delete behavior | Disposable test: deleting a referenced parent raised a foreign-key violation. | Resolved: valid blocking policy but not required for the recommended event design. |
| Tenant-composite mismatch | Disposable test: `(payment_id, company_id)` insertion failed when the parent pair was absent. | Resolved: composite keys protect cross-company event/source pairs. |
| Simple-FK `SET NULL` | Disposable test: deleting a simple-FK parent nulled `payment_id` and preserved `company_id`. | Resolved: existing source FK behavior must remain unchanged. |
| Archived payment-link uniqueness shape | Disposable test: all-row partial unique index rejected duplicate active/archived links. | Resolved for the index shape; real target-row preflight remains required. |
| Transaction DDL rollback | Disposable test: duplicate relation DDL was followed by `ROLLBACK`; `to_regclass` returned NULL. | Resolved for transaction rollback shape; migration checksum and runner validation remain not run. |

An isolated private PostgreSQL 19 cluster was initialized on loopback port 55432. `bizflow_phase10_test` was the only database used for migration application and synthetic validation. Migrations 001–003 were applied unchanged. Migration 004 was not created or applied.

## Blocking Decisions and Validation Gaps

| ID / severity | Blocker and evidence | Impact | Recommended resolution | Approval required |
|---|---|---|---|---|
| B1 — Resolved/Policy | **Composite FK delete behavior conflicts with the broad proposed source hardening.** Existing `income.sale_id`, `income.payment_id`, `expenses.supplier_id`, and `expenses.payment_id` FKs use `ON DELETE SET NULL`. | Broad composite `RESTRICT` source FKs would change established delete behavior. Composite source `SET NULL` would also attempt to null required `company_id`. | Preserve existing source FKs unchanged. Use `RESTRICT` only for replay/event references. | Owner confirmation of this narrowed 004 policy remains required. |
| B2 — High | **Broad source-link hardening is not included in the latest approved-in-principle policy.** | 004 scope must be frozen to event/replay integrity plus tenant event references, not existing source delete changes. | Keep source links unchanged; review broader database source hardening in a later separately approved migration. | Explicit owner approval of the event-only 004 scope. |
| B3 — Partially Resolved | **Isolated PostgreSQL validation availability.** A private PostgreSQL 19 `_test` database can be initialized locally, and Migrations 001–003 apply cleanly. | Delete/FK/tenant/archive/rollback test evidence exists for synthetic shapes, but the uncreated 004 DDL and runner behavior are not run. | After explicit 004 approval, author 004 and run it only in the isolated `_test` database; retain synthetic evidence and add migration-specific validation. | Separate owner approval for 004 creation and test execution. |
| B4 — High | **Legacy Sales clients are not replay-aware.** Current Sales create/payment endpoints do not require keys; compatibility/cutoff is pending. | Immediate key enforcement could break clients; an acceptance window remains non-replay-safe. | Coordinate client key generation and immutable payload retention with server rollout; record start/cutoff and missing-key behavior before enabling mandatory keys. | Owner approval of mandatory Sales idempotency and the exact compatibility policy/cutoff. |
| B5 — High | **Four operation scope remains pending.** `sale_create`, `sale_payment`, `manual_income_create`, and `manual_expense_create` are proposed, but the owner decision matrix does not approve their complete first-release scope. | The table/checks and backend release dependencies may be overbuilt or incomplete relative to approved product scope. | Record which operations are required and whether key scope is `(company_id, actor_user_id, key)` for all new operations. Preserve Purchase `(company_id, key)` separately. | Explicit approval of the operation set and key scope. |
| B6 — Critical | **No 004-specific migration or runner validation gate is recorded or run.** Existing runner behavior is reported as transactional/checksummed, but 004-specific event/index/FK expectations and failure checksum behavior are unverified. | A migration could be marked applied without verifying the complete invariant set. | Author 004 only after approval; add/confirm validator assertions and execute migration success/failure checks in the isolated `_test` database. | Technical owner approval of validator requirements and explicit approval to create/run 004 in the isolated test environment. |
| B7 — Medium | **Same-source guarantees exceed pairwise tenant FKs.** Sales triple keys are proposed; Purchase 003 event refs are individually company-scoped but do not by themselves prove the IDs are one payout. Manual event checks cannot prove the referenced row is standalone. | Same-company but semantically mismatched rows may still be associated if service writes are wrong. | Keep payment/expense/purchase and manual-only invariants in the source services, enforce in transactions, and add adversarial integration tests. Consider further DB constraints only in a separately reviewed design. | Product/source ownership approval; any additional schema coupling needs separate approval. |
| B8 — Medium | **Replay exactness is ambiguous.** `JSONB` plus status replays JSON value, not original bytes/headers. Event retention is proposed as indefinite but remains unapproved. | API consumers may expect byte-identical responses; event growth/retention obligations are not defined. | Define replay as status plus JSON value and retain indefinitely while promising replay; alternatively approve a representation/retention design before implementation. | Owner/API contract approval for replay exactness and retention. |
| B9 — Medium | **Migration lock window is not measured.** The runner uses one transaction per migration; index/FK locks persist through commit and `CREATE INDEX CONCURRENTLY` cannot run in that transaction. | Application writes may block during unique index/FK creation and validation. | Measure against representative isolated/staging data; split/stage only if necessary and separately approved. | Operational approval of the final lock/maintenance plan before any future production migration. |

## Final Recommendation

**NO-GO.** The composite delete-policy conflict is resolved by the latest policy: preserve existing source FKs and use `RESTRICT` for replay/event references. Isolated PostgreSQL 19 validation confirms the composite `SET NULL` failure, blocking policies, tenant-composite mismatch rejection, all-row index shape, simple `SET NULL`, and transaction rollback shape.

Migration 004 remains blocked because owner decisions for replay operations/key scope/retention/replay representation, the event-only scope, real target preflight, migration-specific validation, lock/backup/failure policy, and Sales compatibility remain unresolved or unexecuted. Migration 004 must not be created or applied.

## Precise Owner Decisions Still Required

1. Approve the event-only Migration 004 scope, excluding broad composite changes to existing source FKs.
2. Approve or reject durable idempotency for `sale_create`, `sale_payment`, `manual_income_create`, and `manual_expense_create`.
3. Approve the replay key scope `(company_id, actor_user_id, idempotency_key)` for Sales/Finance while preserving Purchase's `(company_id, idempotency_key)`.
4. Approve the Sales 30-day compatibility option and its definitive start/cutoff or choose another cutoff policy.
5. Approve replay meaning as status plus JSON value, or require byte-identical body/selected headers.
6. Approve indefinite event/response retention or approve a separate retention policy.
7. Approve all-row payment-link uniqueness for active and archived income/expense rows.
8. Approve the manual Finance/source boundary and whether `Inventory Purchase` is reserved or restricted.
9. Approve the final migration validator assertions and migration checksum/status behavior.
10. Approve lock-window, backup, forward-fix, and failure-recovery requirements before any future production migration.
