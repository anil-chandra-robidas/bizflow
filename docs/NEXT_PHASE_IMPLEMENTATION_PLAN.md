# BizFlow ERP - Next Phase Implementation Plan

**Status:** Planning only
**Recommended next phase:** Phase 9 - HR & Department Management
**PRD scope:** Section J (Employee Management) and Section K (Department Management)
**Stitch references:** `j1`, `j2`, `j3`, `k1`, `k2`
**No implementation is authorized by this document.**

## 1. Recommendation

Implement **HR & Department Management** as the next phase.

This is the correct immediate next module because:

- The next Stitch-backed unimplemented route group is `/employees/*` and `/departments/*`.
- The database already contains `employees` and `departments`.
- PRD J and K define employee and department behavior.
- PAGE_MAPPING.md explicitly maps five Stitch exports to employee/department routes.
- HR is independent of finance/report implementation and can be delivered before accounting/report modules.
- Phase 5 of `IMPLEMENTATION_PLAN.md` lists HR after the dashboard and before finance/report work.

Dashboard work is already present, so the next module should not re-plan the dashboard.

## 2. Scope

### Included

- Department create, edit, list, detail, archive, and employee summary
- Employee directory with search, pagination, filtering, and status
- Employee create/edit/detail/profile
- Department assignment
- Optional link to an authenticated `users` identity
- Employee code and email uniqueness
- Manager assignment and circular department-manager integrity
- Tenant isolation and RBAC
- Activity logging for employee/department mutations
- Responsive UI matching Stitch references
- Backend integration tests

### Excluded unless separately approved

- Payroll processing
- Salary payments
- Leave and attendance
- Performance reviews
- Employee document storage
- Organization charts
- Bulk HR imports
- Schema redesign outside existing employee/department tables

## 3. Stitch and Route Mapping

| Stitch | React route | Page | Permission |
|---|---|---|---|
| `j1._bizflow_employee_directory` | `/employees` | `features/employees/pages/EmployeeDirectoryPage.jsx` | `employees:read` |
| `j2._bizflow_add_employee` | `/employees/new` | `features/employees/pages/EmployeeFormPage.jsx` | `employees:create` |
| `j2._bizflow_add_employee` | `/employees/:id/edit` | `features/employees/pages/EmployeeFormPage.jsx` | `employees:update` |
| `j3._bizflow_employee_profile` | `/employees/:id` | `features/employees/pages/EmployeeProfilePage.jsx` | `employees:read` |
| `k1._bizflow_departments` | `/departments` | `features/departments/pages/DepartmentsPage.jsx` | `departments:read` |
| `k2._bizflow_department_details` | `/departments/:id` | `features/departments/pages/DepartmentDetailsPage.jsx` | `departments:read` |

## 4. Database Review

Existing tables support the baseline:

- `departments`
- `employees`
- `company_memberships`
- `users`
- `activity_logs`

Existing constraints:

- Department and employee IDs are tenant-unique through composite identity constraints.
- Department name/code active uniqueness is database-enforced.
- Employee code/email active uniqueness is database-enforced.
- Employee department and optional user links exist.
- Only one active employee row may reference a user within a company.
- Department manager is a deferred optional FK to `employees(id)`.

No new migration is assumed. Implementation must use the existing schema unless a finding requires a separately approved migration.

### Circular-manager sequence

Department creation/update must handle `manager_employee_id` safely:

1. Create the department without a manager.
2. Create or update employees with the department.
3. Set `departments.manager_employee_id` through a tenant-checked transaction.
4. Reject a manager employee from another company.
5. Reject managers from a department when the profile relationship would be inconsistent.
6. Do not use a hard-delete for referenced departments or employees.

## 5. Backend API Plan

### Employees

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/employees` | Paginated/search/filter employee directory | `employees:read` |
| `POST` | `/api/employees` | Create employee | `employees:create` |
| `GET` | `/api/employees/:id` | Employee profile | `employees:read` |
| `PUT` | `/api/employees/:id` | Update employee | `employees:update` |
| `DELETE` | `/api/employees/:id` | Soft archive employee | `employees:delete` |

### Departments

| Method | Endpoint | Purpose | Permission |
|---|---|---|---|
| `GET` | `/api/departments` | Department list/search | `departments:read` |
| `POST` | `/api/departments` | Create department | `departments:create` |
| `GET` | `/api/departments/:id` | Department detail and employees | `departments:read` |
| `PUT` | `/api/departments/:id` | Update department and manager | `departments:update` |
| `DELETE` | `/api/departments/:id` | Soft archive department | `departments:delete` |

## 6. Validation and Server Authority

All financial/salary data must remain server-validated. Baseline API fields:

### Employee

- `departmentId`
- `userId`
- `employeeCode`
- `fullName`
- `email`
- `phone`
- `designation`
- `employmentType`
- `salary`
- `hireDate`
- `location`
- `status`

The server must:

- Derive tenant company exclusively from authenticated context.
- Reject cross-company departments and users.
- Normalize and validate active employee code/email uniqueness.
- Reject invalid employment/status enums.
- Reject negative or invalid salary values.
- Validate hire date as a real ISO date.
- Prevent a second active employee from linking to the same user in the company.
- Use soft deletion and preserve historical employee records.

### Department

- `name`
- `code`
- `description`
- `location`
- `managerEmployeeId`
- `status`

The server must:

- Validate active name and code uniqueness.
- Verify manager belongs to the same company.
- Prevent circular/inconsistent manager relationships.
- Reject archive if active employees remain unless an approved reassignment policy is implemented.

## 7. Transaction Strategy

Use `withTransaction` and native parameterized SQL.

Department mutations:

1. Lock the company or tenant context.
2. Lock the department when updating.
3. Validate tenant-owned manager and employees.
4. Update department fields.
5. Write activity/audit records.
6. Commit or roll back atomically.

Employee mutations:

1. Lock tenant/department records when assigning.
2. Validate department and optional user membership.
3. Insert/update employee snapshots.
4. Maintain optional user identity relationship.
5. Write activity/audit records.
6. Commit or roll back atomically.

## 8. Tenant Isolation and RBAC

Every route must use:

- Authentication
- Active membership
- Company context
- Company override rejection
- Route permission checks
- Composite tenant joins for department, employee, and user records

No HR or department endpoint may accept a client company ID.

Expected status behavior:

- `400`: malformed or invalid enum/date/value
- `403`: permission denial
- `404`: missing tenant-owned resource
- `409`: duplicate active code/email/name, invalid manager, or archive dependency conflict

## 9. Frontend Plan

Create:

- `features/employees/store/employeesSlice.js`
- `features/employees/services/employeesApi.js`
- `features/employees/pages/EmployeeDirectoryPage.jsx`
- `features/employees/pages/EmployeeFormPage.jsx`
- `features/employees/pages/EmployeeProfilePage.jsx`
- `features/departments/store/departmentsSlice.js`
- `features/departments/services/departmentsApi.js`
- `features/departments/pages/DepartmentsPage.jsx`
- `features/departments/pages/DepartmentDetailsPage.jsx`

Replace employee and department placeholder routes.

The UI must include:

- Loading skeleton/spinner
- Empty state
- Inline validation
- Permission-denied behavior
- Company-switch/reset behavior
- Archive confirmation
- Mobile card adaptation rather than clipped tables
- 1440px, 768px, and 375px verification

## 10. Test Plan

Backend integration tests must cover:

- Employee and department CRUD
- Cross-company department/user/employee rejection
- Duplicate active employee code/email
- Duplicate active department name/code
- Department manager tenant isolation
- Circular/self-inconsistent manager assignment
- Optional user-link uniqueness
- Archive dependencies
- RBAC for every route
- Transaction rollback
- Company switch isolation
- Activity-log creation

Frontend/build acceptance:

- Route and permission guards
- Employee directory/filter/pagination
- Employee form/create/edit/profile
- Department list/detail/create/edit/archive
- Loading, empty, validation, and error states
- Responsive 1440px, 768px, and 375px layouts
- Production build

## 11. Remaining Global Risks

| Risk | Planning decision |
|---|---|
| User account-to-employee assignment rules | Verify against auth/RBAC design before implementation |
| Manager can belong to another department | Verify this is permitted or add tenant-approved policy |
| Employee salary is stored | Salary visibility requires explicit RBAC before routes/UI expose it |
| Department archive with active employees | Baseline rejects archive until reassignment |
| HR access and finance access permissions | Keep separate permission boundaries |
| Circular department manager FK | Create first, then set manager inside transactions |
| Mobile HR tables | Use responsive cards rather than introducing wide clipped layouts |

## 12. Readiness

**Readiness:** Phase 9 HR & Departments is the recommended next implementation phase.

It should begin only after explicit implementation approval. No migration, code, data, or deployment change is authorized by this plan.
