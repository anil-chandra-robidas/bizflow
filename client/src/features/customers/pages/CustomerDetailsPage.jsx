import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import {
  clearSelectedCustomer,
  fetchCustomerDetailThunk,
  selectCustomersState,
} from '../store/customersSlice.js';

export default function CustomerDetailsPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { selectedCustomer, recentSales, loadingDetail, error } =
    useSelector(selectCustomersState);
  const canUpdate = hasPermission('customers:update');
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    dispatch(fetchCustomerDetailThunk(id));
    return () => dispatch(clearSelectedCustomer());
  }, [dispatch, id]);

  if (loadingDetail) return <LoadingSpinner label="Loading customer details..." />;

  if (error && !selectedCustomer) {
    return (
      <div className="flex flex-col gap-4 max-w-6xl">
        <AlertBanner variant="error" message={error} />
        <Link to="/customers" className="font-label text-label-lg text-primary hover:underline">
          ← Back to Customer Directory
        </Link>
      </div>
    );
  }

  if (!selectedCustomer) return null;

  const customerStatus =
    selectedCustomer.status === 'inactive'
      ? 'inactive'
      : Number(selectedCustomer.outstandingBalance || 0) > 0
        ? 'Balance Due'
        : 'active';

  const salesColumns = [
    { key: 'invoiceNumber', label: 'Invoice', cellClassName: 'font-mono text-mono-sm' },
    { key: 'saleDate', label: 'Sale Date', render: (row) => formatDate(row.saleDate) },
    { key: 'grandTotal', label: 'Grand Total', align: 'right', cellClassName: 'tabular-nums', render: (row) => formatCurrency(row.grandTotal, currencyCode) },
    { key: 'paidAmount', label: 'Paid', align: 'right', cellClassName: 'tabular-nums', render: (row) => formatCurrency(row.paidAmount, currencyCode) },
    { key: 'paymentStatus', label: 'Payment Status', render: (row) => <StatusBadge status={row.paymentStatus} /> },
  ];

  const termsLabel = {
    net_30: 'Net 30',
    net_15: 'Net 15',
    due_on_receipt: 'Due on Receipt',
  }[selectedCustomer.paymentTerms] || selectedCustomer.paymentTerms;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={selectedCustomer.name}
        subtitle={`Customer account · ${selectedCustomer.email || 'No email on file'}`}
        badge={typeof customerStatus === 'string' && customerStatus === 'inactive'
          ? <StatusBadge status="inactive" />
          : customerStatus === 'Balance Due'
            ? <StatusBadge status="overdue" label="Balance Due" />
            : <StatusBadge status="active" />}
        actions={
          <>
            <Link to="/customers" className="rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low">
              Back
            </Link>
            {canUpdate && (
              <Link to={`/customers/${id}/edit`} className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover">
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
                Edit Customer
              </Link>
            )}
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          ['Total Orders', selectedCustomer.orderCount || 0, 'receipt_long'],
          ['Total Spending', formatCurrency(selectedCustomer.totalSpent || 0, currencyCode), 'payments'],
          ['Outstanding Balance', formatCurrency(selectedCustomer.outstandingBalance || 0, currencyCode), 'account_balance'],
        ].map(([label, value, icon]) => (
          <div key={label} className="bg-surface-container border border-outline rounded-md p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">{label}</span>
              <span className="material-symbols-outlined text-title-lg text-primary" aria-hidden="true">{icon}</span>
            </div>
            <div className="mt-2 font-headline text-headline-lg text-on-surface tabular-nums">{value}</div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
          <h2 className="font-headline text-title-lg text-on-surface">Customer Information</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            {[
              ['Contact Person', selectedCustomer.contactPerson],
              ['Email', selectedCustomer.email],
              ['Phone', selectedCustomer.phone],
              ['Tax Number', selectedCustomer.taxNumber],
              ['Payment Terms', termsLabel],
              ['Credit Limit', formatCurrency(selectedCustomer.creditLimit || 0, currencyCode)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="font-label text-label-sm text-on-surface-variant">{label}</dt>
                <dd className="mt-1 font-body text-body-md text-on-surface break-words">{value || '—'}</dd>
              </div>
            ))}
          </dl>
          <div className="pt-3 border-t border-outline">
            <span className="font-label text-label-sm text-on-surface-variant">Billing Address</span>
            <p className="mt-1 font-body text-body-md text-on-surface whitespace-pre-line">{selectedCustomer.billingAddress || '—'}</p>
          </div>
          <div>
            <span className="font-label text-label-sm text-on-surface-variant">Shipping Address</span>
            <p className="mt-1 font-body text-body-md text-on-surface whitespace-pre-line">{selectedCustomer.shippingAddress || '—'}</p>
          </div>
          {selectedCustomer.notes && (
            <div className="pt-3 border-t border-outline">
              <span className="font-label text-label-sm text-on-surface-variant">Notes</span>
              <p className="mt-1 font-body text-body-md text-on-surface whitespace-pre-line">{selectedCustomer.notes}</p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-outline">
            <h2 className="font-headline text-title-lg text-on-surface">Invoices &amp; Payment History</h2>
          </div>
          <DataTable columns={salesColumns} rows={recentSales}
            emptyIcon="receipt_long" emptyTitle="No invoices or payments found."
            emptyDescription="Sales invoices for this customer will appear here." />
        </div>
      </section>
    </div>
  );
}
