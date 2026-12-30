# BizFlow ERP - Phase 12 Completion Register

**Audit date:** 2026-12-16
**Final status:** IMPLEMENTED AND RELEASE-READY for the approved Phase 12 scope

## User management placeholder routes

- **Verified status:** Implemented; no approved Phase 12 user-management placeholder routes remain.
- `/users`, `/users/invite`, `/users/:id`, `/users/:id/edit` now load real pages.
- `/users/invite` is a deferral notice and does not create or deliver invitations.

## User, role, and permission API implementation

- **Verified status:** Implemented and isolated/backend tested.
- User membership APIs cover list, detail, role assignment, status, and removal.
- Role APIs cover company-scoped CRUD, permissions, and permission assignment.
- API IDs identify company memberships or company roles as appropriate.

## Reconciled 45-permission catalog

- **Verified status:** The live configured database catalog now contains 45 permissions.
- `employees:salary:read` was added with the exact seed metadata and assigned to every live system Super Admin and Admin role.
- Manager, Staff, and custom role assignments were unchanged.
- Runtime uses the reconciled live catalog.

## Company-scoped membership and role model

- **Verified status:** Implemented.
- Membership and role data are tenant-scoped.
- Mutations reject client tenant overrides, serialize on the company transaction lock, revalidate actor authority, and log in the same transaction.
- System roles and roles with memberships remain protected.

## Deferred invitation implementation

- **Verified status:** Explicitly deferred.
- No invitation API, creation, resend, revoke, acceptance, or email delivery implementation was authorized or added.
- `/users/invite` remains a blocked-status page.
- The owner decision to defer delivery remains current; no newer owner decision is documented.

## Hashed invitation token and expiry requirements

- **Verified status:** Proposal and isolated schema evidence exist; application implementation is blocked.
- Proposed raw token: cryptographically random 32-byte value delivered only through approved email delivery.
- Persisted value: 64-character SHA-256 hex hash; never the raw token.
- Proposed expiry: 72 hours, subject to owner migration-policy approval.
- One-time redemption and replay protection require implementation and migration authorization.

## Email delivery integration

- **Verified status:** NOT IMPLEMENTED / BLOCKED.
- No mail transport/provider or mail dependency was verified in `server/src` or `server/package.json`.
- No fake delivery success is implemented.

## Last-admin protection decision

- **Verified status:** Implemented transactionally for the existing active holders of `users:manage` and `roles:manage` in the implemented tests.
- Exact owner policy for a separate company owner designation remains unresolved.
- The protection is fixture-validated only; production tenant coverage was not queried.

## Membership removal semantics

- **Verified status:** Implemented.
- Removal deletes only the company membership, never the global user.
- A global user may retain memberships in other companies.
- Actor self-role change, suspension, reactivation, and removal are rejected.

## Role-assignment authority

- **Verified status:** Implemented.
- Assignment requires `users:manage`.
- Assigned role permissions must fit the actor's live effective permission set.
- Role/permission mutations require `roles:manage` and are transactionally revalidated.

## Responsive browser checks

- **Verified status:** PASS. Authenticated headless Chrome checks passed at 1440px, 768px, and 375px.
- Exact pages:
  - `/users`
  - `/users/invite`
  - `/users/:id`
  - `/users/:id/edit`
  - `/roles`
  - `/roles/new`
  - `/roles/:id`
  - `/roles/:id/edit`
- Exact viewport sizes: 1440px, 768px, 375px.
- Record desktop, tablet, and mobile visual/layout/console checks for list, detail, edit/create, permission matrix, loading, empty, error, and deferred-invite states. Do not mark passed until executed and recorded.
