import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import { fetchSalesThunk, selectSalesState, setSalesFilters } from '../store/salesSlice.js';

export default function SalesListPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { items, pagination, filters, loadingList, error } = useSelector(selectSalesState);
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const debouncedSearch = useDebounce(searchInput, 280);
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    dispatch(fetchSalesThunk({ ...filters, search: debouncedSearch, page: debouncedSearch !== filters.search ? 1 : filters.page }));
  }, [dispatch, debouncedSearch, filters.paymentStatus, filters.orderStatus, filters.sortBy, filters.sortOrder, filters.page]);

  const columns = [
    { key: 'invoiceNumber', label: 'Invoice', cellClassName: 'font-mono text-mono-sm', render: (row) => <Link to={`/sales/${row.id}`} className="text-primary hover:underline">{row.invoiceNumber}</Link> },
    { key: 'customerName', label: 'Customer', render: (row) => row.customerName || '—' },
    { key: 'saleDate', label: 'Date', render: (row) => formatDate(row.saleDate) },
    { key: 'grandTotal', label: 'Amount', align: 'right', cellClassName: 'tabular-nums', render: (row) => formatCurrency(row.grandTotal, currencyCode) },
    { key: 'paidAmount', label: 'Paid', align: 'right', cellClassName: 'tabular-nums', render: (row) => formatCurrency(row.paidAmount, currencyCode) },
    { key: 'paymentStatus', label: 'Payment', render: (row) => <StatusBadge status={row.paymentStatus} /> },
    { key: 'orderStatus', label: 'Order', render: (row) => <StatusBadge status={row.orderStatus} /> },
    { key: 'actions', label: 'Action', align: 'right', render: (row) => <Link to={`/sales/${row.id}`} className="text-primary hover:underline">View</Link> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Sales List" subtitle="Search, filter, and manage customer invoices."
        actions={hasPermission('sales:create') && (
          <Link to="/sales/new" className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>Create New Sale
          </Link>
        )}
      />
      {error && <AlertBanner variant="error" message={error} />}
      <FilterBar searchValue={searchInput} onSearchChange={setSearchInput} searchPlaceholder="Search invoice or customer..." searchAriaLabel="Search sales"
        filters={
          <>
            <select aria-label="Payment status" value={filters.paymentStatus} onChange={(e) => dispatch(setSalesFilters({ paymentStatus: e.target.value, page: 1 }))} className="rounded border border-outline bg-surface px-3 py-2 text-on-surface">
              {['all', 'pending', 'partial', 'paid', 'overdue', 'refunded'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All Payments' : value}</option>)}
            </select>
            <select aria-label="Order status" value={filters.orderStatus} onChange={(e) => dispatch(setSalesFilters({ orderStatus: e.target.value, page: 1 }))} className="rounded border border-outline bg-surface px-3 py-2 text-on-surface">
              {['all', 'draft', 'confirmed', 'processing', 'shipped', 'completed', 'cancelled'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All Orders' : value}</option>)}
            </select>
          </>
        }
      />
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <div className="hidden md:block">
          <DataTable columns={columns} rows={items} loading={loadingList} emptyIcon="receipt_long" emptyTitle="No sales found" emptyDescription="Create a sale or adjust the current filters." />
        </div>
        <div className="md:hidden divide-y divide-outline">
          {loadingList ? <div className="p-6 text-center text-on-surface-variant">Loading sales...</div> : items.length === 0 ? <div className="p-6 text-center text-on-surface-variant">No sales found.</div> : items.map((row) => (
            <Link key={row.id} to={`/sales/${row.id}`} className="block p-4">
              <div className="flex justify-between gap-3"><span className="font-mono text-mono-sm">{row.invoiceNumber}</span><StatusBadge status={row.paymentStatus} /></div>
              <div className="mt-2 font-title text-title-md">{row.customerName}</div>
              <div className="mt-2 flex justify-between text-on-surface-variant"><span>{formatDate(row.saleDate)}</span><span className="text-on-surface tabular-nums">{formatCurrency(row.grandTotal, currencyCode)}</span></div>
            </Link>
          ))}
        </div>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limit={pagination.limit} onPageChange={(page) => dispatch(setSalesFilters({ page }))} itemLabel="sales" />
      </section>
    </div>
  );
}
