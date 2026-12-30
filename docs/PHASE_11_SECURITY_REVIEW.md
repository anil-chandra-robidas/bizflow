# Phase 11 Security Review

**Review scope:** Phase 11 reporting APIs, SQL repository, exports, and frontend route permissions.

## Controls verified in code and integration tests

- All report routes run authentication, active-membership checks, tenant-context enforcement, and rejection of client-supplied company overrides.
- Read endpoints require the existing `reports:read`; each export independently requires existing `reports:export`.
- SQL obtains the tenant from `req.companyId`, uses bound parameters for values, and constrains tenant-owned base records and joins. Payment/source joins explicitly match both record ID and company ID.
- Status, date, range, pagination, and enumerated movement/payment filters are validated. Custom date ranges are valid calendar dates, ordered, and capped at 730 days.
- Pagination is server-side with page size capped at 100. CSV export is capped at 5,000 rows.
- CSV values are quoted and quotes escaped. Leading whitespace followed by `=`, `+`, `-`, or `@` is neutralized to reduce spreadsheet formula injection.
- CSV columns are fixed allowlists; exports include no client-selected SQL fields.
- Report API queries are read-only; the reporting feature adds no business-data writes, schema changes, or migrations. Integration tests create and clean up fixtures only in the disposable test database.
- Redux report data is cleared on login/logout/session clearing and company selection/switch actions. Request IDs prevent older in-flight responses from overwriting newer report requests or repopulating report state after a tenant reset.
- Frontend routes are guarded by `reports:read`; export controls are hidden without `reports:export`. Backend enforcement remains authoritative.

## Verification evidence

- Isolated PostgreSQL integration tests passed for tenant-separated fixtures, rejection of a `companyId` override, report-read denial, export denial, empty datasets, all five export endpoints, and CSV formula-prefix neutralization.
- Existing seeded permissions were reused; no roles or role assignments were changed.
- Client production build and report helper tests passed.
- Docker daemon was unavailable; testing used an isolated disposable PostgreSQL 19 cluster created from the existing migrations. No live database was used.

## Residual limitations

- Backend tenant isolation was exercised in integration tests; no production catalog/data audit was run.
- Browser automation did not exercise permission-driven UI visibility or actual CSV/print interactions. UI checks are supplementary; backend permissions were tested.
- CSV formula neutralization may cause spreadsheet software to treat leading-negative numeric text as text; this is the intentional defensive behavior for leading `-`.
- Existing legacy payment foreign keys are not uniformly composite. Report joins add explicit tenant equality but do not alter or repair source schema.
- No formal threat model, external penetration test, or query-plan/load test was performed.

No exploitable issue was confirmed in the tested reporting paths. This is a bounded implementation review, not a claim of a complete external security assessment.
