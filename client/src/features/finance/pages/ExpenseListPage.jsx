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
import { fetchExpensesThunk, selectFinanceState } from '../store/financeSlice.js';

export default function ExpenseListPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { expenses, expensePagination, loadingExpenses, error } = useSelector(selectFinanceState);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(search, 280);
  const currency = company?.currencyCode || 'USD';

  useEffect(() => {
    dispatch(fetchExpensesThunk({ search: debounced, status, paymentMethod, category, startDate, endDate, page, limit: 20 }));
  }, [dispatch, debounced, status, paymentMethod, category, startDate, endDate, page]);

  const columns = [
    { key: 'expenseNumber', label: 'Expense', render: (row) => <Link to={`/finance/expenses/${row.id}`} className="text-primary font-mono">{row.expenseNumber}</Link> },
    { key: 'title', label: 'Title' },
    { key: 'category', label: 'Category' },
    { key: 'expenseDate', label: 'Date', render: (row) => formatDate(row.expenseDate) },
    { key: 'amount', label: 'Amount', align: 'right', render: (row) => formatCurrency(row.amount, currency) },
    { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Expense Register" subtitle="Manual and source-managed operational expenses." actions={hasPermission('finance:create') && <Link to="/finance/expenses/new" className="rounded bg-primary text-on-primary px-4 py-2.5">Record Expense</Link>} />
      {error && <AlertBanner variant="error" message={error} />}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search expense number, title, or vendor..."
        filters={
          <>
            <input aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} placeholder="Category" className="rounded border border-outline bg-surface px-3 py-2" />
            <input aria-label="Start date" type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2" />
            <input aria-label="End date" type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2" />
            <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2">
              {['all', 'pending', 'paid', 'cancelled'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All Statuses' : value}</option>)}
            </select>
            <select aria-label="Payment method" value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2">
              {['all', 'cash', 'card', 'bank_transfer', 'check', 'online'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All Methods' : value}</option>)}
            </select>
          </>
        }
      />
      <section className="bg-surface-container border border-outline rounded-md overflow-hidden">
        <DataTable columns={columns} rows={expenses} loading={loadingExpenses} emptyIcon="trending_down" emptyTitle="No expense records" emptyDescription="Record manual expense or adjust filters." />
        <Pagination page={expensePagination.page} totalPages={expensePagination.totalPages} total={expensePagination.total} limit={expensePagination.limit} onPageChange={setPage} itemLabel="expense records" />
      </section>
    </div>
  );
}
