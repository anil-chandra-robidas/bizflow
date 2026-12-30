import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import { clearSelectedSale, fetchSaleInvoiceThunk, selectSalesState } from '../store/salesSlice.js';

export default function InvoicePreviewPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { company } = useAuth();
  const { selectedSale, loadingDetail, error } = useSelector(selectSalesState);
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    dispatch(fetchSaleInvoiceThunk(id));
    return () => dispatch(clearSelectedSale());
  }, [dispatch, id]);

  if (loadingDetail) return <LoadingSpinner label="Loading invoice..." />;
  if (error && !selectedSale) return <div className="flex flex-col gap-4"><AlertBanner variant="error" message={error} /><Link to={`/sales/${id}`} className="text-primary">← Back to Sale Details</Link></div>;
  if (!selectedSale) return null;

  return (
    <div className="flex flex-col gap-6 print:block">
      <div className="print:hidden flex items-center justify-between">
        <Link to={`/sales/${id}`} className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-on-surface">← Sale Details</Link>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5"><span className="material-symbols-outlined text-title-md" aria-hidden="true">print</span>Print Invoice</button>
      </div>
      {error && <AlertBanner variant="error" message={error} />}
      <article className="w-full max-w-4xl mx-auto bg-surface-container border border-outline rounded-md p-8 shadow-sm flex flex-col gap-8 print:border-0 print:shadow-none print:p-0">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-outline">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded bg-primary text-on-primary flex items-center justify-center"><span className="material-symbols-outlined text-title-lg" aria-hidden="true">hub</span></span>
            <div><h1 className="font-headline text-headline-md">{company?.name || 'BizFlow'}</h1><p className="text-on-surface-variant">{company?.address || ''}</p></div>
          </div>
          <div className="sm:text-right"><div className="font-label text-label-sm text-on-surface-variant uppercase">Invoice</div><div className="font-mono text-title-lg">{selectedSale.invoiceNumber}</div><div className="mt-1"><StatusBadge status={selectedSale.paymentStatus} /></div></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div><div className="font-label text-label-sm text-on-surface-variant uppercase mb-1">Bill To</div><div className="font-title text-title-md">{selectedSale.customerName}</div><div className="text-on-surface-variant">{selectedSale.customerBillingAddress || '—'}</div><div className="text-on-surface-variant">{selectedSale.customerEmail || ''}</div></div>
          <div className="sm:text-right flex flex-col gap-1"><div className="text-on-surface-variant">Issue Date: <span className="text-on-surface">{formatDate(selectedSale.saleDate)}</span></div><div className="text-on-surface-variant">Due Date: <span className="text-on-surface">{selectedSale.dueDate ? formatDate(selectedSale.dueDate) : 'Due on receipt'}</span></div></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="bg-surface-container-low border-y border-outline"><tr>{['Description', 'Qty', 'Unit Price', 'Amount'].map((label) => <th key={label} className={`px-4 py-3 font-label text-label-sm uppercase ${label === 'Amount' ? 'text-right' : ''}`}>{label}</th>)}</tr></thead>
            <tbody className="divide-y divide-outline">{(selectedSale.items || []).map((item) => (
              <tr key={item.id || item.productId}><td className="px-4 py-3.5">{item.productName}<div className="font-mono text-mono-sm text-on-surface-variant">{item.sku}</div></td><td className="px-4 py-3.5 tabular-nums">{item.quantity}</td><td className="px-4 py-3.5 tabular-nums">{formatCurrency(item.unitPrice, currencyCode)}</td><td className="px-4 py-3.5 text-right tabular-nums">{formatCurrency(item.lineTotal, currencyCode)}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <div className="flex justify-end pt-4 border-t border-outline">
          <div className="w-full max-w-xs flex flex-col gap-2">
            <div className="flex justify-between text-on-surface-variant"><span>Subtotal</span><span className="text-on-surface tabular-nums">{formatCurrency(selectedSale.subtotal, currencyCode)}</span></div>
            <div className="flex justify-between text-on-surface-variant"><span>Discount</span><span className="text-on-surface tabular-nums">{formatCurrency(selectedSale.discountAmount, currencyCode)}</span></div>
            <div className="flex justify-between text-on-surface-variant"><span>Tax ({selectedSale.taxRate}%)</span><span className="text-on-surface tabular-nums">{formatCurrency(selectedSale.taxAmount, currencyCode)}</span></div>
            <div className="flex justify-between pt-2 border-t border-outline font-title text-title-lg"><span>Grand Total</span><span className="tabular-nums">{formatCurrency(selectedSale.grandTotal, currencyCode)}</span></div>
            <div className="flex justify-between text-on-surface-variant"><span>Total Paid</span><span className="text-on-surface tabular-nums">{formatCurrency(selectedSale.paidAmount, currencyCode)}</span></div>
          </div>
        </div>
      </article>
    </div>
  );
}
