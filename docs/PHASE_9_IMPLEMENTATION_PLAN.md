# BizFlow ERP - Phase 9 Implementation Plan

**Status:** Planning only
**Selected module:** HR & Department Management
**Scope:** Company-scoped departments and employees
**Stitch references:** `j1`, `j2`, `j3`, `k1`, `k2`
**PRD confirmation:** PRD Section J (Employee Management), Section K (Department Management), and `PAGE_MAPPING.md` pages 28-32
**No implementation or migration is authorized by this document.**

## 1. Objective

Phase 9 will replace the existing employee and department placeholders with operational, tenant-isolated HR screens backed by the existing `departments` and `employees` PostgreSQL tables.

The baseline implementation will include:

- Department list, create, edit, detail, and archive behavior
- Employee directory, create, edit, detail/profile, and archive behavior
- Company-scoped department and employee assignment
- Server-generated employee codes
- Employee lifecycle statuses
- Department head/manager assignment using existing schema fields
- RBAC and audit logging
- Responsive pages consistent with Stitch references
- Native parameterized `pg` SQL and PostgreSQL transactions

The baseline will not implement payroll processing, PTO balances, headcount requisitions, department budgets, fulfillment SLA, or reports-to as separate persisted entities.

## 2. Existing Architecture Findings

### Existing HR tables

`departments`:

- `company_id`
- `name`
- `code`
- `description`
- `location`
- `manager_employee_id`
- `status`
- `deleted_at`
- Active unique `(company_id, LOWER(name))`
- Active unique `(company_id, UPPER(code))`
- Composite tenant identity `(id, company_id)`

`employees`:

- `company_id`
- `department_id`
- `user_id`
- `employee_code`
- `full_name`
- `email`
- `phone`
- `designation`
- `employment_type`
- `salary`
- `hire_date`
- `location`
- `status`
- `deleted_at`
- Active unique `(company_id, UPPER(employee_code))`
- Active unique `(company_id, LOWER(email))`
- Active unique `(company_id, user_id)` where user_id is non-null
- Composite tenant identity `(id, company_id)`

The schema already includes:

- Department-manager circular FK support: `departments.manager_employee_id -> employees.id`
- Employee department FK
- Employee user FK
- Tenant and soft-delete conventions
- Status CHECK constraints
- Employee/department indexes

### Tenant-guard gaps

The baseline schema does not hard-enforce tenant consistency for every optional link:

- `employees.department_id` references `departments(id)` without `(department_id, company_id)`.
- `employees.user_id` references `users(id)` without a user-to-membership/company composite guard.
- `departments.manager_employee_id` references `employees(id)` without `(manager_employee_id, company_id)`.

Phase 9 must therefore verify all related IDs through tenant-scoped, company-joined queries and locks. An optional follow-up migration may add composite tenant FKs, but this baseline migration is not required to implement the module.

## 3. Migration Decision

**Baseline migration requirement:** No migration is required for core Phase 9 implementation.

Existing `departments` and `employees` columns, constraints, and indexes support the baseline CRUD module.

No migration should be created or applied as part of implementation planning until implementation approval.

### Optional hardening migration

A later migration may be considered to add:

- `(department_id, company_id) -> departments(id, company_id)`
- `(manager_employee_id, company_id) -> employees(id, company_id)`
- `(user_id, company_id) -> company_memberships(user_id, company_id)`
- Composite uniqueness or identity guards for membership IDs

This migration is not required for baseline functionality and must be separately scoped and tested because:

- Existing FK definitions must be dropped and replaced.
- Existing cross-company-orphan rows may need an explicit repair.
- The department/employee circular dependency must remain valid.
- The migration may affect seeded data and existing user links.

Until such a migration is approved, tenant safety must be enforced at every repository/service boundary.

**Resolved migration decision:** no composite-FK tenant-hardening migration is necessary for Phase 9 baseline implementation. The existing schema can be used safely when every employee, department, manager, and login-user reference is verified inside a tenant-scoped transaction. Database-backed composite constraints remain a possible future hardening improvement, but they are not an implementation dependency.

## 4. Stitch-to-Route Mapping

| Stitch reference | React route | Frontend page | Backend API | Permission |
|---|---|---|---|---|
| `j1._bizflow_employee_directory` | `/employees` | `features/employees/pages/EmployeeDirectoryPage.jsx` | `GET /api/employees`, `GET /api/departments` | `employees:read` |
| `j2._bizflow_add_employee` | `/employees/new` | `features/employees/pages/EmployeeFormPage.jsx` | `GET /api/departments`, `POST /api/employees` | `employees:create` |
| `j2._bizflow_add_employee` | `/employees/:id/edit` | `features/employees/pages/EmployeeFormPage.jsx` | `GET /api/employees/:id`, `GET /api/departments`, `PUT /api/employees/:id` | `employees:update` |
| `j3._bizflow_employee_profile` | `/employees/:id` | `features/employees/pages/EmployeeProfilePage.jsx` | `GET /api/employees/:id` | `employees:read` |
| `k1._bizflow_departments` | `/departments` | `features/departments/pages/DepartmentsPage.jsx` | `GET/POST/PUT/DELETE /api/departments` | `departments:*` |
| `k1._bizflow_departments` | `/departments/:id/edit` | `features/departments/components/DepartmentFormModal.jsx` or dedicated form route | `GET/PUT /api/departments/:id` | `departments:update` |
| `k2._bizflow_department_details` | `/departments/:id` | `features/departments/pages/DepartmentDetailsPage.jsx` | `GET /api/departments/:id`, `GET /api/employees?departmentId=:id` | `departments:read` |

The department page does not include a dedicated Stitch Add/Edit Department export. Reuse a modal/page pattern consistent with existing customer and supplier forms. Department UI should remain inside the existing Stitch visual language.

## 5. Stitch Field Baseline

### Persisted baseline fields

Employee directory/profile:

- Employee code
- Full name
- Department
- Email
- Phone
- Designation
- Employment type
- Salary
- Hire date
- Location
- Status
- Optional linked login user

Department directory/detail:

- Name
- Code
- Description
- Location
- Manager employee
- Status
- Derived active headcount
- Derived employee roster

### Fields that must not be fabricated

The Stitch exports display values that have no existing database source:

- PTO balance and PTO used
- Monthly department operating budget
- Open requisitions
- Fulfillment SLA
- Reports-to field with designation/manager name

Baseline behavior:

- Do not invent or seed these values.
- Do not add unrelated columns.
- Omit these cards/labels or label them unavailable.
- Salary may remain persisted but UI exposure requires a permission decision.

If PTO, budgets, reports-to, requisitions, or SLA are required in a later phase, each should be defined in an approved migration and API contract rather than inferred from the Stitch mock.

## 6. Backend API Plan

Use the existing `express -> controller -> service -> repository -> native pg` pattern. All routes derive tenant company context from JWT/session middleware.

### Departments

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/departments` | Paginated/search/filter department list with active headcount and optional manager | `departments:read` |
| `POST` | `/api/departments` | Create department | `departments:create` |
| `GET` | `/api/departments/:id` | Department detail and roster summary | `departments:read` |
| `PUT` | `/api/departments/:id` | Update department fields/manager/status | `departments:update` |
| `DELETE` | `/api/departments/:id` | Soft archive department | `departments:delete` |

Department list query contract:

- `search`
- `status=all|active|inactive`
- `sortBy=name|code|status|createdAt|headcount`
- `sortOrder=asc|desc`
- `page`
- `limit`

Department detail should include:

- Department row
- Manager employee summary
- Active headcount
- Roster query or top roster list

### Employees

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/employees` | Paginated/search/filter employee directory | `employees:read` |
| `POST` | `/api/employees` | Create employee | `employees:create` |
| `GET` | `/api/employees/:id` | Employee profile | `employees:read` |
| `PUT` | `/api/employees/:id` | Update employee | `employees:update` |
| `PATCH` | `/api/employees/:id/status` | Controlled status transition | `employees:update` |
| `POST` | `/api/employees/:id/restore` | Restore an explicitly terminal employee | `employees:update` |
| `DELETE` | `/api/employees/:id` | Archive employee | `employees:delete` |

Employee list query contract:

- `search` for name, code, email, phone, or designation
- `departmentId`
- `status=all|active|on_leave|inactive|terminated`
- `employmentType=all|full_time|part_time|contract|intern`
- `sortBy=employeeCode|fullName|department|designation|hireDate|status|createdAt`
- `sortOrder`
- `page`
- `limit`

Employee create body:

- `departmentId`
- `userId` optional
- `fullName`
- `email`
- `phone`
- `designation`
- `employmentType`
- `salary`
- `hireDate`
- `location`
- `status`

Do not accept `employeeCode` or `companyId` from the client. Generate employee code server-side.

Employee update body should use `PUT` for full replacement semantics. It may include all editable fields except `employeeCode` and `companyId`.

`PATCH /api/employees/:id/status` body:

- `status=active|on_leave|inactive|terminated`
- No `employeeCode`, `departmentId`, or `userId` changes in status payload
- Rejected transitions out of `terminated` are returned as `409`

`POST /api/employees/:id/restore` body:

- Optional `status=active|on_leave|inactive`
- Default to `active`
- Restore only a non-deleted row currently marked `terminated`

## 7. Data Mapping

Department fields:

| API/UI field | Existing column | Validation |
|---|---|---|
| `name` | `departments.name` | 1-120 chars |
| `code` | `departments.code` | Optional 1-50 chars, normalized uppercase |
| `description` | `departments.description` | Optional text |
| `location` | `departments.location` | Optional 1-150 chars |
| `managerEmployeeId` | `departments.manager_employee_id` | Optional positive tenant-owned employee ID |
| `status` | `departments.status` | `active` or `inactive` |

Employee fields:

| API/UI field | Existing column | Validation |
|---|---|---|
| `employeeCode` | `employees.employee_code` | Server-generated; unique active per company |
| `fullName` | `employees.full_name` | 1-150 chars |
| `email` | `employees.email` | Required valid email, normalized, max 255 |
| `phone` | `employees.phone` | Optional max 50 |
| `departmentId` | `employees.department_id` | Required positive tenant-owned active department ID for baseline create/update |
| `userId` | `employees.user_id` | Optional tenant-owned active membership |
| `designation` | `employees.designation` | 1-120 chars |
| `employmentType` | `employees.employment_type` | Four existing enum values |
| `salary` | `employees.salary` | Numeric, non-negative, two-decimal precision; mutation requires `employees:update`; read requires `employees:salary:read` |
| `hireDate` | `employees.hire_date` | Valid ISO date |
| `location` | `employees.location` | Optional 150 chars |
| `status` | `employees.status` | Four existing enum values |

## 8. Employee Code Generation

The baseline should use a server-generated, company-scoped employee code.

Recommended format:

- `EMP-####`
- Existing seed and Stitch examples use 4-digit codes such as `EMP-0101`.
- Generate under a company-row lock inside `withTransaction`.
- Query the maximum existing active numeric suffix for the company.
- Increment and pad to four digits.
- Preserve the existing partial unique index as the final guard.
- A terminated employee keeps the original code; it is never changed or suffixed.
- A soft-deleted employee row remains historical and its code is released by `deleted_at IS NULL` uniqueness semantics.
- Reusing a released code for a new employee is permitted only after soft delete and company locking.
- No archive-restore endpoint will reuse or alter an employee code in baseline.

If an employee code reaches 9999, reject with a clear conflict or introduce a separately approved format before implementation. Do not accept client employee-code input.

## 9. Lifecycle and Transition Rules

Department:

- `active -> active` normal update
- `active -> inactive` permitted
- `inactive -> active` permitted
- Archive: set `deleted_at = NOW()` and retain or set status `inactive`
- Reject archive if any non-deleted employee remains assigned
- Reject assignment of a deleted/inactive department unless explicitly reactivated

Employee:

- `active -> on_leave -> active`
- `active -> inactive`
- `active -> terminated`
- `on_leave -> active`
- `on_leave -> inactive`
- `on_leave -> terminated`
- `inactive -> active`
- `inactive -> on_leave`
- `inactive -> terminated`
- `terminated` is terminal for normal lifecycle updates
- Normal `PUT` and `PATCH /status` calls reject all transitions out of `terminated`
- `POST /api/employees/:id/restore` is the only explicit terminal restoration path
- Restoration is permitted only for a non-deleted employee whose current status is `terminated`
- Restoration target must be exactly `active`, `on_leave`, or `inactive`
- Default restore target is `active` if the body is omitted
- Restored employees keep their existing employee code and department
- Restored employees keep existing login-link semantics; restoration does not alter authentication or role permissions

Do not allow an arbitrary status rewind from `terminated`. Archive:

- Set `deleted_at = NOW()`
- Set status `inactive` or preserve `terminated` if already terminal
- Do not automatically deactivate or suspend linked login membership
- Do not delete the linked `users` row

Any automatic login revocation or account deactivation must be separately approved.

## 10. Department-Manager and Circular-FK Strategy

Department creation:

1. Lock tenant company row if issuing department code/sequence.
2. Insert department with `manager_employee_id = NULL`.
3. Optionally set manager afterward when the employee exists.
4. Validate manager employee by `(employee_id, company_id)` and status.
5. Insert/update audit log.
6. Commit transactionally.

Department update:

1. Lock department row with `FOR UPDATE`.
2. Validate optional manager employee by same company.
3. Validate manager is an existing, non-deleted employee.
4. Require manager status `active` and same-department membership.
5. Update department and manager atomically.
6. Write old/new audit values.
7. Commit.

Manager reassignment:

- Manager must be an active, non-deleted employee in the same department.
- Manager reassignment is prohibited across departments.
- Reject cross-company employee IDs with `404`.
- Reject deleted, inactive, or terminated managers in baseline.
- Do not infer a separate reports-to hierarchy beyond `departments.manager_employee_id`.
- Moving or terminating a current manager must first require an explicit department manager reassignment or clear `manager_employee_id = NULL`.

The circular FK does not require a migration for baseline. Keep the existing create-then-link sequence.

## 11. Employee-Department and User-Link Strategy

Department assignment:

- Lock tenant department row.
- `departmentId` is required for employee create and employee full-update payloads.
- Verify department exists, is active, and belongs to company.
- Existing employee rows with null department IDs may remain legacy-readable, but a PUT update must assign a department.
- Reject cross-company department IDs with `404`.
- Reject assignment to deleted departments.

Optional user link:

- If `userId` is null, create an employee profile without login access.
- If `userId` is supplied, verify:
  - the global user exists and is not deleted
  - the user status is `active`
  - the user has an active membership in the company
  - the target company is active and not deleted
  - no other active, non-deleted employee in the company links the same user
- Cross-company users/memberships return `404` or `409` according to the resource policy.
- Do not create or invite a user account as part of employee CRUD in baseline.
- Linking an employee must not grant permissions or change role assignment.
- Unlinking must not deactivate the auth account.
- Linking/unlinking must not increment `users.token_version`.
- Employee status, termination, archive, or restoration must not automatically suspend or revoke login membership.

## 12. Security and Tenant Isolation

Every employee/department route must use:

- `authenticate`
- `requireActiveMembership`
- `requireCompanyContext`
- `rejectClientCompanyOverride`
- `requirePermission(...)`
- `validateRequest`

No request body, query parameter, or header may set `companyId`, `company_id`, or `x-company-id`.

Repository rules:

- Every employee query includes `company_id`.
- Every department query includes `company_id`.
- Every department roster uses `e.company_id = d.company_id`.
- Every employee department lookup joins or validates `(department_id, company_id)`.
- Every optional user lookup joins `company_memberships(user_id, company_id)`.
- Every manager lookup validates `(employee_id, company_id)`.
- Cross-company resource IDs return `404`, while permission failures return `403`.

Sensitive fields:

- Baseline `salary` is high-risk compensation data.
- Add `employees:salary:read` to the seeded permission catalog.
- Super Admin and Admin roles receive `employees:salary:read`.
- Manager and Staff roles do not receive `employees:salary:read` in baseline.
- `employees:read` never returns salary in list or profile responses.
- `employees:salary:read` is required for salary in employee profile/detail responses.
- `employees:update` remains required to change salary.
- `POST /api/employees` and `PUT /api/employees/:id` accept `salary` only from callers with `employees:update`; the UI hides or disables salary controls otherwise.

## 13. Audit Logging

Use `insertActivityLog` inside the same transaction as employee/department writes.

Actions:

- `department.created`
- `department.updated`
- `department.archived`
- `department.manager_changed`
- `employee.created`
- `employee.updated`
- `employee.status_changed`
- `employee.department_changed`
- `employee.user_linked`
- `employee.user_unlinked`
- `employee.archived`
- `employee.restored`
- `employee.compensation_updated`

Audit old/new values should include:

- Department name/code/status/location/manager
- Employee code/name/status/department/designation/location/hire date
- Never place raw password or auth secret values in audit logs
- Salary values must be excluded or redacted in audit JSON
- Compensation audit may include `salaryChanged: true` and currency from the company, but not old or new salary amounts
- Include IP address and user-agent through existing audit helper metadata

Every mutation should fail and roll back if audit insertion fails.

## 14. Backend File Plan

Expected additions:

```text
server/src/routes/department.routes.js
server/src/routes/employee.routes.js
server/src/controllers/department.controller.js
server/src/controllers/employee.controller.js
server/src/services/department.service.js
server/src/services/employee.service.js
server/src/repositories/department.repository.js
server/src/repositories/employee.repository.js
server/src/validators/department.validator.js
server/src/validators/employee.validator.js
server/tests/employees.test.js
```

`server/src/routes/index.js` should register:

- `/departments`
- `/employees`

Repositories should expose only tenant-scoped parameterized queries and optional `FOR UPDATE` variants.

Services should:

- Normalize values
- Validate lifecycle/status transitions
- Generate employee codes
- Verify department/user/manager tenant ownership
- Apply transactions
- Insert activity logs
- Map database rows to API DTOs

## 15. Frontend Component Plan

Expected additions:

```text
client/src/features/departments/services/departmentsApi.js
client/src/features/departments/store/departmentsSlice.js
client/src/features/departments/pages/DepartmentsPage.jsx
client/src/features/departments/pages/DepartmentDetailsPage.jsx
client/src/features/departments/components/DepartmentFormModal.jsx
client/src/features/employees/services/employeesApi.js
client/src/features/employees/store/employeesSlice.js
client/src/features/employees/pages/EmployeeDirectoryPage.jsx
client/src/features/employees/pages/EmployeeFormPage.jsx
client/src/features/employees/pages/EmployeeProfilePage.jsx
```

Reuse existing:

- `AppShell`
- `PageHeader`
- `DataTable`
- `FilterBar`
- `Pagination`
- `StatusBadge`
- `Modal`
- `ConfirmDialog`
- `FormField`
- `LoadingSpinner`
- `AlertBanner`
- `EmptyState`
- `Button`

Redux should:

- Reset employee/department state on company switch
- Reset state on logout/session clear
- Maintain list filters/pagination
- Maintain selected entity and derived roster
- Maintain save/delete/loading/error states

## 16. Frontend Route Plan

Replace placeholders in `client/src/routes/AppRouter.jsx`:

- `/employees`
- `/employees/new`
- `/employees/:id/edit`
- `/employees/:id`
- `/departments`
- `/departments/:id`

Optional:

- `/departments/:id/edit` should use the same department form/modal pattern only if a dedicated route is chosen.

Frontend route guards should match backend permissions:

- `employees:read/create/update/delete`
- `departments:read/create/update/delete`

No route should be considered protected by frontend checks alone.

## 17. Responsive UI Requirements

Use existing design tokens and component patterns:

- Desktop: 1440px dense employee table and department card grid
- Tablet: 768px two-column or stacked filters and cards
- Mobile: 375px card/list behavior, no clipped employee codes or statuses

Employee directory:

- Search and department/status filters remain usable
- Mobile cards show employee code, name, designation, department, and status

Employee form/profile:

- Two-column desktop form becomes one-column mobile
- Salary is omitted or redacted under permission policy

Department page:

- 2-column cards desktop/tablet; 1-column mobile
- Derived headcount replaces unavailable monthly budget
- Department details show lead and active roster

Loading, empty, permission denied, stale-company, validation, archive confirmation, and API error states are required.

## 18. Test Plan

Run all tests only against `bizflow_erp_test` using the existing test database guard.

### Backend integration tests

Department:

- Create valid department
- Duplicate active name returns `409`
- Duplicate active code returns `409`
- Update department
- Archive department
- Reject archive with assigned employees
- Reactivate inactive department
- Manager cross-company employee rejection
- Deleted/inactive/terminated manager rejection
- Department status validation
- Tenant list/detail isolation
- Client company override rejection
- RBAC for read/create/update/delete
- Transaction rollback on audit failure
- Circular manager link integrity

Employee:

- Create valid employee
- Server employee-code generation
- EMP-9999 exhaustion returns `409` without suffix fallback
- Archived-code reuse is permitted under company locking
- Terminal employee restore retains the original code
- Duplicate active code/email conflict
- Duplicate active user link conflict
- Cross-company department rejection
- Cross-company user/membership rejection
- Active department requirement on create and full update
- Archived/inactive department assignment rejection
- Active headcount excludes on_leave/inactive/terminated
- Department assignment update
- Manager employee must belong to the same department
- Moving/terminating a department manager requires reassignment or null manager
- Employee status transition rules
- Rejected status rewind from terminated
- Explicit restore from terminated to active/on_leave/inactive
- Restore is rejected for deleted, active, on_leave, or inactive employees
- Salary mutation requires `employees:update`
- Salary read requires `employees:salary:read`
- Salary is absent from list and unauthorized profile responses
- Compensation audit never includes old/new salary values
- Login linking requires active user, active company membership, and active company
- Linking/unlinking never changes role or token version
- Terminate/archive/restore never automatically changes login status
- Archive behavior
- Tenant list/detail isolation
- RBAC for all routes
- Company switch/logout isolation
- Audit log creation and rollback
- Salary read and mutation permission behavior

### Concurrent tests

- Two departments in one company create different server codes or unique states
- Two employees in one company use unique employee codes
- Two concurrent employee creates with same email/code return one success and one conflict
- Concurrent department manager reassignment remains tenant consistent

### Frontend tests/build

- Route guards for each permission
- Store resets on company switch/logout
- Employee directory filters/pagination
- Employee form create/edit
- Department list/modal/detail
- Loading and error states
- Mobile 375px cards
- Tablet 768px layout
- Desktop 1440px layout
- Production build

## 19. Implementation Phases

### Phase 9A - Department foundation

1. Confirm seed/RBAC permission catalog for department actions.
2. Add department repository.
3. Add department service/validators/controllers/routes.
4. Add department list/detail/create/edit/archive.
5. Add department audit logs.
6. Add department integration tests.

### Phase 9B - Employee foundation

1. Add `employees:salary:read` permission to the seed catalog and role assignments.
2. Add employee repository.
3. Add employee code generation under company lock.
4. Add employee service/validators/controllers/routes.
5. Add employee tenant/user/department checks.
6. Add employee lifecycle, restore, salary, and audit behavior.
7. Add employee integration tests.

### Phase 9C - Frontend

1. Add Redux slices and API services.
2. Replace employee placeholder routes.
3. Replace department placeholder routes.
4. Build directory, form/profile, department list/detail.
5. Add loading/error/empty/mobile states.

### Phase 9D - Final verification

1. Run migration validation/status.
2. Run complete backend suite against `bizflow_erp_test`.
3. Run frontend idempotency and Phase 9 tests if applicable.
4. Run frontend production build.
5. Verify 1440px, 768px, and 375px layouts.
6. Stop and produce Phase 9 QA/readiness report.

No migration execution is part of implementation planning.

## 20. Acceptance Criteria

Phase 9 is complete only when:

- Every employee and department read/mutation is tenant-scoped.
- Cross-company department/user/manager IDs return `404`.
- RBAC denies unauthorized actions with `403`.
- Employee code and active email uniqueness are enforced.
- Department active name/code uniqueness is enforced.
- Department and employee writes commit with audit logs atomically.
- Employee lifecycle transitions are validated.
- A terminated employee can be restored only through the dedicated restore endpoint.
- Salary is hidden without `employees:salary:read` and mutation is blocked without `employees:update`.
- Manager assignments use active same-department employees.
- Employee codes follow `EMP-NNNN` and exceed-suffix behavior is enforced.
- Optional login links do not change auth role or token state.
- Soft-delete/archive behavior is consistent and does not remove historical rows.
- Department roster and headcount derive from current tenant data.
- Stitch routes replace placeholders.
- Employee profile and department details load real database values.
- No fabricated PTO/budget/reports-to/SLA data is shown as database-backed.
- Responsive 1440px, 768px, and 375px checks pass.
- Complete backend suite passes in `bizflow_erp_test`.
- Frontend production build passes.
- No unrelated module changes, migrations, deployments, or data mutations remain.

## 21. Risks and Dependencies

| Risk/dependency | Mitigation |
|---|---|
| Existing department/user/manager foreign keys are not fully composite | Add app-level tenant joins/locks in baseline; optionally migrate to composite FKs later |
| Stitch has data not present in schema | Omit or label unavailable; require separate approved migration for budgets/PTO/reports-to/SLA |
| Employee salary is sensitive | Add salary-specific permission or restrict compensation visibility |
| Reports-to is undefined | Do not infer it from department lead; decide whether to add a dedicated field |
| Department lead policy | Resolved: manager must be active, non-deleted, and belong to the same department |
| Employee code format | Resolved: baseline uses `EMP-NNNN` with company lock and no suffix fallback |
| Status transitions | Resolved: terminated is terminal except for explicit restore endpoint |
| Linking employee to login user may imply account access | Linking does not grant role or membership changes |
| Soft archive and status lifecycle can diverge | Set/retain status explicitly and audit both fields atomically |
| Duplicate email/code conflicts race | Rely on partial unique indexes plus transaction checks |
| Department roster headcount includes on_leave/inactive | Baseline should define active headcount as non-deleted status=`active` |
| Circular department-manager FK | Create department first and set manager only after employee validation |

## 22. Resolved Architecture Decisions

1. **Department assignment:** `departmentId` is required for every employee create and full-update payload. Existing legacy employees with null department IDs remain readable but cannot be PUT-updated until assigned. Department assignment is tenant and status validated.
2. **Manager and reporting rule:** `departments.manager_employee_id` is the only baseline reporting/lead relationship. The manager must be active, non-deleted, and belong to the same department. Cross-department managers are rejected. Moving or terminating a manager requires reassignment or clearing the department manager first.
3. **Terminal status restoration:** `terminated` is terminal for normal status updates. Only `POST /api/employees/:id/restore` may restore a non-deleted terminated employee to `active`, `on_leave`, or `inactive`. The default restore target is `active`. The employee code and department remain unchanged. Archive restore is not introduced.
4. **Salary visibility and audit:** The seed catalog adds `employees:salary:read`. Super Admin and Admin receive it; Manager and Staff do not. `employees:read` never exposes salary. Salary mutation requires `employees:update`. Audit records `salaryChanged: true` and currency but never old/new salary amounts.
5. **Employee code format:** Server-generated `EMP-NNNN`, without year and without suffix fallback. `EMP-9999` is terminal; creation returns `409` until an approved format change. Employee codes are never changed on status restore. Soft delete releases a code for reuse only under company locking.
6. **Login-user relationship:** `userId` is optional and purely a profile/account association. Linking requires active user, active company membership, active company, and no duplicate active employee link. Linking/unlinking never grants role permissions or changes `token_version`; status/archive/terminal changes never deactivate login access.
7. **Composite-FK migration:** No baseline migration is necessary. The existing schema is safe when tenant joins and locks verify department, manager, and login membership. Composite-FK hardening is deferred; no schema repair/backfill is assumed.

Additional resolved baseline choices:

- Department archive is rejected when any non-deleted employee remains assigned.
- Inactive, on-leave, terminated, and active employees count differently in derived UI: active headcount counts only `status = 'active'`.
- Soft archive sets `deleted_at = NOW()` and baseline status `inactive`, except a terminal employee may preserve `terminated` status while archived.
- `inactive` and soft archive are distinct states: inactive is a lifecycle status; archive is a separate deleted-at record state.

## 23. Recommended Implementation Order

1. Implement department CRUD and list/detail.
2. Implement manager validation and department roster/headcount.
3. Implement employee code generation, employee CRUD, and required department assignment.
4. Implement lifecycle/status/terminal restore behavior.
5. Implement login-user linkage and salary permission behavior.
6. Implement Redux, routes, and Stitch pages.
7. Add integration and responsive tests.
8. Run complete backend suite only in `bizflow_erp_test`.
9. Stop for Phase 9 QA and implementation approval.

## 24. Database Migration and Implementation Readiness

**Database migration requirements:** none for core Phase 9 baseline implementation.

Implementation may require an idempotent seed/catalog update to add `employees:salary:read` and role assignments. It must not use a DDL migration unless a later decision adds composite tenant foreign keys.

**Remaining blockers:** none for baseline planning. Implementation should stop until explicit implementation approval.

**Implementation readiness:** ready for approval, with no unresolved architecture decisions in the seven scoped items.
