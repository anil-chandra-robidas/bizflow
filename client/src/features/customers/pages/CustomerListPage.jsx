import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { formatCurrency, formatNumber } from '../../../utils/formatters.js';
import {
  deleteCustomerThunk,
  fetchCustomersThunk,
  selectCustomersState,
  setCustomerFilters,
} from '../store/customersSlice.js';

export default function CustomerListPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { items, pagination, filters, loadingList, deleting, error } =
    useSelector(selectCustomersState);
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const debouncedSearch = useDebounce(searchInput, 280);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveError, setArchiveError] = useState(null);
  const [banner, setBanner] = useState(null);
  const canCreate = hasPermission('customers:create');
  const canUpdate = hasPermission('customers:update');
  const canDelete = hasPermission('customers:delete');
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    if (!company?.id) return;
    dispatch(fetchCustomersThunk({
      ...filters,
      search: debouncedSearch,
      page: debouncedSearch !== filters.search ? 1 : filters.page,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, company?.id, debouncedSearch, filters.status, filters.sortBy, filters.sortOrder, filters.page]);

  function handleSortChange(value) {
    const [sortBy, sortOrder] = value.split(':');
    dispatch(setCustomerFilters({ sortBy, sortOrder, page: 1 }));
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setArchiveError(null);
    const action = await dispatch(deleteCustomerThunk(archiveTarget.id));
    if (deleteCustomerThunk.fulfilled.match(action)) {
      setBanner({ variant: 'success', message: `Customer "${archiveTarget.name}" archived successfully.` });
      setArchiveTarget(null);
      const nextPage = items.length === 1 && pagination.page > 1 ? pagination.page - 1 : filters.page;
      dispatch(fetchCustomersThunk({ ...filters, page: nextPage }));
    } else {
      setArchiveError(action.payload || 'Failed to archive customer.');
    }
  }

  const columns = [
    { key: 'name', label: 'Customer', render: (row) => (
      <div className="min-w-0">
        <Link to={`/customers/${row.id}`} className="font-title text-title-md text-on-surface hover:text-primary block truncate max-w-xs">
          {row.name}
        </Link>
        {row.contactPerson && <span className="font-label text-label-sm text-on-surface-variant">{row.contactPerson}</span>}
      </div>
    ) },
    { key: 'email', label: 'Email', cellClassName: 'text-on-surface-variant', render: (row) => row.email || '—' },
    { key: 'phone', label: 'Phone', cellClassName: 'text-on-surface-variant', render: (row) => row.phone || '—' },
    { key: 'orderCount', label: 'Orders', cellClassName: 'tabular-nums', render: (row) => formatNumber(row.orderCount || 0) },
    { key: 'totalSpent', label: 'Total Spending', align: 'right', cellClassName: 'tabular-nums', render: (row) => formatCurrency(row.totalSpent || 0, currencyCode) },
    { key: 'outstandingBalance', label: 'Balance', align: 'right', cellClassName: 'tabular-nums font-medium', render: (row) => formatCurrency(row.outstandingBalance || 0, currencyCode) },
    { key: 'status', label: 'Status', render: (row) => {
      if (row.status === 'inactive') return <StatusBadge status="inactive" />;
      if (Number(row.outstandingBalance || 0) > 0) return <StatusBadge status="overdue" label="Balance Due" />;
      return <StatusBadge status="active" />;
    } },
    { key: 'actions', label: 'Actions', align: 'right', render: (row) => (
      <div className="inline-flex items-center gap-3">
        <Link to={`/customers/${row.id}`} className="font-label text-label-sm text-primary hover:underline">View</Link>
        {canUpdate && <Link to={`/customers/${row.id}/edit`} className="font-label text-label-sm text-on-surface-variant hover:text-on-surface">Edit</Link>}
        {canDelete && <button type="button" onClick={() => { setArchiveError(null); setArchiveTarget(row); }}
          className="font-label text-label-sm text-danger hover:underline">Archive</button>}
      </div>
    ) },
  ];

  const startCount = pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const endCount = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Customer Directory" subtitle={`Manage ${formatNumber(pagination.total)} customer accounts and balances.`}
        actions={canCreate && (
          <Link to="/customers/new" className="inline-flex items-center justify-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">person_add</span>
            <span>Add New Customer</span>
          </Link>
        )}
      />
      {banner && <AlertBanner variant={banner.variant} message={banner.message} />}
      {error && <AlertBanner variant="error" message={error} />}
      <FilterBar searchValue={searchInput} onSearchChange={setSearchInput}
        searchPlaceholder="Search name, contact, email, or phone..." searchAriaLabel="Search customers"
        filters={
          <>
            <select aria-label="Filter by status" value={filters.status}
              onChange={(e) => dispatch(setCustomerFilters({ status: e.target.value, page: 1 }))}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md">
              <option value="all">All Statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
            <select aria-label="Sort customers" value={`${filters.sortBy}:${filters.sortOrder}`} onChange={(e) => handleSortChange(e.target.value)}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md">
              <option value="name:asc">Name (A–Z)</option><option value="name:desc">Name (Z–A)</option>
              <option value="email:asc">Email (A–Z)</option><option value="orderCount:desc">Most Orders</option>
              <option value="totalSpent:desc">Highest Spending</option><option value="outstandingBalance:desc">Highest Balance</option>
              <option value="status:asc">Status</option><option value="createdAt:desc">Newest First</option>
            </select>
          </>
        }
        rightSlot={<span className="font-label text-label-sm text-on-surface-variant tabular-nums">Showing {startCount}–{endCount} of {formatNumber(pagination.total)} customers</span>}
      />
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <div className="hidden md:block">
          <DataTable columns={columns} rows={items} loading={loadingList}
            emptyIcon="groups" emptyTitle={debouncedSearch || filters.status !== 'all' ? 'No customers match your filters.' : 'No customers found'}
            emptyDescription="Add a new customer or adjust your search and status filters." />
        </div>
        <div className="md:hidden">
          {loadingList ? (
            <div className="p-5 text-center font-body text-body-md text-on-surface-variant">Loading customers...</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center">
              <span className="material-symbols-outlined text-headline-lg text-on-surface-variant" aria-hidden="true">groups</span>
              <p className="mt-2 font-title text-title-md text-on-surface">
                {debouncedSearch || filters.status !== 'all' ? 'No customers match your filters.' : 'No customers found'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-outline">
              {items.map((row) => (
                <div key={row.id} className="p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/customers/${row.id}`} className="font-title text-title-md text-on-surface hover:text-primary">
                        {row.name}
                      </Link>
                      <p className="mt-1 text-on-surface-variant font-body text-body-sm break-words">{row.email || row.phone || 'No contact details'}</p>
                    </div>
                    {row.status === 'inactive'
                      ? <StatusBadge status="inactive" />
                      : Number(row.outstandingBalance || 0) > 0
                        ? <StatusBadge status="overdue" label="Balance Due" />
                        : <StatusBadge status="active" />}
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div><span className="block font-label text-label-sm text-on-surface-variant">Orders</span><span className="tabular-nums">{formatNumber(row.orderCount || 0)}</span></div>
                    <div><span className="block font-label text-label-sm text-on-surface-variant">Spent</span><span className="tabular-nums">{formatCurrency(row.totalSpent || 0, currencyCode)}</span></div>
                    <div><span className="block font-label text-label-sm text-on-surface-variant">Balance</span><span className="tabular-nums font-medium">{formatCurrency(row.outstandingBalance || 0, currencyCode)}</span></div>
                  </div>
                  <div className="flex items-center gap-4">
                    <Link to={`/customers/${row.id}`} className="font-label text-label-sm text-primary">View</Link>
                    {canUpdate && <Link to={`/customers/${row.id}/edit`} className="font-label text-label-sm text-on-surface-variant">Edit</Link>}
                    {canDelete && <button type="button" onClick={() => { setArchiveError(null); setArchiveTarget(row); }} className="font-label text-label-sm text-danger">Archive</button>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limit={pagination.limit}
          onPageChange={(page) => dispatch(setCustomerFilters({ page }))} itemLabel="customers" />
      </section>
      <ConfirmDialog isOpen={Boolean(archiveTarget)} onClose={() => { setArchiveTarget(null); setArchiveError(null); }}
        onConfirm={handleConfirmArchive} title="Archive Customer"
        message={archiveTarget ? `Archive "${archiveTarget.name}"? Historical sales and payments will be preserved.` : ''}
        confirmLabel="Archive Customer" loading={deleting} error={archiveError} />
    </div>
  );
}
