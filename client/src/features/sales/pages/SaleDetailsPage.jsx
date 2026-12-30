import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import {
  clearSelectedSale,
  fetchSaleDetailThunk,
  recordSalePaymentThunk,
  selectSalesState,
  updateSaleStatusThunk,
} from '../store/salesSlice.js';

export default function SaleDetailsPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { selectedSale, loadingDetail, saving, error } = useSelector(selectSalesState);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentError, setPaymentError] = useState(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    dispatch(fetchSaleDetailThunk(id));
    return () => dispatch(clearSelectedSale());
  }, [dispatch, id]);

  async function submitPayment(event) {
    event.preventDefault();
    setPaymentError(null);
    const action = await dispatch(recordSalePaymentThunk({ id, payload: { amount: Number(paymentAmount), paymentMethod } }));
    if (!recordSalePaymentThunk.fulfilled.match(action)) setPaymentError(action.payload || 'Failed to record payment.');
    else setPaymentAmount('');
  }

  async function cancelSale() {
    await dispatch(updateSaleStatusThunk({ id, orderStatus: 'cancelled' }));
    setCancelOpen(false);
  }

  if (loadingDetail) return <LoadingSpinner label="Loading sale details..." />;
  if (error && !selectedSale) return <div className="flex flex-col gap-4"><AlertBanner variant="error" message={error} /><Link to="/sales/list" className="text-primary">← Back to Sales List</Link></div>;
  if (!selectedSale) return null;

  const terms = { net_30: 'Net 30', net_15: 'Net 15', due_on_receipt: 'Due on Receipt' }[selectedSale.paymentTerms] || selectedSale.paymentTerms;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={selectedSale.invoiceNumber} subtitle={`Customer · ${selectedSale.customerName || 'Unknown'}`}
        badge={<StatusBadge status={selectedSale.paymentStatus} />}
        actions={
          <>
            <Link to="/sales/list" className="rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5">Back</Link>
            <Link to={`/sales/${id}/invoice`} className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5"><span className="material-symbols-outlined text-title-md" aria-hidden="true">print</span>Invoice Preview</Link>
          </>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      {paymentError && <AlertBanner variant="error" message={paymentError} />}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          ['Grand Total', formatCurrency(selectedSale.grandTotal, currencyCode), 'payments'],
          ['Paid Amount', formatCurrency(selectedSale.paidAmount, currencyCode), 'paid'],
          ['Outstanding', formatCurrency(selectedSale.outstandingBalance, currencyCode), 'account_balance'],
        ].map(([label, value, icon]) => (
          <div key={label} className="bg-surface-container border border-outline rounded-md p-5 shadow-sm">
            <div className="flex justify-between"><span className="font-label text-label-sm text-on-surface-variant uppercase">{label}</span><span className="material-symbols-outlined text-primary" aria-hidden="true">{icon}</span></div>
            <div className="mt-2 font-headline text-headline-lg tabular-nums">{value}</div>
          </div>
        ))}
      </section>
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-outline"><h2 className="font-title text-title-lg">Line Items</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[620px]">
              <thead className="bg-surface-container-low border-b border-outline"><tr>{['Description', 'SKU', 'Qty', 'Unit Price', 'Amount'].map((label) => <th key={label} className={`px-4 py-3 font-label text-label-sm uppercase ${label === 'Amount' ? 'text-right' : ''}`}>{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-outline">
                {(selectedSale.items || []).map((item) => (
                  <tr key={item.id || item.productId}>
                    <td className="px-4 py-3.5 font-title text-title-md">{item.productName}</td><td className="px-4 py-3.5 font-mono text-mono-sm">{item.sku}</td>
                    <td className="px-4 py-3.5 tabular-nums">{item.quantity}</td><td className="px-4 py-3.5 tabular-nums">{formatCurrency(item.unitPrice, currencyCode)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{formatCurrency(item.lineTotal, currencyCode)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-3">
            <h2 className="font-title text-title-lg">Sale Information</h2>
            <dl className="grid grid-cols-2 gap-3 text-body-md">
              <div><dt className="text-on-surface-variant">Sale Date</dt><dd>{formatDate(selectedSale.saleDate)}</dd></div>
              <div><dt className="text-on-surface-variant">Due Date</dt><dd>{selectedSale.dueDate ? formatDate(selectedSale.dueDate) : '—'}</dd></div>
              <div><dt className="text-on-surface-variant">Terms</dt><dd>{terms}</dd></div>
              <div><dt className="text-on-surface-variant">Order</dt><dd><StatusBadge status={selectedSale.orderStatus} /></dd></div>
            </dl>
          </div>
          {hasPermission('sales:update') && selectedSale.orderStatus !== 'cancelled' && Number(selectedSale.outstandingBalance) > 0 && (
            <form onSubmit={submitPayment} className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-3">
              <h2 className="font-title text-title-lg">Record Payment</h2>
              <input type="number" min="0.01" step="0.01" max={selectedSale.outstandingBalance} value={paymentAmount} onChange={(e) => setPaymentAmount(e.target.value)} placeholder="Payment amount" className="rounded border border-outline bg-surface px-3 py-2" />
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2"><option value="bank_transfer">Bank Transfer</option><option value="card">Card</option><option value="cash">Cash</option><option value="check">Check</option><option value="online">Online</option></select>
              <Button type="submit" loading={saving} icon="payments">Record Payment</Button>
            </form>
          )}
          {hasPermission('sales:delete') && selectedSale.orderStatus !== 'cancelled' && (
            <button type="button" onClick={() => setCancelOpen(true)} className="rounded border border-danger/40 text-danger px-4 py-2.5">Cancel Sale &amp; Restore Stock</button>
          )}
        </aside>
      </section>
      <ConfirmDialog isOpen={cancelOpen} onClose={() => setCancelOpen(false)} onConfirm={cancelSale} title="Cancel Sale" message="Cancel this sale and restore all sold quantities to inventory?" confirmLabel="Cancel Sale" />
    </div>
  );
}
