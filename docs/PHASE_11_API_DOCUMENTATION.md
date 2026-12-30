# Phase 11 Reports API

## Conventions and access control

All endpoints are mounted under `/api/reports` and return JSON in the existing `{ success: true, data }` envelope except CSV exports. Requests require authentication, an active company membership, a verified tenant context, and no client-supplied company override. The server derives tenant scope from `req.companyId`.

- Read endpoints require `reports:read`.
- CSV endpoints independently require `reports:export`.
- The filter-options endpoint requires `reports:read`.
- SQL parameters are bound; report date granularity is selected from a server-controlled day/month value.
- Read endpoints return company metadata, selected date bounds and filters, and `generatedAt` where applicable.

## Endpoints

| Method and path | Permission | Purpose |
|---|---|---|
| `GET /api/reports/overview` | `reports:read` | Eight operational summary values for the selected date range. |
| `GET /api/reports/filters` | `reports:read` | Company-scoped category choices for inventory filters. |
| `GET /api/reports/sales` | `reports:read` | Sales summaries, trends, top customer/product summaries, and paginated order rows. |
| `GET /api/reports/purchases` | `reports:read` | Purchase summaries, trends, supplier/product summaries, and paginated order rows. |
| `GET /api/reports/inventory` | `reports:read` | Current stock summary, low/out-of-stock lists, movement aggregates, and paginated movements. |
| `GET /api/reports/customers` | `reports:read` | Customer sales activity, receipts, current balances, and paginated customers. |
| `GET /api/reports/finance` | `reports:read` | Income/expense totals, monthly/category/payment-method aggregates, and paginated entries. |
| `GET /api/reports/{sales,purchases,inventory,customers,finance}/export` | `reports:export` | CSV export using the same report filters and definitions. |

JSON report responses include `company`, `dateRange`, `filters`, and `generatedAt`. Detail responses additionally contain report-specific `summary`, aggregates, `rows`, and `pagination` (`page`, `limit`, `total`, `totalPages`). Exports return CSV with a UTF-8 BOM, `Content-Disposition`, and `X-Report-Truncated`.

## Query parameters

Common parameters:

| Parameter | Values / limits |
|---|---|
| `range` | `7d`, `30d`, `90d`, `6m`, `1y`, `all`, or `custom`; defaults to `30d` in report services. |
| `startDate`, `endDate` | `YYYY-MM-DD`; both required only with `range=custom`. Custom spans are limited to 730 days and must be valid calendar dates with start no later than end. |
| `page` | Integer 1–1,000,000; defaults to 1. |
| `limit` | Integer 1–100; defaults to 20. CSV export uses a fixed 5,000-row cap instead of the requested page/limit. |
| `search` | Text up to 100 characters. |

Report filters:

- Sales: `customer`, `product`, `orderStatus` (`draft`, `confirmed`, `processing`, `shipped`, `completed`, `cancelled`), `paymentStatus` (`pending`, `partial`, `paid`, `overdue`, `refunded`).
- Purchases: `supplier`, `product`, `purchaseStatus` (`draft`, `ordered`, `partial_received`, `received`, `cancelled`), `paymentStatus`.
- Inventory: `product`, `productId`, `categoryId`, and `movementType` (`opening_stock`, `purchase_in`, `sale_out`, `sale_return`, `adjustment_in`, `adjustment_out`, `damage_out`).
- Customers: `customer`.
- Finance: `category`, `entryStatus` (`pending`, `received`, `paid`, `cancelled`), `paymentMethod` (`cash`, `card`, `bank_transfer`, `check`, `online`).

Filters not used by a report do not change its query. Status and date validation errors return the application's standard validation response; malformed or reversed custom ranges return HTTP 400.

## CSV behavior

Exports contain the report title, company name, date range, generation time, selected non-date filters, and the report's detailed rows with fixed column allowlists. Cells are quoted and embedded quotes doubled; values beginning with optional whitespace followed by `=`, `+`, `-`, or `@` are prefixed to mitigate spreadsheet formula injection. Exports are bounded at 5,000 records and identify truncation in both the CSV and response header. Empty reports still return a valid CSV with metadata and headers.

CSV exports intentionally contain the report table fields rather than chart series or all aggregate sections. No PDF export is implemented.
