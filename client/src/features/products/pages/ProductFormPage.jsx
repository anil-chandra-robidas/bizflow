import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import FileDropzone from '../../../components/forms/FileDropzone.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { fetchCategoriesRequest } from '../../categories/services/categoriesApi.js';
import {
  clearSelectedProduct,
  createProductThunk,
  deleteProductThunk,
  fetchProductDetailThunk,
  selectProductsState,
  updateProductThunk,
} from '../store/productsSlice.js';

const UNIT_OPTIONS = ['pcs', 'box', 'set', 'roll', 'kg', 'pack', 'unit'];

export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { company, hasPermission } = useAuth();
  const { selectedProduct, loadingDetail, saving, deleting, error } =
    useSelector(selectProductsState);

  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    categoryId: '',
    description: '',
    unit: 'pcs',
    purchasePrice: '',
    sellingPrice: '',
    stockQuantity: '0',
    minStockLevel: '5',
    warehouseLocation: 'Main Warehouse',
    imageUrl: '',
    status: 'active',
  });

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const canDelete = hasPermission('products:delete');
  const canAdjustStock = hasPermission('inventory:adjust');
  const canReadCategories = hasPermission('categories:read');
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    let active = true;
    if (!company?.id || !canReadCategories) return undefined;
    fetchCategoriesRequest({ limit: 200, status: 'all' })
      .then((data) => {
        if (active) setCategories(data.categories || []);
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, [company?.id, canReadCategories]);

  useEffect(() => {
    if (isEdit && id) {
      dispatch(fetchProductDetailThunk(id));
    } else {
      dispatch(clearSelectedProduct());
    }
    return () => {
      dispatch(clearSelectedProduct());
    };
  }, [dispatch, isEdit, id]);

  useEffect(() => {
    if (isEdit && selectedProduct && String(selectedProduct.id) === String(id)) {
      setForm({
        name: selectedProduct.name || '',
        sku: selectedProduct.sku || '',
        categoryId: selectedProduct.categoryId ? String(selectedProduct.categoryId) : '',
        description: selectedProduct.description || '',
        unit: selectedProduct.unit || 'pcs',
        purchasePrice: String(selectedProduct.purchasePrice ?? '0.00'),
        sellingPrice: String(selectedProduct.sellingPrice ?? '0.00'),
        stockQuantity: String(selectedProduct.stockQuantity ?? '0'),
        minStockLevel: String(selectedProduct.minStockLevel ?? '0'),
        warehouseLocation: 'Main Warehouse',
        imageUrl: selectedProduct.imageUrl || '',
        status: selectedProduct.status || 'active',
      });
    }
  }, [isEdit, id, selectedProduct]);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: null }));
    }
  }

  function validate() {
    const errors = {};
    const name = form.name.trim();
    const sku = form.sku.trim().toUpperCase();
    const purchasePrice = Number(form.purchasePrice);
    const sellingPrice = Number(form.sellingPrice);
    const minStock = Number(form.minStockLevel);
    const initialStock = Number(form.stockQuantity);

    if (!name) errors.name = 'Product name is required.';
    else if (name.length > 200) errors.name = 'Product name cannot exceed 200 characters.';

    if (!sku) errors.sku = 'SKU is required.';
    else if (!/^[A-Za-z0-9._-]+$/.test(sku)) {
      errors.sku = 'SKU may only contain letters, numbers, dots, underscores, and hyphens.';
    }

    if (form.purchasePrice === '' || !Number.isFinite(purchasePrice) || purchasePrice < 0) {
      errors.purchasePrice = 'Enter a valid non-negative purchase price.';
    }

    if (form.sellingPrice === '' || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
      errors.sellingPrice = 'Enter a valid non-negative selling price.';
    }

    if (
      form.minStockLevel === '' ||
      !Number.isInteger(minStock) ||
      minStock < 0
    ) {
      errors.minStockLevel = 'Minimum stock alert must be a non-negative whole number.';
    }

    if (!isEdit) {
      if (
        form.stockQuantity === '' ||
        !Number.isInteger(initialStock) ||
        initialStock < 0
      ) {
        errors.stockQuantity = 'Initial stock must be a non-negative whole number.';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim().toUpperCase(),
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      description: form.description.trim() || null,
      unit: form.unit.trim() || 'pcs',
      purchasePrice: Number(Number(form.purchasePrice).toFixed(2)),
      sellingPrice: Number(Number(form.sellingPrice).toFixed(2)),
      minStockLevel: Number(form.minStockLevel),
      imageUrl: form.imageUrl.trim() || null,
      status: form.status,
    };

    if (!isEdit) {
      payload.stockQuantity = Number(form.stockQuantity || 0);
      payload.warehouseLocation = form.warehouseLocation.trim() || 'Main Warehouse';

      const action = await dispatch(createProductThunk(payload));
      if (createProductThunk.fulfilled.match(action)) {
        navigate(`/products/${action.payload.id}`, { replace: true });
      } else {
        setSubmitError(action.payload || 'Failed to create product.');
      }
      return;
    }

    const action = await dispatch(updateProductThunk({ id, payload }));
    if (updateProductThunk.fulfilled.match(action)) {
      navigate(`/products/${id}`, { replace: true });
    } else {
      setSubmitError(action.payload || 'Failed to update product.');
    }
  }

  async function handleConfirmDelete() {
    setDeleteError(null);
    const action = await dispatch(deleteProductThunk(id));
    if (deleteProductThunk.fulfilled.match(action)) {
      navigate('/products', { replace: true });
    } else {
      setDeleteError(action.payload || 'Failed to archive product.');
    }
  }

  if (isEdit && loadingDetail) {
    return <LoadingSpinner label="Loading product details..." />;
  }

  if (isEdit && error && !selectedProduct) {
    return (
      <div className="flex flex-col gap-4 max-w-4xl">
        <AlertBanner variant="error" message={error} />
        <Link to="/products" className="font-label text-label-lg text-primary hover:underline">
          ← Back to Product Catalog
        </Link>
      </div>
    );
  }

  const selectableCategories = categories.filter(
    (cat) => cat.status === 'active' || String(cat.id) === String(form.categoryId),
  );
  const unitOptions = UNIT_OPTIONS.includes(form.unit)
    ? UNIT_OPTIONS
    : [form.unit, ...UNIT_OPTIONS];

  const purchaseNum = Number(form.purchasePrice || 0);
  const sellingNum = Number(form.sellingPrice || 0);
  const grossProfit = sellingNum - purchaseNum;
  const grossMarginPct = sellingNum > 0 ? ((grossProfit / sellingNum) * 100).toFixed(1) : '0.0';

  return (
    <div className="flex flex-col gap-6 max-w-5xl">
      <PageHeader
        title={isEdit ? 'Edit Product' : 'Add New Product'}
        subtitle={
          isEdit
            ? `Update pricing, stock thresholds, and catalog status for ${selectedProduct?.sku || form.sku}.`
            : 'Create a new SKU with pricing, stock thresholds, and catalog media.'
        }
        actions={
          <Link
            to={isEdit ? `/products/${id}` : '/products'}
            className="inline-flex items-center gap-2 rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low"
          >
            {isEdit ? 'Back to Details' : 'Cancel'}
          </Link>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {submitError && <AlertBanner variant="error" message={submitError} />}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6" noValidate>
        <div className="lg:col-span-8 bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-5">
          <h2 className="font-headline text-title-lg text-on-surface">General Information</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <FormField label="Product Name" htmlFor="prod-name" error={fieldErrors.name}>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="e.g., Standing Desk Converter Pro"
                  className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </FormField>
            </div>

            <FormField label="SKU" htmlFor="prod-sku" error={fieldErrors.sku}>
              <input
                id="prod-sku"
                type="text"
                required
                value={form.sku}
                onChange={(e) => updateField('sku', e.target.value.toUpperCase())}
                placeholder="SKU-DSK-310"
                className="w-full rounded bg-surface border border-outline text-on-surface font-mono text-mono-sm px-3.5 py-2.5 uppercase focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>

            <FormField label="Category" htmlFor="prod-category">
              <select
                id="prod-category"
                value={form.categoryId}
                onChange={(e) => updateField('categoryId', e.target.value)}
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="">Uncategorized</option>
                {selectableCategories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name} ({cat.code}){cat.status !== 'active' ? ' — Inactive' : ''}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Unit of Measure" htmlFor="prod-unit">
              <select
                id="prod-unit"
                value={form.unit}
                onChange={(e) => updateField('unit', e.target.value)}
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {unitOptions.map((unitOpt) => (
                  <option key={unitOpt} value={unitOpt}>
                    {unitOpt}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Catalog Status" htmlFor="prod-status">
              <select
                id="prod-status"
                value={form.status}
                onChange={(e) => updateField('status', e.target.value)}
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="discontinued">Discontinued</option>
              </select>
            </FormField>

            <div className="sm:col-span-2">
              <FormField label="Description" htmlFor="prod-description">
                <textarea
                  id="prod-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  placeholder="Enter product specifications, dimensions, and supplier notes..."
                  className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </FormField>
            </div>
          </div>

          <h2 className="font-headline text-title-lg text-on-surface pt-3 border-t border-outline">
            Pricing &amp; Inventory
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label={`Purchase Price (${currencyCode})`}
              htmlFor="prod-purchase-price"
              error={fieldErrors.purchasePrice}
            >
              <input
                id="prod-purchase-price"
                type="number"
                step="0.01"
                min="0"
                value={form.purchasePrice}
                onChange={(e) => updateField('purchasePrice', e.target.value)}
                placeholder="120.00"
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>

            <FormField
              label={`Selling Price (${currencyCode})`}
              htmlFor="prod-selling-price"
              error={fieldErrors.sellingPrice}
            >
              <input
                id="prod-selling-price"
                type="number"
                step="0.01"
                min="0"
                value={form.sellingPrice}
                onChange={(e) => updateField('sellingPrice', e.target.value)}
                placeholder="199.00"
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>

            {isEdit ? (
              <FormField
                label="Current Stock (Ledger-Managed)"
                htmlFor="prod-stock-readonly"
                action={
                  canAdjustStock ? (
                    <Link
                      to={`/inventory/adjust?productId=${id}`}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Adjust Stock
                    </Link>
                  ) : null
                }
              >
                <input
                  id="prod-stock-readonly"
                  type="number"
                  value={form.stockQuantity}
                  disabled
                  readOnly
                  className="w-full rounded bg-surface-container-low border border-outline text-on-surface-variant px-3.5 py-2.5 font-body text-body-md tabular-nums cursor-not-allowed"
                />
              </FormField>
            ) : (
              <FormField
                label="Initial Stock"
                htmlFor="prod-initial-stock"
                error={fieldErrors.stockQuantity}
              >
                <input
                  id="prod-initial-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={form.stockQuantity}
                  onChange={(e) => updateField('stockQuantity', e.target.value)}
                  placeholder="0"
                  className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </FormField>
            )}

            <FormField
              label="Minimum Stock Alert"
              htmlFor="prod-min-stock"
              error={fieldErrors.minStockLevel}
            >
              <input
                id="prod-min-stock"
                type="number"
                min="0"
                step="1"
                value={form.minStockLevel}
                onChange={(e) => updateField('minStockLevel', e.target.value)}
                placeholder="10"
                className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </FormField>

            {!isEdit && Number(form.stockQuantity) > 0 && (
              <div className="sm:col-span-2">
                <FormField label="Opening Stock Warehouse Location" htmlFor="prod-warehouse">
                  <input
                    id="prod-warehouse"
                    type="text"
                    value={form.warehouseLocation}
                    onChange={(e) => updateField('warehouseLocation', e.target.value)}
                    placeholder="Main Warehouse"
                    className="w-full rounded bg-surface border border-outline text-on-surface px-3.5 py-2.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </FormField>
              </div>
            )}
          </div>

          {isEdit && (
            <div className="pt-4 border-t border-outline flex flex-wrap items-center justify-between gap-3">
              {canDelete ? (
                <Button
                  variant="danger-outline"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleteDialogOpen(true);
                  }}
                >
                  Delete Product
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit" loading={saving}>
                Save Changes
              </Button>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 flex flex-col gap-6">
          <div className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
            <h2 className="font-headline text-title-lg text-on-surface">Product Image</h2>
            <FileDropzone
              value={form.imageUrl}
              onChange={(val) => updateField('imageUrl', val)}
            />
          </div>

          <div className="bg-surface-container border border-outline rounded-md p-5 shadow-sm flex flex-col gap-2">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Margin Preview
            </span>
            <div className="flex items-baseline justify-between">
              <span className="font-body text-body-md text-on-surface-variant">Gross Margin</span>
              <span
                className={`font-headline text-title-lg tabular-nums ${
                  Number(grossMarginPct) >= 0 ? 'text-success-text' : 'text-danger'
                }`}
              >
                {grossMarginPct}%
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-body text-body-md text-on-surface-variant">Unit Profit</span>
              <span className="font-body text-body-md text-on-surface tabular-nums font-medium">
                {grossProfit.toFixed(2)} {currencyCode}
              </span>
            </div>
          </div>

          {!isEdit && (
            <Button type="submit" fullWidth loading={saving}>
              Save Product
            </Button>
          )}
        </div>
      </form>

      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false);
          setDeleteError(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Archive Product"
        message={`Are you sure you want to archive "${form.name}" (${form.sku})? Historical invoices and inventory transactions remain intact.`}
        confirmLabel="Archive Product"
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
