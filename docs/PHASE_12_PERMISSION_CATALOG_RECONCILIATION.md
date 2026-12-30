# BizFlow ERP - Phase 12 Permission Catalog Reconciliation

**Audit date:** 2026-12-16
**Scope:** Permission catalog reconciliation only
**Database changes:** None
**Migration 004 changes:** None
**Final status:** RECONCILED - approved live correction completed 2026-12-17

## 1. Executive finding

The 44-versus-45 discrepancy is a real seed/catalog drift.

- Live `bizflow_erp` permissions: 44
- Live distinct permission codes: 44
- Seed permission entries: 45
- Seed distinct permission codes: 45
- Live extra identifiers: none
- Live missing identifiers: exactly `employees:salary:read`

No live permission identifier was renamed or deleted. The live and seed definitions match for every permission present in both catalogs.

## 2. Exact missing permission

| Field | Value |
|---|---|
| Code | `employees:salary:read` |
| Module | `employees` |
| Action | `salary:read` |
| Description | `View employee salary and compensation` |

This permission is implemented and tested in employee salary visibility code. Its absence from `bizflow_erp` prevents authorized salary visibility even though the application and seed understand the permission.

## 3. Why the discrepancy exists

Phase 9 documentation and source show that `employees:salary:read` was intentionally added to `database/seeds/seed.sql`.

The seed defines:

- Super Admin: all seed permissions
- Admin: all seed permissions except `roles:manage` and `settings:manage`
- Manager: selected operational permissions
- Staff: selected operational permissions

No Phase 9 or Phase 12 database migration was used to reconcile an already-seeded database. The live catalog was created or updated before this permission was present. Therefore:

- the live catalog retains 44 rows;
- the seed declares 45;
- no live role assignment exists for `employees:salary:read`;
- the drift is an implementation/deployment reconciliation defect, not a requirement to delete or rename a permission.

The seed insert is idempotent:

```sql
INSERT INTO permissions (code, module, action, description) VALUES (...)
ON CONFLICT (code) DO NOTHING;
```

However, the full seed exits early when the BizFlow Enterprise demo company already exists. It therefore does not repair role assignments in an existing seeded database. A separate repair is required to insert the permission and assign it according to the approved seed policy.

## 4. Full metadata comparison

Every live permission identifier that exists in the seed has matching:

- `code`
- `module`
- `action`
- `description`

No live-vs-seed metadata mismatch or duplicate permission code was found.

## 5. Live role and permission assignments

Live role-permission counts:

| Company | Role | Live permission count |
|---|---|---:|
| 1 | Super Admin | 44 |
| 1 | Admin | 42 |
| 1 | Manager | 27 |
| 1 | Staff | 9 |
| 2 | Super Admin | 44 |
| 2 | Admin | 42 |
| 2 | Manager | 12 |
| 2 | Staff | 5 |

Live assignments of `employees:salary:read`: none.

Seed intent for the 45-row catalog would be:

- Super Admin: 45 permissions in each company
- Admin: 43 permissions in each company
- Manager and Staff: unchanged by the new permission because they are not assigned it in the seed policy

No existing live role or membership assignment is known to need deletion or renaming. The repair should add only the new permission and the two intended system-role assignments.

## 6. Approval-only repair proposal

No database change was applied.

The proposed repair is idempotent and tenant-safe:

```sql
BEGIN;

INSERT INTO permissions (code, module, action, description)
VALUES (
    'employees:salary:read',
    'employees',
    'salary:read',
    'View employee salary and compensation'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.is_system = TRUE
  AND r.slug IN ('super_admin', 'admin')
  AND p.code = 'employees:salary:read'
ON CONFLICT DO NOTHING;

COMMIT;
```

This proposal:

- inserts one missing permission only;
- assigns it only to system Super Admin/Admin roles;
- does not assign it to Manager, Staff, or custom roles;
- does not delete or rename an existing permission;
- does not alter existing membership IDs or role assignments;
- does not change global identity or tenant boundaries;
- is idempotent.

If implemented as a migration or repair script, it should run in a transaction and include post-change assertions.

## 7. Post-repair assertions

Before changing any live release state:

1. Permission table has 45 unique codes.
2. `employees:salary:read` metadata equals the exact seed definition.
3. No live permission code was deleted or renamed.
4. Every live Super Admin role has the permission.
5. Every live Admin role has the permission.
6. Manager and Staff assignments remain unchanged unless a separately approved role policy changes.
7. Custom role assignments remain unchanged.
8. Company membership IDs and role assignments remain unchanged.
9. Company 1 and Company 2 remain tenant-isolated.
10. Role/catalog APIs report the reconciled catalog and assignments.

## 8. Validation results

| Validation item | Status | Evidence |
|---|---|---|
| Live permission catalog inventory | PASS | 45 live rows and 45 distinct codes in `bizflow_erp` after reconciliation. |
| Seed catalog inventory | PASS | 45 unique seed entries. |
| Exact missing/extra comparison | PASS | Missing only `employees:salary:read`; no extras or metadata mismatches. |
| Live role assignment inventory | PASS | Existing counts and assignments verified read-only. |
| Seed idempotency validator | PASS | `npm run db:seed:validate` passed. |
| Disposable first seed execution | PASS | Seed created 45 permissions. |
| Disposable second seed execution | PASS | Demo-company guard skipped the second seed; no duplicate demo company/user/permission behavior observed. |
| Live catalog repair | PASS | Applied 2026-12-17 in one transaction; inserted one permission and four Super Admin/Admin role assignments. |
| Permission catalog reconciliation | PASS | Live and seed catalogs are reconciled at 45 unique codes. |
| Tenant isolation and RBAC | PASS | Full isolated backend suite passed 79/79. |
| Last-active-admin protection | PASS | Phase 12 suite passed last-admin rollback coverage. |
| Membership-removal security regression | PASS | Phase 12 suite passed 17/17. |
| Frontend production build | PASS | Vite transformed 650 modules and built successfully. |
| Responsive browser checks | PASS | 1440px, 768px, and 375px route checks passed for all eight routes. |

## 9. Commands executed

- Read-only live catalog/role inventory query against `bizflow_erp`.
- Live-versus-seed permission metadata comparison.
- `npm run db:seed:validate`
- Disposable PostgreSQL 19 migrations 001-003 and seed execution twice.
- `npm test --prefix server`
- `npm run build`
- `npm run db:migrate:validate`
- `npm run db:migrate:status`

All disposable clusters were stopped and removed. Migration 001-003 status remains 001, 002, and 003 applied; no migration 004 or new repair migration was created/applied.

## 10. Final blocker assessment

**PASS:** live `bizflow_erp` reconciliation completed on 2026-12-17.

The minimal approved repair was applied in one PostgreSQL transaction:

- inserted exactly `employees:salary:read`;
- assigned it to every live system Super Admin and Admin role;
- left Manager, Staff, and custom role assignments unchanged;
- inserted no other permission;
- final live catalog count: 45 permissions;
- final distinct code count: 45;
- live missing Super Admin/Admin assignments: 0.
