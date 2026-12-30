import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate } from '../../../utils/formatters.js';
import { fetchExpenseByIdThunk, selectFinanceState } from '../store/financeSlice.js';

export default function ExpenseDetailPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { company } = useAuth();
  const { selectedExpense, loadingDetail, error } = useSelector(selectFinanceState);
  useEffect(() => { dispatch(fetchExpenseByIdThunk(id)); }, [dispatch, id]);
  const currency = company?.currencyCode || 'USD';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Expense Details" subtitle={selectedExpense?.expenseNumber || `Expense #${id}`} actions={<Link to="/finance/expenses" className="rounded border border-outline px-4 py-2.5">Back to Register</Link>} />
      {error && <AlertBanner variant="error" message={error} />}
      {loadingDetail && <p className="text-on-surface-variant">Loading expense...</p>}
      {selectedExpense && (
        <section className="bg-surface-container border border-outline rounded-md p-6 grid grid-cols-1 md:grid-cols-2 gap-5">
          <div><span className="block text-label-sm text-on-surface-variant">Title</span><strong>{selectedExpense.title}</strong></div>
          <div><span className="block text-label-sm text-on-surface-variant">Amount</span><strong className="tabular-nums">{formatCurrency(selectedExpense.amount, currency)}</strong></div>
          <div><span className="block text-label-sm text-on-surface-variant">Category</span>{selectedExpense.category}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Expense Date</span>{formatDate(selectedExpense.expenseDate)}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Payment Method</span>{selectedExpense.paymentMethod}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Status</span><StatusBadge status={selectedExpense.status} /></div>
          <div><span className="block text-label-sm text-on-surface-variant">Source</span>{selectedExpense.sourceType}</div>
          <div><span className="block text-label-sm text-on-surface-variant">Reference</span>{selectedExpense.referenceNumber || '—'}</div>
          <div className="md:col-span-2"><span className="block text-label-sm text-on-surface-variant">Notes</span>{selectedExpense.notes || '—'}</div>
        </section>
      )}
    </div>
  );
}
