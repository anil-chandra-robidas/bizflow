import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import { fetchIncomeByIdThunk, selectFinanceState } from '../store/financeSlice.js';

export default function IncomeDetailPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { company } = useAuth();
  const { selectedIncome, loadingDetail, error } = useSelector(selectFinanceState);
  useEffect(() => { dispatch(fetchIncomeByIdThunk(id)); }, [dispatch, id]);
  const currency = company?.currencyCode || 'USD';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Income Details" subtitle={selectedIncome?.incomeNumber || `Income #${id}`} actions={<Link to="/finance/income" className="rounded border border-outline px-4 py-2.5">Back to Register</Link>} />
      {error && <AlertBanner variant="error" message={error} />}
      {loadingDetail && <p className="text-on-surface-variant">Loading income...</p>}
      {selectedIncome && (
        <section className="bg-surface-container border border-outline rounded-md p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div><span className="block text-label-sm text-on-surface-variant">Title</span><strong>{selectedIncome.title}</strong></div>
          <div><span className="block text-label-sm text-on-surface-variant">Amount</span><strong className="tabular-nums">{formatCurrency(selectedIncome.amount, currency)}</strong></div>
          <div><span className="block text-label-sm text-on-surface-variant">Category</span>{selectedIncome.category}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Income Date</span>{formatDate(selectedIncome.incomeDate)}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Payment Method</span>{selectedIncome.paymentMethod}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Status</span><StatusBadge status={selectedIncome.status} /></div>
          <div><span className="block text-label-sm text-on-surface-variant">Source</span>{selectedIncome.sourceType}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Reference</span>{selectedIncome.referenceNumber || '—'}</div>
          <div className="md:col-span-2"><span className="block text-label-sm text-on-surface-variant">Notes</span>{selectedIncome.notes || '—'}</div>
        </section>
      )}
    </div>
  );
}
