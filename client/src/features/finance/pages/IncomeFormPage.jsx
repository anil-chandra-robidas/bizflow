import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import { clearFinanceIdempotencyKeys, createIncomeRequest } from '../services/financeApi.js';

export default function IncomeFormPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    category: '', title: '', sourceName: '', amount: '', incomeDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'bank_transfer', referenceNumber: '', status: 'received', notes: '',
  });
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
        sourceName: form.sourceName.trim() || null,
        referenceNumber: form.referenceNumber.trim() || null,
        notes: form.notes.trim() || null,
      };
      const income = await createIncomeRequest(payload);
      clearFinanceIdempotencyKeys('income');
      navigate(`/finance/income/${income.id}`, { replace: true });
    } catch (caught) {
      setError(caught.response?.data?.message || 'Failed to record income.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <PageHeader title="Record Income" subtitle="Create a standalone manual income entry. Sales-managed receipts cannot be edited here." actions={<button type="button" onClick={() => navigate('/finance/income')} className="rounded border border-outline px-4 py-2.5">Cancel</button>} />
      {error && <AlertBanner variant="error" message={error} />}
      <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-container border border-outline rounded-md p-6">
        <FormField label="Category" htmlFor="category"><input id="category" required value={form.category} onChange={(e) => update('category', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Title" htmlFor="title"><input id="title" required value={form.title} onChange={(e) => update('title', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Source Name" htmlFor="sourceName"><input id="sourceName" value={form.sourceName} onChange={(e) => update('sourceName', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Amount" htmlFor="amount"><input id="amount" required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => update('amount', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Income Date" htmlFor="incomeDate"><input id="incomeDate" required type="date" value={form.incomeDate} onChange={(e) => update('incomeDate', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Payment Method" htmlFor="paymentMethod"><select id="paymentMethod" value={form.paymentMethod} onChange={(e) => update('paymentMethod', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2">{['cash','card','bank_transfer','check','online'].map((value) => <option key={value} value={value}>{value}</option>)}</select></FormField>
        <FormField label="Reference Number" htmlFor="referenceNumber"><input id="referenceNumber" value={form.referenceNumber} onChange={(e) => update('referenceNumber', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></FormField>
        <FormField label="Status" htmlFor="status"><select id="status" value={form.status} onChange={(e) => update('status', e.target.value)} className="rounded border border-outline bg-surface px-3 py-2"><option value="received">Received</option><option value="pending">Pending</option><option value="cancelled">Cancelled</option></select></FormField>
        <FormField label="Notes" htmlFor="notes" action={null}><textarea id="notes" value={form.notes} onChange={(e) => update('notes', e.target.value)} className="md:col-span-2 rounded border border-outline bg-surface px-3 py-2 min-h-24" /></FormField>
        <div className="md:col-span-2 flex justify-end"><Button type="submit" loading={saving} icon="save">Record Income</Button></div>
      </form>
    </div>
  );
}
