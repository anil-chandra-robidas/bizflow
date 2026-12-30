# BizFlow ERP - Final Known Issues

**Audit date:** 2026-12-18

## Release-Blocking Issue

### Sales compatibility cutoff

- **Status:** RESOLVED
- Coordinated release date: **2026-12-31**
- Compatibility duration: **30 calendar days**
- Approved UTC cutoff: **2027-01-30T00:00:00Z**
- Server configuration: `SALE_KEY_COMPATIBILITY_CUTOFF_UTC=2027-01-30T00:00:00Z`
- Missing-key behavior after cutoff: **HTTP 400**

## Tooling Limitation

### Frontend lint

- **Status:** NOT AVAILABLE
- **Cause:** Neither manifest declares a lint script or lint dependency.
- **Impact:** The lint gate could not execute.
- **Required action:** Owner may accept lint as unavailable or separately approve adding and running a lint tool.

## Resolved Test Contamination

- **Status:** RESOLVED
- The latest 79/82 rerun was caused by external Sales probe records in `bizflow_erp_test`.
- Three Dashboard assertions observed revenue 3738 instead of seeded 3736.
- The test database was recreated, migrated 001-004, and seeded only in the isolated test environment.
- Clean rerun 1: 82/82.
- Consecutive repeatability rerun 2: 82/82 with no migration, seed, or recreation between runs.

## Deferred Scope

### Invitations

- **Status:** DEFERRED
- Invitation delivery, redemption, and provider integration remain unimplemented.

### Phase 13

- **Status:** NOT AUTHORIZED
- No implementation report or authorization exists.

## Verified State

- Backend clean suite: PASS, 82/82, 11 suites.
- Backend repeatability rerun: PASS, 82/82, 11 suites.
- Isolated test database: `bizflow_erp_test`.
- Migration 001-004: APPLIED live and test.
- Live integrity: 0 duplicate income groups, 0 duplicate expense groups, 0 cross/missing sources.
- Live 004 constraints: 19 names found.
- Permission catalog: live 45, test 45, exact match.
- Frontend build: PASS, 652 modules.
- Frontend idempotency: PASS, 3/3.
- Settings browser QA: PASS at 1440px, 768px, and 375px.
- Unauthorized Settings route: PASS, “Access Restricted”.
- Sales future/past cutoff behavior: PASS in controlled isolated probes.
- Sales create/payment exact replay and mismatch 409: PASS.

## 2026-12-19 Pre-Deployment Blockers

### Isolated backend test configuration

- **Status:** BLOCKED
- **Cause:** TEST_DATABASE_URL is not configured in the current environment.
- **Impact:** The 82-test suite could not be rerun; the database guard refused execution for 11 suite files.
- **Required action:** Configure a valid isolated *_test database URL and rerun the suite under NODE_ENV=test.

### Production configuration and deployment target

- **Status:** BLOCKED
- **Cause:** No server/.env.production or client/.env.production exists, the server is in development mode, and no production deployment target/configuration was found.
- **Impact:** Production URL, CORS origin, SSL/domain, Resend settings, backend deployment, and frontend deployment cannot be verified.
- **Required action:** Separately provide and verify the production configuration and deployment architecture.

### Production backup

- **Status:** BLOCKED
- **Cause:** Production target and backup procedure prerequisites are unavailable.
- **Impact:** A production backup was not created and deployment did not start.

## Current Deployment Record

- **Audit time:** 2026-12-19T07:16:45Z
- **Deployment result:** BLOCKED
- **Live migration status:** 001-004 applied
- **Live database integrity:** PASS
- **Live permission catalog:** 45/45
- **Frontend build:** PASS
- **Frontend idempotency:** 3/3
- **Production smoke tests:** NOT RUN
