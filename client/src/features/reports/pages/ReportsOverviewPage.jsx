import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DateRangeFilter from '../../../components/common/DateRangeFilter.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatCard from '../../../components/common/StatCard.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDateTime, formatNumber } from '../../../utils/formatters.js';
import {
  fetchReportsOverviewThunk,
  selectReportsState,
} from '../store/reportsSlice.js';
import '../reports.css';

const REPORT_CATEGORIES = [
  { title: 'Sales', description: 'Sales orders, payment receipts, refunds, and customers/products.', to: '/reports/sales', icon: 'point_of_sale' },
  { title: 'Purchases', description: 'Purchase orders, suppliers, products, and current balances.', to: '/reports/purchases', icon: 'shopping_cart' },
  { title: 'Inventory', description: 'Authoritative current stock and dated inventory movements.', to: '/reports/inventory', icon: 'inventory_2' },
  { title: 'Customers', description: 'Customer sales activity, payments, and current order balances.', to: '/reports/customers', icon: 'groups' },
  { title: 'Finance', description: 'Recorded income and expense entries, separated by status.', to: '/reports/finance', icon: 'account_balance_wallet' },
];

export default function ReportsOverviewPage() {
  const dispatch = useDispatch();
  const { company } = useAuth();
  const { overview, loadingOverview, overviewError } = useSelector(selectReportsState);
  const [range, setRange] = useState({ range: '30d', startDate: '', endDate: '', pendingApply: false });

  useEffect(() => {
    if (range.pendingApply) return undefined;
    const params = { range: range.range };
    if (range.range === 'custom') {
      params.startDate = range.startDate;
      params.endDate = range.endDate;
    }
    const timer = setTimeout(() => dispatch(fetchReportsOverviewThunk(params)), 150);
    return () => clearTimeout(timer);
  }, [dispatch, range]);

  function handleRangeChange(value) {
    setRange({ ...value, pendingApply: Boolean(value.pendingApply) });
  }

  const currency = company?.currencyCode || overview?.company?.currencyCode || 'USD';
  const summary = overview?.summary;
  const cards = summary ? [
    ['Sales orders', formatNumber(summary.salesOrderCount), 'receipt_long', 'primary'],
    ['Gross sales', formatCurrency(summary.grossSales, currency), 'trending_up', 'success'],
    ['Purchase orders', formatNumber(summary.purchaseOrderCount), 'shopping_cart', 'primary'],
    ['Purchase amount', formatCurrency(summary.purchaseAmount, currency), 'inventory_2', 'primary'],
    ['Current inventory quantity', formatNumber(summary.currentInventoryQuantity), 'warehouse', 'primary'],
    ['Low-stock products', formatNumber(summary.lowStockProductCount), 'warning', 'warning'],
    ['Received income', formatCurrency(summary.receivedIncome, currency), 'payments', 'success'],
    ['Paid expenses', formatCurrency(summary.paidExpenses, currency), 'receipt', 'danger'],
  ] : [];

  return (
    <div className="reports-print-area flex flex-col gap-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Operational reports from your company records. Gross sales are not received revenue."
        actions={<button type="button" onClick={() => window.print()} className="reports-print-hide rounded bg-primary px-4 py-2.5 font-label text-label-lg text-on-primary">Print</button>}
      />
      <div className="reports-print-hide bg-surface-container border border-outline rounded-md p-4">
        <DateRangeFilter
          range={range.range}
          startDate={range.startDate}
          endDate={range.endDate}
          onChange={handleRangeChange}
          disabled={loadingOverview}
        />
      </div>
      {overviewError && <AlertBanner variant="error" message={overviewError} />}
      {overview && (
        <div className="font-body text-body-sm text-on-surface-variant">
          {overview.company.name} · {overview.dateRange.startDate || overview.dateRange.endDate
            ? `${overview.dateRange.startDate || 'Beginning'} to ${overview.dateRange.endDate || 'Present'}`
            : 'All time'} · Generated {formatDateTime(overview.generatedAt)}
        </div>
      )}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loadingOverview && !summary
          ? Array.from({ length: 8 }).map((_, index) => <StatCard key={index} loading />)
          : cards.map(([label, value, icon, tone]) => (
            <StatCard key={label} label={label} value={value} icon={icon} iconTone={tone} trendTone={tone} />
          ))}
      </section>
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {REPORT_CATEGORIES.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="reports-print-card bg-surface-container border border-outline rounded-md p-5 hover:border-primary transition-colors"
          >
            <span className="material-symbols-outlined text-primary text-title-lg" aria-hidden="true">{item.icon}</span>
            <h2 className="mt-2 font-headline text-title-lg text-on-surface">{item.title} report</h2>
            <p className="mt-1 font-body text-body-md text-on-surface-variant">{item.description}</p>
            <span className="mt-4 inline-flex items-center gap-1 font-label text-label-md text-primary">
              Open report <span className="material-symbols-outlined text-title-sm" aria-hidden="true">arrow_forward</span>
            </span>
          </Link>
        ))}
      </section>
      <AlertBanner variant="info" message="Recorded income and expenses are operational activity, not a formal profit-and-loss statement. Current outstanding balances are not historical aging." />
    </div>
  );
}
