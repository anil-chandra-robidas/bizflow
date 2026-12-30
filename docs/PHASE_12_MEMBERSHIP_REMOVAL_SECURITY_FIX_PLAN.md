# BizFlow ERP - Phase 12 Membership Removal Security Fix Plan

**Plan date:** 2026-12-16
**Source finding:** `docs/PHASE_12_FINAL_RELEASE_AUDIT.md`
**Status:** APPROVAL REQUIRED — implementation not authorized

## Objective

Add transaction-local live authorization for `DELETE /api/users/:id` so membership removal cannot race or inherit stale `users:manage` authority.

No application code is changed by this plan.

## 1. Affected endpoint and code path

- Frontend: calls the user service from `client/src/features/users/services/usersApi.js`.
- Route: `server/src/routes/user.routes.js`
- Controller: `deleteCompanyUserMembership()` in `server/src/controllers/user.controller.js`
- Service: `removeCompanyMembership()` in `server/src/services/user.service.js`
- Repositories:
  - `lockCompanyForAdminMutation()`
  - `findCurrentActorPermissions()`
  - `findMembershipById(..., { forUpdate: true })`
  - `countActivePermissionHolders()`
  - `deleteMembership()`
- Audit: `insertActivityLog()` in `server/src/repositories/audit.repository.js`
- Transaction helper: `withTransaction()` in `server/src/config/db.js`

The route currently requires:

1. authentication;
2. active membership;
3. verified company context;
4. rejection of client company override;
5. `users:manage`.

The controller forwards `req.companyId`, the actor user ID, the actor membership ID, the target membership ID, and audit metadata to the service.

## 2. Current authorization checks

### Request boundary

The route middleware loads live session state and permissions when `authenticate()` runs, then `requirePermission('users:manage')` checks that request-time permission set.

This proves that the caller had `users:manage` when the HTTP request was authenticated.

### Transaction boundary

`removeCompanyMembership()` starts a PostgreSQL transaction, locks the company row with `FOR UPDATE`, snapshots active permission holders, locks/finds the target membership, deletes it, re-counts active permission holders, and inserts an activity log before commit.

The transaction already protects the last-admin invariant for both `users:manage` and `roles:manage`, and the transaction rolls back every write if any guard fails.

## 3. Why the current check can become stale

Authentication and route authorization execute before the mutation transaction. A role or permission change can complete after authentication but before the removal transaction executes.

Likewise, two removal/admin mutations can overlap. Route middleware alone is not transaction-local and cannot prove which transaction won serialization or which role permissions are live when removal is committed.

Repeating an unlocked permission query inside the transaction is also insufficient: PostgreSQL could read role/membership changes according to transaction isolation, while another mutation that bypasses consistent serialization could commit concurrently.

## 4. Proposed fix

Extend `removeCompanyMembership()` to use the same live-authority pattern already used by role assignment and membership status changes:

1. Preserve the existing self-removal check before opening the transaction.
2. Open `withTransaction()`.
3. Lock the company row with `lockCompanyForAdminMutation()` and preserve the existing 404 behavior if the company is no longer active.
4. Call `assertLiveActorPermission(..., 'users:manage')` after acquiring the company lock.
5. Snapshot active `users:manage` and `roles:manage` holder counts.
6. Load the target membership using `findMembershipById(companyId, membershipId, client, { forUpdate: true })`.
7. Delete only if the target exists and belongs to the verified company.
8. Re-count holders and run `assertAdministratorsNotLockedOut()` before audit insertion or commit.
9. Insert the removal audit row in the same transaction.
10. Return only after successful commit.

The proposed first transaction operation remains the company-row `FOR UPDATE`, as in role assignment/status/removal. All Phase 12 role, status, permission, and removal mutations must continue to acquire this same company lock before changing authority.

This uses native PostgreSQL `pg` transactions and introduces no migration or ORM.

## 5. Concurrent changes

PostgreSQL's company-row lock serializes Phase 12 privileged mutations that use `ensureCompanyLock()`/`lockCompanyForAdminMutation()`.

For concurrent requests:

- The first mutation locks the company row and observes/reapplies the live authority state.
- The second mutation waits, then performs its live permission/holder checks against the serialized post-first state.
- A permission loss by the actor causes the waiting removal to return `403`.
- A removal or role change that would remove the last allowed administrator causes `409` and a transaction rollback.
- Locking the target membership with `FOR UPDATE` additionally prevents a second mutation from deleting or changing the same target after resolution.

The fix is not to add only another middleware check or unlocked SQL query. The consistent company lock plus transaction-local live permission query is the concurrency control.

## 6. Tenant isolation and last-admin protection

Tenant isolation remains enforced because:

- the route derives `companyId` only from verified authentication context;
- client tenant override fields remain forbidden;
- all target lookups include `companyId`;
- all updates/deletes include both membership ID and company ID;
- role and permission joins remain scoped to `companyId`;
- live actor permissions require matching user, active membership, company, and active user/company state.

Last-admin protection remains enforced because the before/after holder count check is executed inside the same transaction after the target delete, before audit insertion and commit.

The proposed fix will not change global user state or membership data in another company. It does not introduce owner semantics or alter role/catalog policy.

## 7. Proposed test changes

The Phase 12 test should be expanded only for this security path. No migration or catalog fixture change is required.

### Unauthorized live removal

Create an actor that starts with `users:manage`, obtain a valid token, then remove `users:manage` from its assigned role in a setup transaction or fixture role. Submit removal using the existing token.

Expected:

- removal returns `403`;
- target membership remains present;
- no removal audit row is written;
- no global user or second-company membership changes.

This verifies stale request-boundary permission after live permission loss.

### Concurrent membership removal and role permission removal

Run, against one target and one actor setup:

- removal request as an existing administrator;
- role permission removal that removes `users:manage` from the actor's role.

Expected one of these deterministic outcomes:

- actor permission removal succeeds and removal returns `403`;
- or removal succeeds while it is serialized first, followed by a valid permission-removal outcome that preserves the last-admin invariant.

The test must assert:

- exactly the permitted outcome is committed;
- no unauthorized removal succeeds;
- no transaction leaves a partial removal/audit state;
- last-admin counts remain valid.

### Concurrent removal of the same target

Issue two removal requests for the same membership.

Expected:

- one returns `200`;
- the second resolves as `404` or `409` based on implementation's exact not-found response;
- only one removal audit row is written;
- global user and other-company memberships remain intact.

### Live authority lost through actor suspension

Suspend or reactivate actor state and use an existing token.

Expected:

- suspended actor cannot pass live in-transaction authority;
- removal returns `403`;
- target remains unchanged.

### Last-admin removal

Attempt to remove the final active `users:manage` holder or alter its role/status in a way that reduces the holder count to zero.

Expected:

- removal or authority change returns `409`;
- all writes and audit changes roll back.

### Cross-company removal

Use Tenant A actor credentials and Tenant B membership ID.

Expected:

- `404` tenant-safe response;
- no cross-company delete.

### Unauthorized removal without permission

Create or reuse a role that lacks `users:manage`.

Expected:

- route returns `403`;
- no transaction mutation or audit row occurs.

## 8. Files proposed for later implementation

If approved, implementation should remain surgical:

- `server/src/services/user.service.js`
- `server/tests/phase12-user-management.test.js`

No migration, seed, route, controller, catalog, frontend, invitation, or unrelated module is required for the fix.

## 9. Verification commands proposed for later approval

After implementation approval:

1. Run the smallest Phase 12 test file:
   - `npm test --prefix server -- --test-name-pattern="Phase 12..."` if supported; otherwise run the existing Phase 12 test command established by the repository.
2. Run the full backend suite.
3. Run backend syntax/build checks already used for the project.
4. Inspect test output and database fixture cleanup.
5. Confirm no migration or live database state changed.

These commands are not executed by this plan.

## 10. Status

- **PASS:** Existing company-lock, target-row lock, tenant scoping, audit transaction, and last-admin count patterns.
- **FAIL:** Membership removal does not revalidate live `users:manage` inside the transaction.
- **BLOCKED:** Implementation requires explicit user approval of this plan.
- **NOT RUN:** Proposed regression tests and implementation verification have not been executed.

## Approval gate

No application source or test file has been modified. This plan is ready for explicit approval before implementation.
