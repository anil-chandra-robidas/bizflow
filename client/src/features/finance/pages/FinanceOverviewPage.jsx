import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatCard from '../../../components/common/StatCard.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency } from '../../../utils/formatters.js';
import { fetchFinanceOverviewThunk, selectFinanceState } from '../store/financeSlice.js';

export default function FinanceOverviewPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { overview, loadingOverview, error } = useSelector(selectFinanceState);
  const currency = company?.currencyCode || 'USD';

  useEffect(() => { dispatch(fetchFinanceOverviewThunk()); }, [dispatch]);

  const cards = overview ? [
    ['Income MTD', formatCurrency(overview.incomeMtd, currency), 'trending_up', 'success'],
    ['Expense MTD', formatCurrency(overview.expenseMtd, currency), 'trending_down', 'danger'],
    ['Recorded net movement', formatCurrency(overview.recordedNetMovement, currency), 'calculate', 'primary'],
    ['Sales outstanding', formatCurrency(overview.salesOutstanding, currency), 'receipt_long', 'warning'],
    ['Purchase outstanding', formatCurrency(overview.purchaseOutstanding, currency), 'shopping_cart', 'warning'],
  ] : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Finance"
        subtitle="Operational income, expenses, and outstanding balances."
        actions={
          <>
            {hasPermission('finance:create') && (
              <Link to="/finance/income/new" className="inline-flex items-center rounded border border-outline px-4 py-2.5 font-label text-label-lg">
                <span className="material-symbols-outlined mr-1" aria-hidden="true">add</span>Income
              </Link>
            )}
            {hasPermission('finance:create') && (
              <Link to="/finance/expenses/new" className="inline-flex items-center rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg">
                <span className="material-symbols-outlined mr-1" aria-hidden="true">remove</span>Expense
              </Link>
            )}
          </>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {loadingOverview
          ? Array.from({ length: 5 }).map((_, i) => <StatCard key={i} loading />)
          : cards.map(([label, value, icon, tone]) => (
            <StatCard key={label} label={label} value={value} icon={icon} iconTone={tone} trendTone={tone} />
          ))}
      </section>
      {overview && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section className="bg-surface-container border border-outline rounded-md p-5">
            <h2 className="font-title text-title-lg">Monthly Activity</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left">
                <thead><tr className="text-label-sm text-on-surface-variant"><th className="py-2">Month</th><th>Income</th><th>Expense</th></tr></thead>
                <tbody>
                  {overview.monthlyIncome.map((row, index) => (
                    <tr key={row.month} className="border-t border-outline">
                      <td className="py-2">{row.month}</td>
                      <td>{formatCurrency(row.income, currency)}</td>
                      <td>{formatCurrency(overview.monthlyExpenses[index]?.expense || 0, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="bg-surface-container border border-outline rounded-md p-5">
            <h2 className="font-title text-title-lg">Category Totals (MTD)</h2>
            <div className="mt-4 space-y-3">
              {overview.categoryTotals.length === 0 && <p className="text-on-surface-variant">No activity this month.</p>}
              {overview.categoryTotals.map((row) => (
                <div key={`${row.entryType}-${row.category}`} className="flex justify-between gap-3 border-b border-outline pb-2">
                  <span>{row.category} <span className="text-on-surface-variant">({row.entryType})</span></span>
                  <span className="tabular-nums">{formatCurrency(row.total, currency)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      <AlertBanner variant="info" message="Recorded net movement is received income minus paid expenses; it is not profit." />
    </div>
  );
}
