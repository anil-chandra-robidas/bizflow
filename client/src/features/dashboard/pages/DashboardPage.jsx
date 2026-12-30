import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import CategoryBreakdownCard from '../../../components/charts/CategoryBreakdownCard.jsx';
import RevenueExpensesChart from '../../../components/charts/RevenueExpensesChart.jsx';
import SalesOverviewChart from '../../../components/charts/SalesOverviewChart.jsx';
import ActivityFeed from '../../../components/common/ActivityFeed.jsx';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import DateRangeFilter from '../../../components/common/DateRangeFilter.jsx';
import EmptyState from '../../../components/common/EmptyState.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { SkeletonBlock } from '../../../components/common/Skeleton.jsx';
import StatCard from '../../../components/common/StatCard.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { downloadCsv } from '../../../utils/downloadCsv.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDate,
  formatNumber,
} from '../../../utils/formatters.js';
import {
  fetchDashboardDataThunk,
  selectDashboardState,
  setDashboardFilters,
} from '../store/dashboardSlice.js';

const QUICK_ACTIONS = [
  {
    key: 'new-sale',
    label: 'New Sale',
    icon: 'point_of_sale',
    to: '/sales/new',
    permission: 'sales:create',
    tone: 'text-primary bg-primary-soft',
  },
  {
    key: 'add-product',
    label: 'Add Product',
    icon: 'inventory_2',
    to: '/products/new',
    permission: 'products:create',
    tone: 'text-primary bg-primary-soft',
  },
  {
    key: 'adjust-stock',
    label: 'Adjust Stock',
    icon: 'swap_vert',
    to: '/inventory/adjust',
    permission: 'inventory:adjust',
    tone: 'text-warning-text bg-warning-bg',
  },
  {
    key: 'record-expense',
    label: 'Record Expense',
    icon: 'receipt_long',
    to: '/finance/expenses',
    permission: 'finance:create',
    tone: 'text-danger bg-danger-bg',
  },
  {
    key: 'add-customer',
    label: 'Add Customer',
    icon: 'person_add',
    to: '/customers/new',
    permission: 'customers:create',
    tone: 'text-success-text bg-success-bg',
  },
  {
    key: 'view-reports',
    label: 'View Reports',
    icon: 'bar_chart',
    to: '/reports',
    permission: 'reports:read',
    tone: 'text-on-primary-soft bg-primary-soft',
  },
];

function formatDeltaSubtext(pct, positiveIsGood, fallbackText) {
  if (pct === null || pct === undefined) {
    return { text: fallbackText, tone: 'neutral' };
  }
  const sign = pct > 0 ? '+' : '';
  const isGood = positiveIsGood ? pct >= 0 : pct <= 0;
  return {
    text: `${sign}${pct}% vs prior period`,
    tone: isGood ? 'success' : 'danger',
  };
}

export default function DashboardPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { company, hasPermission } = useAuth();
  const {
    filters,
    summary,
    analytics,
    activities,
    loadingSummary,
    loadingAnalytics,
    loadingActivities,
    error,
  } = useSelector(selectDashboardState);

  const canReadDashboard = hasPermission('dashboard:read');

  useEffect(() => {
    if (!company?.id || !canReadDashboard) return;
    dispatch(fetchDashboardDataThunk(filters));
    // Re-fetch when active company changes; filter changes trigger dispatch explicitly below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, company?.id, canReadDashboard]);

  function handleDateRangeChange(next) {
    if (next.pendingApply) {
      dispatch(
        setDashboardFilters({
          range: 'custom',
          startDate: next.startDate || '',
          endDate: next.endDate || '',
        }),
      );
      return;
    }

    const nextFilters = {
      range: next.range,
      startDate: next.startDate || '',
      endDate: next.endDate || '',
    };
    dispatch(setDashboardFilters(nextFilters));
    dispatch(fetchDashboardDataThunk(nextFilters));
  }

  function handleExportCsv() {
    if (!summary) return;
    const slug = company?.slug || 'workspace';
    const currency = summary.company?.currencyCode || company?.currencyCode || 'USD';
    const kpis = summary.kpis || {};

    const headers = ['Section', 'Code / Label', 'Party / Detail', 'Status', 'Amount / Value', 'Date'];
    const rows = [
      ['KPI', 'Total Revenue', `${kpis.revenueEntryCount || 0} received entries`, 'active', `${kpis.totalRevenue ?? 0} ${currency}`, summary.dateRange?.endDate || ''],
      ['KPI', 'Total Expenses', `${kpis.expenseEntryCount || 0} paid entries`, 'active', `${kpis.totalExpenses ?? 0} ${currency}`, summary.dateRange?.endDate || ''],
      ['KPI', 'Net Profit', `${kpis.profitMarginPct ?? 0}% margin`, 'active', `${kpis.netProfit ?? 0} ${currency}`, summary.dateRange?.endDate || ''],
      ['KPI', 'Total Sales Orders', `${kpis.totalSalesAmount ?? 0} ${currency} invoiced`, 'active', `${kpis.totalSalesCount ?? 0}`, summary.dateRange?.endDate || ''],
      ['KPI', 'Total Products', `${kpis.lowStockCount ?? 0} low stock`, 'active', `${kpis.totalProductsCount ?? 0}`, ''],
      ['KPI', 'Total Customers', `${kpis.newCustomersCount ?? 0} new in period`, 'active', `${kpis.totalCustomersCount ?? 0}`, ''],
      ...(summary.recentTransactions || []).map((txn) => [
        'Transaction',
        txn.transactionNumber,
        `${txn.title} (${txn.partyName})`,
        txn.direction,
        `${txn.direction === 'debit' ? '-' : ''}${txn.amount} ${currency}`,
        txn.transactionDate || '',
      ]),
    ];

    downloadCsv(`bizflow-dashboard-${slug}.csv`, headers, rows);
  }

  if (!canReadDashboard) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Enterprise Dashboard"
          subtitle="Operational workspace overview"
        />
        <div className="bg-surface-container border border-outline rounded-md p-8 shadow-sm">
          <EmptyState
            icon="gpp_bad"
            title="Dashboard Access Restricted"
            description="Your current company role does not include the dashboard:read permission. Use the sidebar to open modules assigned to your role."
          />
        </div>
      </div>
    );
  }

  const currencyCode = summary?.company?.currencyCode || company?.currencyCode || 'USD';
  const kpis = summary?.kpis || {};
  const lowStockProducts = summary?.lowStockProducts || [];
  const topSellingProducts = summary?.topSellingProducts || [];
  const recentOrders = summary?.recentOrders || [];
  const recentTransactions = summary?.recentTransactions || [];
  const dataLimitations = summary?.dataLimitations || [];

  const revenueDelta = formatDeltaSubtext(
    kpis.revenueChangePct,
    true,
    `${formatNumber(kpis.revenueEntryCount)} received entries`,
  );
  const expensesDelta = formatDeltaSubtext(
    kpis.expensesChangePct,
    false,
    `${formatNumber(kpis.expenseEntryCount)} paid entries`,
  );
  const salesDelta = formatDeltaSubtext(
    kpis.salesCountChangePct,
    true,
    `${formatCompactCurrency(kpis.totalSalesAmount, currencyCode)} invoiced`,
  );

  const visibleQuickActions = QUICK_ACTIONS.filter(
    (action) => !action.permission || hasPermission(action.permission),
  );

  const recentOrderColumns = [
    {
      key: 'invoiceNumber',
      label: 'Invoice',
      cellClassName: 'font-mono text-mono-sm text-on-surface',
      render: (row) => (
        <Link to={`/sales/${row.id}`} className="text-primary hover:underline font-medium">
          {row.invoiceNumber}
        </Link>
      ),
    },
    {
      key: 'customerName',
      label: 'Customer',
      render: (row) => <span className="font-medium text-on-surface">{row.customerName}</span>,
    },
    {
      key: 'grandTotal',
      label: 'Amount',
      align: 'right',
      cellClassName: 'tabular-nums font-medium',
      render: (row) => formatCurrency(row.grandTotal, currencyCode),
    },
    {
      key: 'paymentStatus',
      label: 'Status',
      render: (row) => <StatusBadge status={row.paymentStatus} />,
    },
  ];

  const recentTransactionColumns = [
    {
      key: 'transactionNumber',
      label: 'Txn #',
      cellClassName: 'font-mono text-mono-sm text-on-surface',
    },
    {
      key: 'title',
      label: 'Description',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-medium text-on-surface">{row.title}</span>
          <span className="font-label text-label-sm text-on-surface-variant">{row.category}</span>
        </div>
      ),
    },
    {
      key: 'partyName',
      label: 'Party',
      cellClassName: 'text-on-surface-variant',
    },
    {
      key: 'direction',
      label: 'Type',
      render: (row) => <StatusBadge status={row.direction} />,
    },
    {
      key: 'transactionDate',
      label: 'Date',
      cellClassName: 'text-on-surface-variant tabular-nums',
      render: (row) => formatDate(row.transactionDate),
    },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      cellClassName: 'tabular-nums font-medium',
      render: (row) => (
        <span className={row.direction === 'credit' ? 'text-success-text' : 'text-danger'}>
          {row.direction === 'credit' ? '+' : '-'}
          {formatCurrency(row.amount, currencyCode)}
        </span>
      ),
    },
  ];

  const criticalStockCount = lowStockProducts.filter((item) => item.stockQuantity === 0).length;

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <PageHeader
        title="Enterprise Dashboard"
        subtitle="Real-time overview of revenue, expenses, sales velocity, and inventory health."
        actions={
          <>
            <DateRangeFilter
              range={filters.range}
              startDate={filters.startDate}
              endDate={filters.endDate}
              onChange={handleDateRangeChange}
              disabled={loadingSummary}
            />
            <Button
              type="button"
              variant="secondary"
              icon="download"
              onClick={handleExportCsv}
              disabled={!summary || loadingSummary}
            >
              Export CSV
            </Button>
            {(hasPermission('sales:create') || hasPermission('sales:read')) && (
              <Button
                type="button"
                variant="primary"
                icon="add"
                onClick={() => navigate(hasPermission('sales:create') ? '/sales/new' : '/sales')}
              >
                New Sale
              </Button>
            )}
          </>
        }
      />

      <AlertBanner variant="error" message={error} />

      {/* Quick Action Shortcuts */}
      {visibleQuickActions.length > 0 && (
        <section
          aria-label="Quick Action Shortcuts"
          className="bg-surface-container border border-outline rounded-md p-4 shadow-sm flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-label text-label-sm text-on-surface-variant uppercase">
              Quick Actions
            </h2>
            <span className="font-label text-label-sm text-on-surface-variant">
              {company?.name}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {visibleQuickActions.map((action) => (
              <Link
                key={action.key}
                to={action.to}
                className="flex items-center gap-2.5 rounded border border-outline bg-surface px-3 py-2.5 hover:border-primary/40 hover:bg-primary-soft/30 transition-colors duration-state-change"
              >
                <span
                  className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${action.tone}`}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {action.icon}
                  </span>
                </span>
                <span className="font-label text-label-lg text-on-surface truncate">
                  {action.label}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 6 KPI Cards (Stitch B1 Grid) */}
      <section
        aria-label="Key Financial and Operational Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4"
      >
        <StatCard
          label="Total Revenue"
          value={formatCompactCurrency(kpis.totalRevenue, currencyCode)}
          subtext={revenueDelta.text}
          trendTone={revenueDelta.tone}
          icon="payments"
          iconTone="primary"
          loading={loadingSummary}
        />
        <StatCard
          label="Total Expenses"
          value={formatCompactCurrency(kpis.totalExpenses, currencyCode)}
          subtext={expensesDelta.text}
          trendTone={expensesDelta.tone}
          icon="receipt_long"
          iconTone="danger"
          loading={loadingSummary}
        />
        <StatCard
          label="Net Profit"
          value={formatCompactCurrency(kpis.netProfit, currencyCode)}
          subtext={
            kpis.profitMarginPct !== null && kpis.profitMarginPct !== undefined
              ? `${kpis.profitMarginPct}% margin`
              : 'Revenue minus expenses'
          }
          trendTone={Number(kpis.netProfit || 0) >= 0 ? 'success' : 'danger'}
          icon="trending_up"
          iconTone={Number(kpis.netProfit || 0) >= 0 ? 'success' : 'danger'}
          loading={loadingSummary}
        />
        <StatCard
          label="Total Sales"
          value={formatNumber(kpis.totalSalesCount)}
          subtext={salesDelta.text}
          trendTone={salesDelta.tone}
          icon="point_of_sale"
          iconTone="primary"
          loading={loadingSummary}
        />
        <StatCard
          label="Total Products"
          value={formatNumber(kpis.totalProductsCount)}
          subtext={`${formatNumber(kpis.lowStockCount)} low stock`}
          trendTone={Number(kpis.lowStockCount || 0) > 0 ? 'warning' : 'success'}
          icon="inventory_2"
          iconTone="primary"
          loading={loadingSummary}
        />
        <StatCard
          label="Total Customers"
          value={formatNumber(kpis.totalCustomersCount)}
          subtext={`+${formatNumber(kpis.newCustomersCount)} new in period`}
          trendTone={Number(kpis.newCustomersCount || 0) > 0 ? 'success' : 'neutral'}
          icon="groups"
          iconTone="primary"
          loading={loadingSummary}
        />
      </section>

      {/* Charts Row 1: Monthly Revenue vs Expenses + Sales by Category (Stitch B1 8/4 split) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 min-w-0">
          <RevenueExpensesChart
            data={analytics?.monthlyRevenueVsExpenses || []}
            currencyCode={currencyCode}
            loading={loadingAnalytics}
          />
        </div>
        <div className="xl:col-span-4 min-w-0">
          <CategoryBreakdownCard
            categories={analytics?.salesByCategory || []}
            totalRevenue={analytics?.totalCategoryRevenue || 0}
            currencyCode={currencyCode}
            loading={loadingAnalytics}
          />
        </div>
      </section>

      {/* Charts Row 2: Sales Overview Chart + Recent Activities */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 min-w-0">
          <SalesOverviewChart
            data={analytics?.salesOverviewSeries || []}
            currencyCode={currencyCode}
            loading={loadingAnalytics}
          />
        </div>

        <div className="xl:col-span-4 min-w-0 bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-title-lg text-on-surface">Recent Activities</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Latest operational audit trail
              </p>
            </div>
            <span
              className="material-symbols-outlined text-title-lg text-on-surface-variant"
              aria-hidden="true"
            >
              history
            </span>
          </div>
          <ActivityFeed activities={activities} loading={loadingActivities} />
        </div>
      </section>

      {/* Operational Tables & Alerts Row (Stitch B1 7/5 split) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Sales Orders */}
        <div className="xl:col-span-7 min-w-0 bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-outline flex items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-title-lg text-on-surface">Recent Orders</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Latest customer invoices in selected period
              </p>
            </div>
            {hasPermission('sales:read') && (
              <Link to="/sales" className="font-label text-label-lg text-primary hover:underline">
                View All Sales
              </Link>
            )}
          </div>
          <DataTable
            columns={recentOrderColumns}
            rows={recentOrders}
            rowKey={(row) => row.id}
            loading={loadingSummary}
            emptyIcon="point_of_sale"
            emptyTitle="No sales orders yet"
            emptyDescription="Customer orders will appear here once sales invoices are recorded."
          />
        </div>

        {/* Low Stock Products & Top Selling Products */}
        <div className="xl:col-span-5 min-w-0 flex flex-col gap-6">
          <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-title-lg text-on-surface">Low Stock Products</h2>
                {lowStockProducts.length > 0 && (
                  <StatusBadge
                    status={criticalStockCount > 0 ? 'critical' : 'low_stock'}
                    label={
                      criticalStockCount > 0
                        ? `${criticalStockCount} Critical`
                        : `${lowStockProducts.length} Low`
                    }
                  />
                )}
              </div>
              {hasPermission('inventory:read') && (
                <Link
                  to="/inventory/low-stock"
                  className="font-label text-label-sm text-primary hover:underline"
                >
                  View All
                </Link>
              )}
            </div>

            {loadingSummary ? (
              <div className="flex flex-col gap-3">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="flex items-center justify-between py-2">
                    <div className="flex flex-col gap-1.5">
                      <SkeletonBlock className="h-4 w-44" />
                      <SkeletonBlock className="h-3 w-24" />
                    </div>
                    <SkeletonBlock className="h-6 w-16 rounded-full" />
                  </div>
                ))}
              </div>
            ) : lowStockProducts.length === 0 ? (
              <EmptyState
                icon="check_circle"
                title="Stock levels healthy"
                description="No active products are currently at or below minimum stock thresholds."
                compact
              />
            ) : (
              <div className="divide-y divide-outline">
                {lowStockProducts.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/products/${item.id}`}
                        className="font-title text-title-md text-on-surface hover:text-primary truncate block"
                      >
                        {item.name}
                      </Link>
                      <div className="font-mono text-mono-sm text-on-surface-variant truncate">
                        {item.sku} • Min {item.minStockLevel} {item.unit}
                      </div>
                    </div>
                    <StatusBadge
                      status={item.status}
                      label={`${item.stockQuantity} left`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-3">
            <h2 className="font-headline text-title-lg text-on-surface">Top Selling Products</h2>
            {loadingSummary ? (
              <div className="flex flex-col gap-2.5">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="flex justify-between">
                    <SkeletonBlock className="h-4 w-40" />
                    <SkeletonBlock className="h-4 w-16" />
                  </div>
                ))}
              </div>
            ) : topSellingProducts.length === 0 ? (
              <EmptyState
                icon="inventory_2"
                title="No product sales yet"
                description="Top moving SKUs will appear once line items are sold."
                compact
              />
            ) : (
              <div className="flex flex-col gap-2.5">
                {topSellingProducts.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 font-body text-body-md"
                  >
                    <div className="min-w-0">
                      <span className="text-on-surface truncate block">{item.name}</span>
                      <span className="font-mono text-mono-sm text-on-surface-variant">
                        {item.sku}
                      </span>
                    </div>
                    <span className="text-on-surface font-medium tabular-nums shrink-0">
                      {formatNumber(item.unitsSold)} sold
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recent Financial Transactions */}
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-outline flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-title-lg text-on-surface">Recent Transactions</h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Received income and paid expense ledger entries
            </p>
          </div>
          {hasPermission('finance:read') && (
            <Link
              to="/finance/ledger"
              className="font-label text-label-lg text-primary hover:underline"
            >
              General Ledger
            </Link>
          )}
        </div>
        <DataTable
          columns={recentTransactionColumns}
          rows={recentTransactions}
          rowKey={(row) => `${row.direction}-${row.id}`}
          loading={loadingSummary}
          emptyIcon="account_balance"
          emptyTitle="No financial transactions yet"
          emptyDescription="Received income and paid expense transactions will appear here."
        />
      </section>

      {dataLimitations.length > 0 && (
        <AlertBanner variant="info" message={dataLimitations.join(' ')} />
      )}
    </div>
  );
}
