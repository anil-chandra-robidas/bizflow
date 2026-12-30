# BizFlow ERP - Phase 9 Readiness Report

**Status:** Planning readiness review complete
**Recommended implementation:** Phase 9 - HR & Department Management
**Scope:** Employees and Departments only
**No implementation started**

## 1. Phase 8 Exit State

Phase 8 remediation is complete:

- Migration 003 is applied to `bizflow_erp` and `bizflow_erp_test`.
- Supplier-payment replay protection is implemented.
- Payment/expense numbering uses company locking.
- Goods receipt product locks use ascending product-ID order.
- Receipt/payment frontend key lifecycle uses retained logical keys.
- Complete backend suite passes on `bizflow_erp_test`.
- Frontend build passes.
- No Phase 9 code or schema work has started.

## 2. Recommended Phase 9 Scope

Phase 9 should implement:

- Employee directory
- Employee create/edit/detail/profile
- Department directory/create/edit/detail/archive
- Department and employee tenant isolation
- Optional user identity association
- Employee and department active unique constraints
- Circular manager assignment handling
- RBAC
- Activity logging
- Responsive Stitch pages

Stitch references remain `j1`, `j2`, `j3`, `k1`, `k2`.

Routes remain:

- `/employees`
- `/employees/new`
- `/employees/:id/edit`
- `/employees/:id`
- `/departments`
- `/departments/:id`

## 3. Authentication Dependency

Phase 9 must use existing authentication middleware:

- Bearer JWT verification
- Company-selection claim rejection
- Live `users.token_version` validation
- Active user validation
- Active company membership validation
- Active company validation
- Live company role and permission loading

Employee `userId` linking must validate the target user and active company membership rather than trusting client membership or company IDs.

## 4. Company-Membership Dependency

The existing `company_memberships` table is required for:

- User-to-company authorization
- Live membership status
- Company-scoped role lookup
- Composite employee user/member relationships
- Audit actor validation

Employee and department mutations must derive `companyId` from authenticated context only.

Cross-company department, employee, manager, or user resources must return `404` while permission denial remains `403`.

## 5. RBAC Dependency

Expected baseline permissions:

- `employees:read`
- `employees:create`
- `employees:update`
- `employees:delete`
- `departments:read`
- `departments:create`
- `departments:update`
- `departments:delete`

The existing `requirePermission()` middleware should protect every route. Frontend route guards remain UX only; backend permission checks are authoritative.

Salary visibility, if exposed, should be part of an explicit permission decision rather than assumed from employee read.

## 6. Audit-Logging Dependency

Employee and department mutations must use the existing `activity_logs` table transactionally.

Required audit fields:

- `company_id`
- `user_id`
- `action`
- `entity_type`
- `entity_id`
- `description`
- `old_values`
- `new_values`
- IP address and user-agent where available

Department and employee create/update/archive operations must commit or roll back with their audit rows.

## 7. Existing Schema Dependencies

Existing schema support:

- `departments`
- `employees`
- `users`
- `company_memberships`
- `activity_logs`

Existing constraints:

- Active department name/code uniqueness
- Active employee code/email uniqueness
- One active employee-to-user link per company
- Deferred department manager employee FK
- Tenant composite IDs

No Phase 9 migration is assumed. A migration would require separate approval if new schema fields are found necessary.

## 8. Circular Manager Dependency

Department manager assignment depends on the deferred circular FK:

1. Create department without manager.
2. Create/update employee.
3. Set department manager in the same transaction.
4. Verify manager is tenant-owned.
5. Define and verify cross-department manager policy.

This must not introduce hard deletes or break the existing circular FK.

## 9. Phase 8 Carry-Forward Risks

Before Phase 9 implementation:

- Supplier-payment replay protection is resolved.
- Payment-number concurrency is resolved.
- Receive lock ordering is resolved.
- Frontend retry-key lifecycle is resolved.
- Supplier payment overdue/due-date calculation remains unsupported.
- Purchase payout accounting classification remains unresolved.
- Payment and receipt UI still requires responsive/browser QA in deployed browsers.

No carry-forward risk requires Phase 9 schema changes.

## 10. Phase 9 Readiness Verdict

**Phase 9 planning:** READY

**Phase 9 implementation:** WAITING FOR EXPLICIT APPROVAL

No migration, code, data, or deployment work for Phase 9 has been performed.

