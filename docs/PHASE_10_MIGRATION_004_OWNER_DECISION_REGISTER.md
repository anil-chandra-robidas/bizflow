# BizFlow ERP - Phase 10 Migration 004 Owner Decision Register

**Audit date:** 2026-12-16
**Status:** PENDING OWNER DECISION
**Scope:** Decisions required before Migration 004 design can be approved or any 004 SQL/implementation may begin.

Recommendations below are evidence-based proposals, not approvals.

## 1. Event-only scope

**Current documented position:** The event table is proposed for durable write replay across Sale create, Sale payment, manual Finance income, and manual Finance expense. Existing Purchase 002/003 replay tables and behavior remain separate and unchanged. Event records are replay infrastructure, not a second financial ledger.

**Conflicting or incomplete evidence:** Planning documents disagree on whether 004 is event-only or broadens source-FK enforcement, and whether all four operations must launch together. Event-only scope is the current recommendation.

**Recommended option:** Event-only 004: preserve existing source-FK delete actions and add only replay identity and tenant event references. Keep business rows and totals in their existing tables.

**Risks and trade-offs:** Broad source-FK changes can alter established `SET NULL` behavior; event-only scope leaves cross-company direct-write risks to application guards and separately approved hardening.

**Exact owner approval required:** Explicitly approve or reject durable events for each operation; exclude or include it in launch scope; confirm every event is excluded from accounting totals and is replay/audit infrastructure only.

**Status:** PENDING OWNER DECISION

## 2. Replay operations and key scope

**Current documented position:** Proposed key scope is `(company_id, actor_user_id, idempotency_key)` for Sale and manual Finance operations. Purchase remains `(company_id, idempotency_key)`. The canonical payload should be a versioned SHA-256 representation of validated and normalized fields.

**Conflicting or incomplete evidence:** It is unresolved whether all operations use the same actor-plus-key scope, whether key reuse across operations is forbidden, and whether canonicalization/version rules are approved.

**Recommended option:** Use actor-plus-key for user-directed new operations, retain Purchase scope unchanged, include `operation_type` and canonicalization version in the fingerprint, and never allow a key to move across operations.

**Risks and trade-offs:** A user-only key scope may block or differ across shared service clients; company-only scope can collide across users. Cross-operation reuse must remain deterministic.

**Exact owner approval required:** Approve operation list, exact key scope, canonicalization rules/default handling, operation binding, and payload mismatch handling.

**Status:** PENDING OWNER DECISION

## 3. Sales compatibility cutoff

**Current documented position:** Option A proposes 30 calendar days of missing-key compatibility from a coordinated release, then mandatory keys for Sale create and Sale payment. No release or cutoff date exists. Actual Sales source has no replay handling.

**Conflicting or incomplete evidence:** Drafts imply coordinated handling exists; source evidence says it does not. Stale-client response and rollback/telemetry behavior are undocumented.

**Recommended option:** Coordinate a key-aware client/server release, set an explicit release date and UTC cutoff, and reject missing keys after cutoff with an actionable update message. If implementation capacity or rollout risk differs, owners may choose immediate enforcement.

**Risks and trade-offs:** A grace period permits duplicate effects during rollout; immediate rejection may interrupt unupdated clients.

**Exact owner approval required:** Approve Option A or an alternative; exact coordinated release date; exact UTC cutoff; stale-client response; temporary versus permanent legacy support; telemetry and rollback trigger.

**Status:** PENDING OWNER DECISION

## 4. Replay semantics

**Current documented position:** Proposed exact replay returns the stored HTTP status and JSON value for the same normalized operation/payload. A mismatch should return `409`; a uniqueness race should re-read the event or conflict. Original failure handling and concurrency outcomes are incomplete.

**Conflicting or incomplete evidence:** “Exact replay” may mean JSON value or byte-identical body/headers. The response for replay after an original failure is not resolved. Concurrent first requests are not specified.

**Recommended option:** Replay only successful stored responses if the original terminal state was successful. Store status and JSONB value, not raw bytes or secrets; return `409` for operation/resource/payload mismatch. Serialize concurrent first use so one request wins and the other re-reads the saved result or receives a deterministic conflict.

**Risks and trade-offs:** JSONB may change formatting; storing failed responses can leak payload/PII or extend replay guarantees beyond owner intent. Overly strict concurrency handling can turn a true first use into a conflict.

**Exact owner approval required:** Define exact successful replay response; original-failure behavior; payload/key reuse rules; concurrent request behavior; whether headers/body bytes are replayed; and canonicalization version mismatch behavior.

**Status:** PENDING OWNER DECISION

## 5. Retention

**Current documented position:** Proposed design does not approve a retention period and recommends retaining event records indefinitely unless approved otherwise. Payment-link uniqueness may include archived rows. Existing audit requirements and replay guarantees are separate.

**Conflicting or incomplete evidence:** Archival/deletion interactions, audit retention, replay guarantee duration, and owner obligations are undocumented.

**Recommended option:** Retain replay events for the approved audit period; do not delete events independently of referenced records; use append-only/forward-fix policy. Define separate expiry for operational idempotency cache only if non-retained key reuse is acceptable.

**Risks and trade-offs:** Short retention removes replay guarantees; indefinite retention increases storage and privacy risk. Deleting business/audit parents must not orphan or weaken replay evidence.

**Exact owner approval required:** Retention periods for event and key data; archival format; deletion authority; audit retention; replay duration; behavior after key/event archival; legal/operational hold policy.

**Status:** PENDING OWNER DECISION

## 6. Migration validation and operations

**Current documented position:** Migration 004 is absent. The runner uses lexicographically sorted 3-digit files, SHA-256 checksums, an advisory lock, and an explicit transaction per migration with rollback. Offline validation and 002/003 table checks exist. No 004-specific validator exists.

**Conflicting or incomplete evidence:** Required target data preflight, clean/upgrade/representative validation, lock/timeout, backup/recovery, and post-schema assertions are only proposed.

**Recommended option:** Prohibit execution until exact SQL is approved, then validate only on a disposable `_test` database and a separately approved upgrade fixture. Require backup and lock evidence before deployment.

**Risks and trade-offs:** Transactional DDL protects failed migrations but can hold locks while long constraints/index validation runs. `CREATE INDEX CONCURRENTLY` is incompatible with the runner transaction model.

**Exact owner approval required:** Approve the following evidence gates:

- clean-database migration validation;
- upgrade validation from migrations 001-003/currently applied schema;
- representative-data validation, including archived and cross-company fixtures;
- transaction/rollback behavior for DDL failure;
- lock and statement timeout limits;
- backup, restore/recovery, and forward-fix expectations;
- post-migration catalog, constraint, index, checksum, and data assertions;
- explicit evidence package required before changing NO-GO to GO.

**Status:** PENDING OWNER DECISION
