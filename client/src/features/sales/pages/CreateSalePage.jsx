import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { fetchCustomersRequest } from '../../customers/services/customersApi.js';
import { fetchProductsRequest } from '../../products/services/productsApi.js';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency } from '../../../utils/formatters.js';
import { createSaleThunk, selectSalesState } from '../store/salesSlice.js';

export default function CreateSalePage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { company } = useAuth();
  const { saving, error } = useSelector(selectSalesState);
  const currencyCode = company?.currencyCode || 'USD';
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loadingChoices, setLoadingChoices] = useState(true);
  const [customerId, setCustomerId] = useState('');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentTerms, setPaymentTerms] = useState('due_on_receipt');
  const [taxRate, setTaxRate] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ productId: '', quantity: 1, discountAmount: 0 }]);
  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchCustomersRequest({ status: 'active', limit: 100 }),
      fetchProductsRequest({ status: 'active', stockStatus: 'in_stock', limit: 100 }),
    ]).then(([customerData, productData]) => {
      if (!active) return;
      setCustomers(customerData.customers || []);
      setProducts(productData.products || []);
    }).catch(() => {
      if (active) setValidationError('Failed to load customers or products.');
    }).finally(() => { if (active) setLoadingChoices(false); });
    return () => { active = false; };
  }, []);

  const preview = useMemo(() => {
    let subtotal = 0;
    let units = 0;
    for (const item of items) {
      const product = products.find((candidate) => String(candidate.id) === String(item.productId));
      if (!product) continue;
      const quantity = Number(item.quantity) || 0;
      const line = Math.max(0, (Number(product.sellingPrice) || 0) * quantity - (Number(item.discountAmount) || 0));
      subtotal += line;
      units += quantity;
    }
    const saleDiscount = Math.max(0, Number(discountAmount) || 0);
    const taxable = Math.max(0, subtotal - saleDiscount);
    const tax = taxable * (Math.max(0, Number(taxRate) || 0) / 100);
    return { subtotal, units, tax, total: taxable + tax };
  }, [items, products, discountAmount, taxRate]);

  function updateItem(index, field, value) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }

  function addItem() {
    setItems((current) => [...current, { productId: '', quantity: 1, discountAmount: 0 }]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setValidationError(null);
    if (!customerId) return setValidationError('Select a customer.');
    if (items.some((item) => !item.productId || Number(item.quantity) < 1)) {
      return setValidationError('Select a product and enter a valid quantity for every line.');
    }
    const action = await dispatch(createSaleThunk({
      customerId: Number(customerId),
      saleDate,
      paymentTerms,
      discountAmount: Number(discountAmount),
      taxRate: Number(taxRate),
      paidAmount: Number(paidAmount),
      paymentMethod,
      notes: notes.trim() || null,
      orderStatus: 'completed',
      items: items.map((item) => ({
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        discountAmount: Number(item.discountAmount || 0),
      })),
    }));
    if (createSaleThunk.fulfilled.match(action)) {
      navigate(`/sales/${action.payload.sale.id}`, { replace: true });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Create New Sale" subtitle="Create an invoice and allocate warehouse stock."
        actions={<Link to="/sales/list" className="rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low">Cancel</Link>}
      />
      {validationError && <AlertBanner variant="error" message={validationError} />}
      {error && <AlertBanner variant="error" message={error} />}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 flex flex-col gap-6">
          <section className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-5">
            <h2 className="font-title text-title-lg text-on-surface">Order &amp; Customer Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm">Customer Account</span>
                <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2">
                  <option value="">Select customer</option>
                  {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm">Invoice Date</span>
                <input type="date" value={saleDate} onChange={(e) => setSaleDate(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-sm">Payment Terms</span>
                <select value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2">
                  <option value="due_on_receipt">Due on Receipt</option><option value="net_15">Net 15</option><option value="net_30">Net 30</option>
                </select>
              </label>
            </div>
          </section>
          <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-outline flex items-center justify-between">
              <h2 className="font-title text-title-lg">Line Items</h2>
              <button type="button" onClick={addItem} className="inline-flex items-center gap-1.5 rounded bg-primary-soft text-on-primary-soft px-3 py-1.5"><span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>Add Item</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead className="bg-surface-container-low border-b border-outline">
                  <tr>{['Product', 'Stock', 'Unit Price', 'Qty', 'Line Discount', 'Line Total', ''].map((label) => <th key={label} className="px-4 py-3 font-label text-label-sm uppercase">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {items.map((item, index) => {
                    const product = products.find((candidate) => String(candidate.id) === String(item.productId));
                    const line = product ? Math.max(0, Number(product.sellingPrice) * (Number(item.quantity) || 0) - (Number(item.discountAmount) || 0)) : 0;
                    return (
                      <tr key={index}>
                        <td className="px-4 py-3.5">
                          <select value={item.productId} onChange={(e) => updateItem(index, 'productId', e.target.value)} className="w-56 rounded border border-outline bg-surface px-2.5 py-1.5">
                            <option value="">Select product</option>
                            {products.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3.5 tabular-nums">{product ? product.stockQuantity : '—'}</td>
                        <td className="px-4 py-3.5 tabular-nums">{product ? formatCurrency(product.sellingPrice, currencyCode) : '—'}</td>
                        <td className="px-4 py-3.5"><input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, 'quantity', e.target.value)} className="w-20 rounded border border-outline bg-surface px-2.5 py-1.5" /></td>
                        <td className="px-4 py-3.5"><input type="number" min="0" step="0.01" value={item.discountAmount} onChange={(e) => updateItem(index, 'discountAmount', e.target.value)} className="w-24 rounded border border-outline bg-surface px-2.5 py-1.5 tabular-nums" /></td>
                        <td className="px-4 py-3.5 font-title text-title-md tabular-nums">{formatCurrency(line, currencyCode)}</td>
                        <td className="px-4 py-3.5">{items.length > 1 && <button type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="text-danger" aria-label="Remove line item">×</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <aside className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-5 sticky top-24">
          <h2 className="font-title text-title-lg">Order Summary</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5"><span className="font-label text-label-sm">Discount</span><input type="number" min="0" step="0.01" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></label>
            <label className="flex flex-col gap-1.5"><span className="font-label text-label-sm">Tax %</span><input type="number" min="0" max="100" step="0.01" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></label>
          </div>
          <div className="flex flex-col gap-3 pb-4 border-b border-outline">
            <div className="flex justify-between"><span className="text-on-surface-variant">Subtotal ({preview.units} units)</span><span className="tabular-nums">{formatCurrency(preview.subtotal, currencyCode)}</span></div>
            <div className="flex justify-between"><span className="text-on-surface-variant">Sale Discount</span><span className="text-success-text tabular-nums">-{formatCurrency(discountAmount || 0, currencyCode)}</span></div>
            <div className="flex justify-between"><span className="text-on-surface-variant">Estimated Tax ({taxRate || 0}%)</span><span className="tabular-nums">{formatCurrency(preview.tax, currencyCode)}</span></div>
          </div>
          <div className="flex justify-between"><span className="font-title text-title-md">Grand Total</span><span className="font-headline text-headline-md tabular-nums">{formatCurrency(preview.total, currencyCode)}</span></div>
          <label className="flex flex-col gap-1.5"><span className="font-label text-label-sm">Initial Payment</span><input type="number" min="0" step="0.01" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></label>
          <label className="flex flex-col gap-1.5"><span className="font-label text-label-sm">Payment Method</span><select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2"><option value="bank_transfer">Bank Transfer</option><option value="card">Card</option><option value="cash">Cash</option><option value="check">Check</option><option value="online">Online</option></select></label>
          <label className="flex flex-col gap-1.5"><span className="font-label text-label-sm">Notes</span><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2" /></label>
          <Button type="submit" loading={saving || loadingChoices} icon="check_circle" className="w-full">Save &amp; Issue Invoice</Button>
        </aside>
      </form>
    </div>
  );
}
