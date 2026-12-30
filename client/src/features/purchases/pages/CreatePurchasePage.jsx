import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency } from '../../../utils/formatters.js';
import { fetchProductsRequest } from '../../products/services/productsApi.js';
import { fetchSuppliersRequest } from '../../suppliers/services/suppliersApi.js';
import { createPurchaseRequest } from '../services/purchasesApi.js';

export default function CreatePurchasePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { company } = useAuth();
  const currencyCode = company?.currencyCode || 'USD';
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [supplierId, setSupplierId] = useState(params.get('supplierId') || '');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = useState('');
  const [warehouse, setWarehouse] = useState('Main Warehouse');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ productId: '', quantity: 1 }]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      fetchSuppliersRequest({ status: 'active', limit: 100 }),
      fetchProductsRequest({ status: 'active', limit: 100 }),
    ]).then(([supplierData, productData]) => {
      setSuppliers(supplierData.suppliers || []);
      setProducts(productData.products || []);
    }).catch(() => setError('Failed to load suppliers or products.'));
  }, []);

  const preview = useMemo(() => {
    let subtotal = 0;
    let units = 0;
    items.forEach((item) => {
      const product = products.find((candidate) => String(candidate.id) === String(item.productId));
      if (product) {
        const quantity = Number(item.quantity) || 0;
        subtotal += Number(product.purchasePrice || 0) * quantity;
        units += quantity;
      }
    });
    const purchaseDiscount = Math.max(0, Number(discount) || 0);
    const purchaseTax = 0;
    return {
      subtotal,
      units,
      total: Math.max(0, subtotal - purchaseDiscount) + purchaseTax,
    };
  }, [items, products, discount]);

  function updateItem(index, field, value) {
    setItems((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item));
  }

  async function submit(event) {
    event.preventDefault();
    setError(null);
    if (!supplierId || items.some((item) => !item.productId || Number(item.quantity) < 1)) {
      setError('Select a supplier and valid product quantities.');
      return;
    }
    setSaving(true);
    try {
      const result = await createPurchaseRequest({
        supplierId: Number(supplierId),
        orderDate,
        expectedDate: expectedDate || null,
        warehouseLocation: warehouse,
        discountAmount: Number(discount),
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: Number(item.productId),
          quantity: Number(item.quantity),
        })),
      });
      navigate(`/purchases/${result.purchase.id}`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to create purchase.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Create Purchase Order"
        subtitle="Server-calculated totals use the current product purchase price."
        actions={<Link to="/purchases/list" className="rounded border border-outline px-4 py-2.5">Cancel</Link>}
      />
      {error && <AlertBanner variant="error" message={error} />}
      <form onSubmit={submit} className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 flex flex-col gap-6">
          <div className="bg-surface-container border border-outline rounded-md p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1">
              <span>Supplier</span>
              <select value={supplierId} onChange={(event) => setSupplierId(event.target.value)} className="rounded border border-outline px-3 py-2">
                <option value="">Select supplier</option>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.companyName}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span>Warehouse</span>
              <input value={warehouse} onChange={(event) => setWarehouse(event.target.value)} className="rounded border border-outline px-3 py-2" />
            </label>
            <label className="flex flex-col gap-1">
              <span>Order Date</span>
              <input type="date" value={orderDate} onChange={(event) => setOrderDate(event.target.value)} className="rounded border border-outline px-3 py-2" />
            </label>
            <label className="flex flex-col gap-1">
              <span>Expected Date</span>
              <input type="date" value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} className="rounded border border-outline px-3 py-2" />
            </label>
          </div>
          <div className="bg-surface-container border border-outline rounded-md overflow-hidden">
            <div className="px-5 py-4 border-b border-outline flex justify-between">
              <h2 className="font-title text-title-lg">Line Items</h2>
              <button type="button" onClick={() => setItems((current) => [...current, { productId: '', quantity: 1 }])} className="text-primary">Add Item</button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px]">
                <thead>
                  <tr>{['Product', 'Purchase Cost', 'Quantity', 'Line Total', ''].map((label) => <th key={label} className="px-4 py-3 text-left">{label}</th>)}</tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const product = products.find((candidate) => String(candidate.id) === String(item.productId));
                    const line = product
                      ? Number(product.purchasePrice || 0) * (Number(item.quantity) || 0)
                      : 0;
                    return (
                      <tr key={index}>
                        <td className="px-4 py-3">
                          <select value={item.productId} onChange={(event) => updateItem(index, 'productId', event.target.value)} className="w-56 rounded border border-outline px-2 py-1.5">
                            <option value="">Select product</option>
                            {products.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-3">{product ? formatCurrency(product.purchasePrice, currencyCode) : '—'}</td>
                        <td className="px-4 py-3">
                          <input type="number" min="1" value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} className="w-20 rounded border border-outline px-2 py-1.5" />
                        </td>
                        <td className="px-4 py-3 tabular-nums">{formatCurrency(line, currencyCode)}</td>
                        <td className="px-4 py-3">
                          {items.length > 1 && (
                            <button type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>×</button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        <aside className="bg-surface-container border border-outline rounded-md p-6 h-fit flex flex-col gap-4">
          <h2 className="font-title text-title-lg">Purchase Summary</h2>
          <label className="flex flex-col gap-1">
            <span>Discount</span>
            <input type="number" min="0" step="0.01" value={discount} onChange={(event) => setDiscount(event.target.value)} className="rounded border border-outline px-3 py-2" />
          </label>
          <div className="flex justify-between"><span>Subtotal ({preview.units} units)</span><span>{formatCurrency(preview.subtotal, currencyCode)}</span></div>
          <div className="flex justify-between"><span>Grand Total</span><strong>{formatCurrency(preview.total, currencyCode)}</strong></div>
          <label className="flex flex-col gap-1">
            <span>Notes</span>
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} className="rounded border border-outline px-3 py-2" />
          </label>
          <Button type="submit" loading={saving} icon="check_circle">Create Purchase Order</Button>
        </aside>
      </form>
    </div>
  );
}
