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
import { fetchIncomeThunk, selectFinanceState } from '../store/financeSlice.js';

export default function IncomeListPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { income, incomePagination, loadingIncome, error } = useSelector(selectFinanceState);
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
    dispatch(fetchIncomeThunk({ search: debounced, status, paymentMethod, category, startDate, endDate, page, limit: 20 }));
  }, [dispatch, debounced, status, paymentMethod, category, startDate, endDate, page]);

  const columns = [
    { key: 'incomeNumber', label: 'Income', render: (row) => <Link to={`/finance/income/${row.id}`} className="text-primary font-mono">{row.incomeNumber}</Link> },
    { key: 'title', label: 'Title', render: (row) => row.title },
    { key: 'category', label: 'Category' },
    { key: 'incomeDate', label: 'Date', render: (row) => formatDate(row.incomeDate) },
    { key: 'amount', label: 'Amount', align: 'right', render: (row) => formatCurrency(row.amount, currency) },
    { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Income Register" subtitle="Received and pending operational income." actions={hasPermission('finance:create') && <Link to="/finance/income/new" className="rounded bg-primary text-on-primary px-4 py-2.5">Record Income</Link>} />
      {error && <AlertBanner variant="error" message={error} />}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search income number, title, or source..."
        filters={
          <>
            <input aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} placeholder="Category" className="rounded border border-outline bg-surface px-3 py-2" />
            <input aria-label="Start date" type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2" />
            <input aria-label="End date" type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2" />
            <select aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2">
              {['all', 'pending', 'received', 'cancelled'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All Statuses' : value}</option>)}
            </select>
            <select aria-label="Payment method" value={paymentMethod} onChange={(e) => { setPaymentMethod(e.target.value); setPage(1); }} className="rounded border border-outline bg-surface px-3 py-2">
              {['all', 'cash', 'card', 'bank_transfer', 'check', 'online'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All Methods' : value}</option>)}
            </select>
          </>
        }
      />
      <section className="bg-surface-container border border-outline rounded-md overflow-hidden">
        <DataTable columns={columns} rows={income} loading={loadingIncome} emptyIcon="trending_up" emptyTitle="No income records" emptyDescription="Record manual income or adjust filters." />
        <Pagination page={incomePagination.page} totalPages={incomePagination.totalPages} total={incomePagination.total} limit={incomePagination.limit} onPageChange={setPage} itemLabel="income records" />
      </section>
    </div>
  );
}
