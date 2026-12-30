# Phase 12 — User Management & Roles Baseline

**Audit scope:** Step 1 pre-implementation snapshot. This document records the repository and configured database state before implementation; no application source, dependency, migration, database record, or deployment was changed during that audit.

**Database evidence:** Read-only catalog and permission-catalog queries were run against the configured `bizflow_erp` database (`public` schema). No user, membership, or company business records were queried. The configured database's identity was confirmed; the catalog inspection did not validate application data quality or production runtime behavior.

## 1. Documents and design references inspected

- `docs/PRD.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/NEXT_PHASE_IMPLEMENTATION_PLAN.md`
- `docs/PAGE_MAPPING.md`
- `docs/COMPONENT_ANALYSIS.md`
- `docs/DATABASE_DESIGN.md` and `docs/DATABASE_RELATIONSHIPS.md` references found during RBAC documentation search
- Existing Phase 10/11 planning and implementation documentation
- `design-reference/n1._bizflow_user_management/code.html`
- `design-reference/n2._bizflow_roles_permissions/code.html`

The implementation and page-mapping plans describe user and role APIs/pages as planned features; they are not evidence that these features exist. A dedicated current authentication/RBAC design document was not found in the repository documentation search. Existing architecture, schema, seed, and auth implementation were therefore treated as the authoritative evidence.

## 2. Existing database schema and relationships

The configured database catalog confirms these relevant tables and columns:

| Table | Current fields and purpose |
|---|---|
| `users` | Global identity: `id`, `full_name`, `email`, `password_hash`, `phone`, `avatar_url`, `status`, `two_factor_enabled`, `token_version`, password-reset hash/expiry, `last_login_at`, timestamps, `deleted_at`. Status is constrained to `active` or `suspended`. |
| `company_memberships` | Company-specific access: `id`, `user_id`, `company_id`, `role_id`, `status`, timestamps. Status is `invited`, `active`, or `suspended`. No soft-delete or removed status column exists. |
| `roles` | Tenant-scoped role: `id`, `company_id`, `name`, `slug`, `description`, `is_system`, timestamps. `is_system` defaults false. |
| `permissions` | Shared catalog: `id`, `code`, `module`, `action`, nullable `description`, `created_at`. |
| `role_permissions` | Role-to-catalog mapping: `role_id`, `permission_id`, `created_at`; `(role_id, permission_id)` is the primary key. |
| `activity_logs` | Company/user attribution, action/entity identifiers, description, old/new JSON values, IP/user agent, timestamp. Suitable as the existing audit record surface, subject to confirming the current logging helper and transaction pattern during implementation. |

### Verified constraints

- Active global user emails are unique case-insensitively through a partial unique index on `LOWER(email)` where the account is not deleted.
- A user can have at most one membership per company: `UNIQUE (user_id, company_id)`.
- Membership status check permits `invited`, `active`, `suspended`.
- Membership-to-user and membership-to-company foreign keys use `ON DELETE RESTRICT`.
- Membership role tenancy is enforced by composite FK `(role_id, company_id) -> roles(id, company_id) ON DELETE RESTRICT`.
- Role names and slugs are unique within a company; `(id, company_id)` is unique; company deletion is restricted.
- `role_permissions` has a composite primary key. Its role and permission FKs cascade on deletion; deleting a role still fails while a membership references it because of the membership FK above.
- The permission catalog is not tenant-scoped. The role itself must be resolved and authorized within the requested company before permissions are added or removed.
- No invitation table or invitation-token/hash/expiry columns were found. `company_memberships.status='invited'` alone is not a secure invitation workflow.
- No owner/owner-id field or membership removal state exists in these tables.

### Global identity versus company membership

`users.status` is global and can affect access in every company. `company_memberships.status` is company-specific. Company-scoped user administration must not treat a membership suspension as a global account suspension. Editing global identity fields or disabling the global user requires a separate, explicit policy; the company user-management surface should otherwise limit itself to membership data and safe profile display.

Removing a company membership must never delete the global user. A future implementation must decide whether removal is a physical membership delete with an audit event (the current schema has no removed state) or whether to propose an additive membership lifecycle change. Re-joining an existing user must respect the unique user/company constraint and avoid creating duplicate memberships.

## 3. Existing roles and permission catalog

The seed defines company role templates named **Super Admin**, **Admin**, **Manager**, and **Staff**. Roles are still company-scoped database rows; the schema does not define global custom roles. `is_system` is the available reserved/system-role marker, but the schema itself does not prevent edits to such rows.

The configured database returned **44 permission records**, grouped using the actual `permissions.module` values:

| Module | Catalog permission codes |
|---|---|
| `dashboard` | `dashboard:read` |
| `products` | `products:read`, `products:create`, `products:update`, `products:delete` |
| `categories` | `categories:read`, `categories:create`, `categories:update`, `categories:delete` |
| `inventory` | `inventory:read`, `inventory:adjust` |
| `customers` | `customers:read`, `customers:create`, `customers:update`, `customers:delete` |
| `suppliers` | `suppliers:read`, `suppliers:create`, `suppliers:update`, `suppliers:delete` |
| `sales` | `sales:read`, `sales:create`, `sales:update`, `sales:delete` |
| `purchases` | `purchases:read`, `purchases:create`, `purchases:update`, `purchases:delete` |
| `employees` | `employees:read`, `employees:create`, `employees:update`, `employees:delete` |
| `departments` | `departments:read`, `departments:create`, `departments:update`, `departments:delete` |
| `finance` | `finance:read`, `finance:create`, `finance:update`, `finance:delete` |
| `reports` | `reports:read`, `reports:export` |
| `users` | `users:manage` |
| `roles` | `roles:manage` |
| `settings` | `settings:manage` |

The catalog descriptions include `users:manage` for inviting, editing, suspending, and removing users, and `roles:manage` for managing roles and permission assignments. The seed grants all catalog permissions to Super Admin; Admin receives all except `roles:manage` and `settings:manage`; Manager and Staff receive narrower explicit permission lists. These are seeded defaults, not safe authorization rules to hardcode into new APIs.

**Privilege-boundary issue:** A user with `users:manage` but not `roles:manage` still needs a defined way to assign memberships to eligible existing roles. The server must not permit assignment of a role whose effective permissions exceed the actor's authority (for example, assigning a role with `roles:manage` or `settings:manage` to bypass the separate permission). New roles must start with zero permissions. Permission IDs and permission arrays supplied by a client must be validated against the server catalog and company-scoped target role.

## 4. Existing authentication and membership behavior

- Authentication is JWT-based; password verification uses `bcryptjs`.
- Login normalizes email, uses a dummy bcrypt hash on unknown email, rejects inactive global accounts, and requires at least one active company membership.
- A single active membership creates a company session directly. Multiple active memberships use a short-lived company-selection token; selecting/switching company verifies that the user has an active membership for that company.
- The company access token contains user, company, membership, role, and token-version identifiers. Auth code resolves permissions from the role/company and returns them in the session payload.
- Company-scoped requests use authentication, active-membership, and company-context middleware. Existing tenant middleware also rejects client company overrides on protected module routes.
- Global account `token_version` supports invalidating existing sessions. A future membership deactivation/removal and role-change implementation must verify whether the current middleware observes changes immediately and whether relevant tokens or permission state need invalidation.
- No functional invitation/acceptance API or invitation token storage was found. The existing membership status `invited` does not provide expiry, one-time token use, or replay protection.
- Email delivery capability was not confirmed by the inspected auth/user search. Invitation email delivery is an implementation dependency; do not simulate successful delivery or expose raw invitation tokens as a substitute.

## 5. Existing API endpoints

Confirmed authentication routes:

- `POST /api/auth/login`
- `POST /api/auth/select-company`
- `POST /api/auth/switch-company` (authenticated, active membership, company context)
- `GET /api/auth/me`
- `POST /api/auth/logout`

The page map proposes `GET/POST /api/users`, `PUT/DELETE /api/users/:id`, `GET /api/roles`, `GET /api/permissions`, and role-permission endpoints. No functional user/role/permission API implementation surfaced in the source audit. The route map and backend route registry must be checked together before the implementation phase; documentation-only route listings are not evidence of working endpoints.

## 6. Existing frontend routes and Stitch pages

- `client/src/routes/AppRouter.jsx` maps `/users/*` to `ModulePlaceholderPage` protected by `users:manage`. `/users/roles` is therefore also a placeholder; no distinct `roles:manage` route is currently present.
- The `PAGE_MAPPING.md` entries for `/users` and `/users/roles` identify intended page names `UserManagementPage.jsx` and `RolesPermissionsPage.jsx`; the current router does not load those pages.
- Existing shared UI patterns documented/used in the application include `PageHeader`, `DataTable`, `FilterBar`, `Pagination`, `Modal`, `ConfirmDialog`, `AlertBanner`, form controls, status badges, `AppShell`, and `useAuth`.
- Stitch `n1` presents a user-management screen consistent with the existing ERP sidebar/design tokens and an invite-user workflow. `n2` presents role selection and a module/action permission matrix. `COMPONENT_ANALYSIS.md` describes an invite modal and a permission-matrix pattern. These are visual references, not implemented flows.
- The actual routes and component names should follow current app conventions after verifying the current `AppShell` navigation and permission visibility during implementation.

## 7. Missing functionality and required design/schema changes

### Application gaps

- Company-scoped user/member list, detail, search, pagination, status/role filters, and membership mutations.
- Invitation creation, delivery, resend/revoke/cancel, acceptance, expiry, duplicate handling, and replay protection.
- Company-scoped role CRUD, system-role protection, permission catalog API, permission assignment/removal, effective-permission display, and safe role assignment.
- Functional `/users` and `/users/roles` pages and client state/API integration.
- Last-owner/admin protection and tests for horizontal/vertical privilege escalation.

### Schema decision

The existing schema supports company-scoped custom roles, role permission mapping, and membership statuses, so ordinary role CRUD and membership role changes do not inherently require a schema migration.

A secure email invitation satisfying the requested hashed-token, expiry, revocation/resend, and replay requirements **does require additional durable invitation state**. The baseline design direction is a new company-scoped invitation record with normalized email, company and role references, inviter attribution, token hash (never raw token), expiry, lifecycle status/consumption timestamps, and a uniqueness rule for pending invitations per company/email. The exact columns, composite tenant FKs, and uniqueness/index strategy require review before a migration is authored.

Forward/rollback considerations for the eventual proposal:

- Add a new migration only; do not modify migrations 001–003.
- Forward migration must preserve existing users, memberships, roles, and permission mappings, and enforce invitation role/company consistency with a composite FK.
- Rollback may remove invitation records/table only after confirming pending invites can be discarded; it must never delete accepted global users or memberships.
- Validate the proposed migration and constraints on an isolated disposable PostgreSQL 19 database before any application code relies on them.
- **Do not create or apply Migration 004 in this Step 1 audit.** Phase 10 documentation previously gated Migration 004 on isolated validation and explicit owner approval; confirm the authoritative migration state and resolve that gate before selecting any new migration number.

Email-provider integration is not yet verified. If the repository has no usable mail delivery service/configuration, invitation delivery remains blocked until the owner selects or supplies an approved provider; do not return a false-success response.

## 8. Proposed file impact inventory

This is a forecast, not an instruction to create files in Step 1.

**Backend likely additions:** user/membership and role/permission repositories, services, controllers, validators, and routes in the existing `server/src/{repositories,services,controllers,validators,routes}` structure; route-index mount; guarded integration tests. Reuse existing authentication, tenant, permission, transaction, and activity-log conventions.

**Frontend likely additions:** user-management API/store/pages for member list/detail, invite/pending invites, membership edit, role list/create/edit, and permission matrix; existing `AppRouter` and `AppShell` navigation updates; shared confirmation/dialog/form/table components where appropriate. Preserve auth/company-switch state reset behavior.

**Database:** one additive invitation migration is expected only if the invitation requirements remain in scope after email infrastructure review. No database or application file was changed for this baseline.

## 9. Implementation dependencies and owner decisions

1. **Invitation delivery:** identify and approve existing email infrastructure/provider and URL/host configuration; otherwise mark sending/acceptance workflow blocked.
2. **Last administrator invariant:** the schema has no owner flag. Define whether protection means retaining at least one active membership with `users:manage`, `roles:manage`, both, or a separately designated company owner. Enforce this transactionally.
3. **User status semantics:** decide whether company admins can only suspend/reactivate `company_memberships`, while global `users.status` remains a system-level operation. Default recommendation: company-scoped member actions must not suspend the global identity.
4. **Removal semantics:** choose between audited physical deletion of the membership row (preserving the global user) and an additive removed state. Current schema offers only invited/active/suspended.
5. **Role assignment authority:** approve whether `users:manage` may assign existing roles subject to actor-permission subset checks, while `roles:manage` controls role creation and permission changes. A member must never be able to grant privileges they do not hold.
6. **System roles:** confirm system roles are immutable (recommended) and that custom roles can be deleted only when unassigned.
7. **Session changes:** define expected time-to-effect for role changes, membership suspension, and global suspension; use current database-backed membership/permission checks or explicit token invalidation accordingly.
8. **Migration gate:** verify Phase 10 Migration 004 status/approval independently before choosing the next migration identifier.

## 10. Security risks and mitigations required

- **Cross-company IDOR:** derive company solely from verified request context; qualify every membership, role, and join by company; use the composite role/company relationship; return not-found for cross-tenant IDs.
- **Vertical privilege escalation:** prevent assigning a more privileged role than the actor can grant; prevent self-escalation, permission-list injection, privilege broadening via edits, and changes to reserved roles.
- **Last-admin lockout/race:** protect the approved minimum active administrator inside a transaction with appropriate row locking; test concurrent removals/demotions.
- **Global account blast radius:** distinguish global user status from company membership status; never delete a global user to remove a company member.
- **Invitation theft/replay:** generate cryptographically random tokens, persist only a hash, enforce expiry and one-time state transition atomically, rate-limit/resend safely, and never log or return raw tokens outside the delivery path.
- **Privilege change propagation:** ensure suspended memberships and changed role permissions cease authorizing requests promptly, including existing JWT sessions.
- **Audit integrity:** write company/user attribution and role/membership before/after state in the same transaction as privileged mutations where feasible; avoid recording secrets, password hashes, or raw invitation tokens.
- **Email enumeration:** normalize email, handle existing users/memberships and duplicate invitations without leaking cross-company membership details.

Use the OWASP Authorization Cheat Sheet and Multi-Tenant Security Cheat Sheet as review references during implementation; this baseline is not a completed security review.

## 11. Testing strategy

After Step 1 approval, use the existing Node test runner and an isolated PostgreSQL database ending in `_test`. Never use the live `bizflow_erp` database for fixture writes.

- Validate schema proposal with migration validation and PostgreSQL 19 isolated forward/rollback tests before depending on it.
- Test membership list/search/pagination/status/role filters and strict company boundaries using two tenants and a multi-company user.
- Test invitations for new and existing identities, duplicates, expiry, resend/revoke, acceptance, concurrent acceptance, token replay, hash-only persistence, and delivery failure handling.
- Test role create/update/delete, assigned-role deletion, reserved-role protection, permission allowlist validation, empty default permissions, effective permissions, and privilege-subset enforcement.
- Test owner/admin invariant on suspension, removal, demotion, permission removal, and concurrent requests.
- Test cross-company IDs for users, memberships, roles, invitations, and permission assignment; unauthorized caller and no-permission behavior.
- Re-run login, JWT validation, company selection/switching, existing permission middleware, and Phase 10/11 regression tests without changing their behavior.
- Build the client and exercise responsive routes, forms, loading/empty/error states, and permission-driven action visibility.

## Step 1 outcome

The audit identifies the core blocker: user/role administration is mapped in documentation but remains a placeholder in the application, and there is no durable invitation-token schema or confirmed delivery path. Existing tables are sufficient for company-scoped custom roles and memberships; secure invite acceptance needs an additive schema proposal if retained in scope. No application implementation or migration has been started in this step.

## Verification and owner-decision addendum

The owner approved these policies for implementation:

- Keep at least one active member with `users:manage` and at least one active member with `roles:manage` in every company; they may be the same member.
- Deactivate/reactivate membership through `active`/`suspended`; explicit removal deletes only the company membership after audit and lockout checks. Never delete the global user.
- Company-scoped administration must not change global `users.status`.
- `users:manage` can assign existing roles only when the target role's effective permissions are a subset of the actor's. `roles:manage` controls custom role/permission changes, also subject to the actor's permission subset. System roles remain protected.
- Invitation tokens are random, hashed, one-time, expire after 72 hours, and resend rotates/revokes previous pending token state.
- Owner authorized an invitation schema proposal and isolated PostgreSQL 19 validation only. No migration creation/application was authorized.
- Owner chose to defer invitation delivery. No provider or mail dependency was found in the repository; invite-send/acceptance functionality remains blocked until an approved working provider is available.

On 2026-12-15 the configured catalog was re-read without business-record access. It contained 44 permissions, while `database/seeds/seed.sql` included an additional `employees:salary:read` permission not present in the live database. The owner later authorized the minimal reconciliation. On 2026-12-17 the live catalog was reconciled to 45 permissions and the missing permission was assigned only to system Super Admin/Admin roles.

Read-only migration registry inspection confirmed `001_initial_schema.sql`, `002_purchase_receipt_events.sql`, and `003_purchase_payment_events.sql` applied to the configured database. The Phase 10 Migration 004 gate remains unresolved; no numbered migration was created.

The additive invitation-table DDL proposal is in `docs/PHASE_12_INVITATION_SCHEMA_PROPOSAL.md`. It was applied only to a disposable PostgreSQL 19 cluster after migrations 001–003; tenant FKs, duplicate scope, expiry/revocation, replay protection, transaction rollback, and table rollback checks passed. The cluster was stopped and removed. This validates only the proposal, not email delivery or application integration.

## Current implementation and verification

The approved, schema-independent membership and role administration slice is implemented. No numbered migration, existing migration, application dependency, or configured database was modified.

### Implemented APIs

| API | Behavior |
|---|---|
| `GET /api/users` | Company-scoped membership search, status/role filtering, sorting, and pagination. `id` values are membership IDs, not global user IDs. |
| `GET /api/users/:membershipId` | Safe user profile, company membership, effective role permissions, and recent company-membership audit activity. |
| `PATCH /api/users/:membershipId/role` | Assigns an existing role from the authenticated company only, subject to the live actor-permission subset rule. |
| `PATCH /api/users/:membershipId/status` | Suspends/reactivates company membership; legacy `invited` rows cannot be activated without token redemption. |
| `DELETE /api/users/:membershipId` | Audited physical membership removal only; global user and other memberships are retained. |
| `GET /api/roles`, `GET /api/roles/:id` | Company-scoped role metadata, assignment/permission counts, and permission summary. |
| `POST /api/roles`, `PATCH /api/roles/:id`, `DELETE /api/roles/:id` | Custom role CRUD; create/edit is least-privilege and permission changes are transactional. |
| `GET /api/roles/permissions`, `GET /api/roles/:id/permissions`, `PUT /api/roles/:id/permissions` | Reads the live global catalog and role permissions; mutation validates against the catalog and actor's live effective permissions. |

All routes use authenticated company context and reject client-supplied tenant overrides. Mutations serialize on the company row, re-read actor authority inside the transaction, protect the last existing active holder of each approved admin permission, and write `activity_logs` in the same transaction. Self role change, suspension, reactivation, and removal are rejected so the current company context is not invalidated by that action. System roles are immutable; roles with memberships cannot be deleted.

### Frontend implementation

- `/users`, `/users/invite`, `/users/:id`, and `/users/:id/edit` now load company-scoped data and provide membership listing/details, role assignment, status changes, removal confirmations, effective permission display, and audit history.
- Legacy `invited` membership rows are shown separately and are not represented as delivered invitations. `/users/invite` explicitly explains why sending is disabled.
- `/roles`, `/roles/new`, `/roles/:id`, and `/roles/:id/edit` provide role list/details/CRUD and a dynamically grouped permission matrix. Permission assignment defaults to none and UI options reflect the current actor permissions.
- Role changes are protected server-side; frontend permission visibility is not an authorization boundary.

### Files changed

- Backend: route registry plus new user/role routes, controllers, validators, services, and repositories under `server/src/`.
- Backend test: `server/tests/phase12-user-management.test.js`.
- Frontend: `client/src/routes/AppRouter.jsx`, `client/src/components/layout/navigationConfig.js`, new user/role API modules and pages under `client/src/features/`.
- Documentation: this baseline and the invitation-schema proposal validation addendum.

### Verified results and remaining blockers

- Isolated PostgreSQL 19 integration run: Phase 12 tests **10 passed, 0 failed**; full existing backend suite **72 passed, 0 failed** across 10 suites. The database was `bizflow_phase12_test` on a separate temporary localhost-only cluster using unchanged migrations 001–003 and test seed data. No configured/live database was used.
- Frontend production build passed (Vite transformed 650 modules). Existing client idempotency tests: **3 passed, 0 failed**.
- Responsive styling is implemented with existing responsive layout conventions. Browser-based visual checks at 1440px, 768px, and 375px **PASSED** on 2026-12-17 for all eight User/Role routes.
- Invitation creation, delivery, resend/revocation, acceptance, and secure invite pagination remain blocked: no provider is configured, the invitation table is still a proposal, and the migration-number gate is unresolved. The UI does not claim delivery and the API does not create invitation records.
- No production tenant membership/admin coverage was queried; the invariant is verified using isolated fixtures only. The configured database/seed permission catalog drift remains unresolved (44 configured rows vs. 45 seed definitions).
- **Readiness: GO for the approved Phase 12 scope.** Invitation delivery/schema authorization remains explicitly deferred. The implemented membership and role administration slice passed isolated/full backend and browser verification. No deployment occurred.
