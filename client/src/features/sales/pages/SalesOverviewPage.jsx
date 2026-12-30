import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import {
  fetchSalesOverviewThunk,
  selectSalesState,
} from '../store/salesSlice.js';

export default function SalesOverviewPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { overview, recentSales, loadingOverview, error } = useSelector(selectSalesState);
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => { dispatch(fetchSalesOverviewThunk()); }, [dispatch]);

  const cards = [
    ['Gross Sales (MTD)', overview?.grossSalesMtd || 0, 'payments', 'This month'],
    ['Orders Completed', overview?.completedOrdersMtd || 0, 'receipt_long', 'Completed this month'],
    ['Avg. Order Value', overview?.averageOrderValue || 0, 'trending_up', 'Across active sales'],
    ['Pending Receivables', overview?.pendingReceivables || 0, 'account_balance', `${overview?.pendingInvoiceCount || 0} open invoices`],
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sales Overview" subtitle="Revenue performance, order fulfillment, and customer invoice tracking."
        actions={
          <>
            <Link to="/sales/list" className="inline-flex items-center gap-2 rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">receipt_long</span>View All Sales
            </Link>
            {hasPermission('sales:create') && (
              <Link to="/sales/new" className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>Create New Sale
              </Link>
            )}
          </>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map(([label, value, icon, detail], index) => (
          <div key={label} className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">{label}</span>
              <span className="material-symbols-outlined text-title-lg text-primary" aria-hidden="true">{icon}</span>
            </div>
            <div className="font-headline text-headline-lg text-on-surface tabular-nums">
              {index === 1 ? value : formatCurrency(value, currencyCode)}
            </div>
            <div className="font-body text-body-md text-on-surface-variant">{detail}</div>
          </div>
        ))}
      </section>
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-outline flex items-center justify-between">
          <h2 className="font-title text-title-lg text-on-surface">Recent Sales Orders</h2>
          <Link to="/sales/list" className="font-label text-label-sm text-primary hover:underline">See All Orders</Link>
        </div>
        {loadingOverview ? (
          <div className="p-6 text-center text-on-surface-variant">Loading sales...</div>
        ) : recentSales.length === 0 ? (
          <div className="p-8 text-center text-on-surface-variant">No sales found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead className="bg-surface-container-low border-b border-outline">
                <tr>
                  {['Invoice #', 'Customer', 'Date', 'Amount', 'Status', 'Action'].map((label) => (
                    <th key={label} className={`px-4 py-3 font-label text-label-sm text-on-surface uppercase ${label === 'Action' ? 'text-right' : ''}`}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline">
                {recentSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-surface-container-low">
                    <td className="px-4 py-3.5 font-mono text-mono-sm text-on-surface">{sale.invoiceNumber}</td>
                    <td className="px-4 py-3.5 font-title text-title-md">{sale.customerName}</td>
                    <td className="px-4 py-3.5 font-body text-body-md text-on-surface-variant tabular-nums">{formatDate(sale.saleDate)}</td>
                    <td className="px-4 py-3.5 font-body text-body-md tabular-nums">{formatCurrency(sale.grandTotal, currencyCode)}</td>
                    <td className="px-4 py-3.5"><StatusBadge status={sale.paymentStatus} /></td>
                    <td className="px-4 py-3.5 text-right"><Link to={`/sales/${sale.id}`} className="font-label text-label-sm text-primary hover:underline">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
