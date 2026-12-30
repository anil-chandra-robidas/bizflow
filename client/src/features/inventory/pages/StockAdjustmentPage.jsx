import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatNumber } from '../../../utils/formatters.js';
import { fetchNotificationsThunk } from '../../dashboard/store/dashboardSlice.js';
import { fetchProductByIdRequest } from '../../products/services/productsApi.js';
import { fetchInventoryOverviewRequest } from '../services/inventoryApi.js';
import {
  createStockAdjustmentThunk,
  selectInventoryState,
} from '../store/inventorySlice.js';

const WAREHOUSE_OPTIONS = [
  'Main Warehouse',
  'Main Distribution Center',
  'East Wing Storage',
];

export default function StockAdjustmentPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { company } = useAuth();
  const { adjusting } = useSelector(selectInventoryState);

  const preselectedProductId = searchParams.get('productId') || '';

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [adjustmentType, setAdjustmentType] = useState('adjustment_in');
  const [warehouseLocation, setWarehouseLocation] = useState('Main Warehouse');
  const [productId, setProductId] = useState(preselectedProductId);
  const [quantity, setQuantity] = useState('1');
  const [countedQuantity, setCountedQuantity] = useState('0');
  const [adjustmentDate, setAdjustmentDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [successInfo, setSuccessInfo] = useState(null);

  useEffect(() => {
    let active = true;
    if (!company?.id) return undefined;
    setLoadingProducts(true);
    setLoadError(null);

    fetchInventoryOverviewRequest({ limit: 100, sortBy: 'name', sortOrder: 'asc' })
      .then(async (data) => {
        if (!active) return;
        let list = data.items || [];
        if (
          preselectedProductId &&
          !list.some((p) => String(p.id) === String(preselectedProductId))
        ) {
          try {
            const detail = await fetchProductByIdRequest(preselectedProductId);
            if (active && detail?.product) {
              list = [detail.product, ...list];
            }
          } catch {
            // Ignore missing preselected product; dropdown falls back to first available item
          }
        }
        if (!active) return;
        setProducts(list);
        if (list.length > 0) {
          const matched = list.find((p) => String(p.id) === String(preselectedProductId));
          const initial = matched || list[0];
          setProductId(String(initial.id));
          setCountedQuantity(String(initial.stockQuantity));
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.response?.data?.message || 'Failed to load products for adjustment.');
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });

    return () => {
      active = false;
    };
  }, [company?.id, preselectedProductId]);

  const selectedProduct = products.find((p) => String(p.id) === String(productId)) || null;
  const currentStock = selectedProduct ? Number(selectedProduct.stockQuantity) : 0;

  let projectedStock = currentStock;
  if (selectedProduct) {
    if (adjustmentType === 'cycle_count') {
      projectedStock = Number(countedQuantity || 0);
    } else if (adjustmentType === 'adjustment_in') {
      projectedStock = currentStock + Number(quantity || 0);
    } else {
      projectedStock = currentStock - Number(quantity || 0);
    }
  }

  const wouldBeNegative = projectedStock < 0;

  function validate() {
    const errors = {};
    if (!productId) {
      errors.productId = 'Please select a product.';
    }

    if (adjustmentType === 'cycle_count') {
      const counted = Number(countedQuantity);
      if (countedQuantity === '' || !Number.isInteger(counted) || counted < 0) {
        errors.countedQuantity = 'Counted stock must be a non-negative integer.';
      } else if (counted === currentStock) {
        errors.countedQuantity = 'Counted stock matches current balance; no adjustment needed.';
      }
    } else {
      const qty = Number(quantity);
      if (quantity === '' || !Number.isInteger(qty) || qty <= 0) {
        errors.quantity = 'Quantity must be a positive integer greater than 0.';
      } else if (wouldBeNegative) {
        errors.quantity = `Cannot deduct ${qty} units; only ${currentStock} available.`;
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);
    setSuccessInfo(null);
    if (!validate()) return;

    const payload = {
      productId: Number(productId),
      adjustmentType,
      warehouseLocation,
      notes: notes.trim() || undefined,
    };

    if (adjustmentType === 'cycle_count') {
      payload.countedQuantity = Number(countedQuantity);
    } else {
      payload.quantity = Number(quantity);
    }

    const action = await dispatch(createStockAdjustmentThunk(payload));
    if (createStockAdjustmentThunk.fulfilled.match(action)) {
      const updated = action.payload.product;
      const txn = action.payload.transaction;
      setProducts((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? { ...item, stockQuantity: updated.stockQuantity, stockStatus: updated.stockStatus }
            : item,
        ),
      );
      setSuccessInfo(
        `Adjusted ${updated.name} (${updated.sku}) from ${txn.quantityBefore} to ${txn.quantityAfter} (${txn.referenceCode}).`,
      );
      setNotes('');
      dispatch(fetchNotificationsThunk());
    } else {
      setSubmitError(action.payload || 'Failed to record stock adjustment.');
    }
  }

  if (loadingProducts) {
    return <LoadingSpinner label="Loading warehouse inventory..." />;
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <PageHeader
        title="Stock Adjustment"
        subtitle="Record manual stock-in, damaged stock-out, or physical warehouse audit corrections."
        actions={
          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low"
          >
            Back to Inventory
          </Link>
        }
      />

      {loadError && <AlertBanner variant="error" message={loadError} />}
      {submitError && <AlertBanner variant="error" message={submitError} />}
      {successInfo && (
        <AlertBanner
          variant="success"
          message={successInfo}
        />
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-5"
        noValidate
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Adjustment Type" htmlFor="adj-type">
            <select
              id="adj-type"
              value={adjustmentType}
              onChange={(e) => {
                setAdjustmentType(e.target.value);
                setFieldErrors({});
              }}
              className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="adjustment_in">Stock In (Addition)</option>
              <option value="adjustment_out">Stock Out (Deduction)</option>
              <option value="damage_out">Damaged / Write-Off</option>
              <option value="cycle_count">Cycle Count Audit</option>
            </select>
          </FormField>

          <FormField label="Warehouse Location" htmlFor="adj-warehouse">
            <select
              id="adj-warehouse"
              value={warehouseLocation}
              onChange={(e) => setWarehouseLocation(e.target.value)}
              className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              {WAREHOUSE_OPTIONS.map((wh) => (
                <option key={wh} value={wh}>
                  {wh}
                </option>
              ))}
            </select>
          </FormField>

          <div className="sm:col-span-2">
            <FormField
              label="Select Product"
              htmlFor="adj-product"
              error={fieldErrors.productId}
            >
              <select
                id="adj-product"
                value={productId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setProductId(nextId);
                  const matched = products.find((p) => String(p.id) === nextId);
                  if (matched) {
                    setCountedQuantity(String(matched.stockQuantity));
                  }
                  setFieldErrors({});
                }}
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {products.length === 0 ? (
                  <option value="">No active products available</option>
                ) : (
                  products.map((prod) => (
                    <option key={prod.id} value={String(prod.id)}>
                      {prod.name} ({prod.sku}) — Current: {formatNumber(prod.stockQuantity)}{' '}
                      {prod.unit}
                    </option>
                  ))
                )}
              </select>
            </FormField>
          </div>

          {adjustmentType === 'cycle_count' ? (
            <FormField
              label="Counted Physical Quantity"
              htmlFor="adj-counted"
              error={fieldErrors.countedQuantity}
            >
              <input
                id="adj-counted"
                type="number"
                min="0"
                step="1"
                value={countedQuantity}
                onChange={(e) => setCountedQuantity(e.target.value)}
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>
          ) : (
            <FormField
              label="Quantity"
              htmlFor="adj-quantity"
              error={fieldErrors.quantity}
            >
              <input
                id="adj-quantity"
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>
          )}

          <FormField label="Adjustment Date" htmlFor="adj-date">
            <input
              id="adj-date"
              type="date"
              value={adjustmentDate}
              onChange={(e) => setAdjustmentDate(e.target.value)}
              className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </FormField>

          {selectedProduct && (
            <div className="sm:col-span-2 rounded border border-outline bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="font-body text-body-md text-on-surface-variant">
                Stock Balance Impact:{' '}
                <span className="font-semibold text-on-surface tabular-nums">
                  {formatNumber(currentStock)} {selectedProduct.unit}
                </span>{' '}
                →{' '}
                <span
                  className={`font-semibold tabular-nums ${
                    wouldBeNegative
                      ? 'text-danger'
                      : projectedStock > currentStock
                        ? 'text-success-text'
                        : 'text-on-surface'
                  }`}
                >
                  {formatNumber(projectedStock)} {selectedProduct.unit}
                </span>
              </div>
              {wouldBeNegative && (
                <span className="font-label text-label-sm text-danger">
                  Negative stock is not allowed
                </span>
              )}
            </div>
          )}

          <div className="sm:col-span-2">
            <FormField label="Reason / Audit Note" htmlFor="adj-notes">
              <textarea
                id="adj-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Received emergency restock shipment or damaged packaging write-off..."
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>
          </div>
        </div>

        <div className="pt-4 border-t border-outline flex justify-end gap-3">
          <Button
            variant="secondary"
            onClick={() => navigate('/inventory')}
            disabled={adjusting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            loading={adjusting}
            disabled={!selectedProduct || wouldBeNegative}
          >
            Save Adjustment
          </Button>
        </div>
      </form>
    </div>
  );
}
