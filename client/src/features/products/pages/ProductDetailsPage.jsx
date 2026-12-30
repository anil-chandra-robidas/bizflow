import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatCard from '../../../components/common/StatCard.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
} from '../../../utils/formatters.js';
import {
  fetchInventoryTransactionsThunk,
  selectInventoryState,
} from '../../inventory/store/inventorySlice.js';
import {
  clearSelectedProduct,
  fetchProductDetailThunk,
  selectProductsState,
} from '../store/productsSlice.js';

export default function ProductDetailsPage() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { selectedProduct, loadingDetail, error } = useSelector(selectProductsState);
  const {
    transactions,
    transactionPagination,
    loadingTransactions,
  } = useSelector(selectInventoryState);

  const [txnTypeFilter, setTxnTypeFilter] = useState('all');
  const [txnPage, setTxnPage] = useState(1);

  const canUpdate = hasPermission('products:update');
  const canAdjustStock = hasPermission('inventory:adjust');
  const canReadInventory = hasPermission('inventory:read');
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    if (!company?.id || !id) return undefined;
    dispatch(fetchProductDetailThunk(id));
    return () => {
      dispatch(clearSelectedProduct());
    };
  }, [dispatch, company?.id, id]);

  useEffect(() => {
    if (!company?.id || !id || !canReadInventory) return;
    dispatch(
      fetchInventoryTransactionsThunk({
        productId: Number(id),
        transactionType: txnTypeFilter,
        page: txnPage,
        limit: 10,
      }),
    );
  }, [dispatch, company?.id, id, canReadInventory, txnTypeFilter, txnPage]);

  if (loadingDetail) {
    return <LoadingSpinner label="Loading product details..." />;
  }

  if (error && !selectedProduct) {
    return (
      <div className="flex flex-col gap-4">
        <AlertBanner variant="error" message={error} />
        <Link to="/products" className="font-label text-label-lg text-primary hover:underline">
          ← Back to Product Catalog
        </Link>
      </div>
    );
  }

  if (!selectedProduct) {
    return null;
  }

  const movementColumns = [
    {
      key: 'createdAt',
      label: 'Date',
      cellClassName: 'tabular-nums',
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: 'transactionType',
      label: 'Type',
      render: (row) => <StatusBadge status={row.transactionType} />,
    },
    {
      key: 'quantityChange',
      label: 'Quantity',
      cellClassName: 'tabular-nums font-medium',
      render: (row) => (
        <span className={row.quantityChange > 0 ? 'text-success-text' : 'text-danger'}>
          {row.quantityChange > 0 ? `+${row.quantityChange}` : row.quantityChange}
        </span>
      ),
    },
    {
      key: 'balance',
      label: 'Before → After',
      cellClassName: 'tabular-nums text-on-surface-variant',
      render: (row) => `${formatNumber(row.quantityBefore)} → ${formatNumber(row.quantityAfter)}`,
    },
    {
      key: 'warehouseLocation',
      label: 'Warehouse',
      cellClassName: 'text-on-surface-variant',
    },
    {
      key: 'referenceCode',
      label: 'Reference',
      cellClassName: 'font-mono text-mono-sm text-on-surface-variant',
      render: (row) => row.referenceCode || '—',
    },
    {
      key: 'actorName',
      label: 'By',
      cellClassName: 'text-on-surface-variant',
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {selectedProduct.imageUrl ? (
            <img
              src={selectedProduct.imageUrl}
              alt={selectedProduct.name}
              className="w-14 h-14 rounded-md object-cover border border-outline bg-surface-container shrink-0"
            />
          ) : (
            <span className="w-14 h-14 rounded-md bg-surface-container border border-outline flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                inventory_2
              </span>
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-headline text-headline-lg text-on-surface truncate">
                {selectedProduct.name}
              </h1>
              <StatusBadge status={selectedProduct.stockStatus} />
              {selectedProduct.status !== 'active' && (
                <StatusBadge status={selectedProduct.status} />
              )}
            </div>
            <p className="font-mono text-mono-sm text-on-surface-variant mt-0.5">
              {selectedProduct.sku} · {selectedProduct.categoryName || 'Uncategorized'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {canAdjustStock && (
            <Link
              to={`/inventory/adjust?productId=${selectedProduct.id}`}
              className="inline-flex items-center gap-2 rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                swap_vert
              </span>
              <span>Adjust Stock</span>
            </Link>
          )}
          {canUpdate && (
            <Link
              to={`/products/${selectedProduct.id}/edit`}
              className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                edit
              </span>
              <span>Edit Product</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Purchase Price"
          value={formatCurrency(selectedProduct.purchasePrice, currencyCode)}
          icon="payments"
          iconTone="neutral"
        />
        <StatCard
          label="Selling Price"
          value={formatCurrency(selectedProduct.sellingPrice, currencyCode)}
          icon="sell"
          iconTone="primary"
        />
        <StatCard
          label="Available Stock"
          value={`${formatNumber(selectedProduct.stockQuantity)} ${selectedProduct.unit}`}
          subtext={`Min alert threshold: ${formatNumber(selectedProduct.minStockLevel)} ${selectedProduct.unit}`}
          trendTone={
            selectedProduct.stockStatus === 'out_of_stock'
              ? 'danger'
              : selectedProduct.stockStatus === 'low_stock'
                ? 'warning'
                : 'success'
          }
          icon="warehouse"
          iconTone={
            selectedProduct.stockStatus === 'out_of_stock'
              ? 'danger'
              : selectedProduct.stockStatus === 'low_stock'
                ? 'warning'
                : 'success'
          }
        />
        <StatCard
          label="Gross Margin"
          value={`${selectedProduct.grossMarginPct}%`}
          subtext={`Stock value: ${formatCurrency(selectedProduct.stockValue, currencyCode)}`}
          trendTone="success"
          icon="trending_up"
          iconTone="success"
        />
      </div>

      {/* Product Specifications Card */}
      <section className="bg-surface-container border border-outline rounded-md p-6 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 flex flex-col gap-1.5">
          <h2 className="font-label text-label-sm text-on-surface-variant uppercase">
            Description
          </h2>
          <p className="font-body text-body-md text-on-surface leading-relaxed">
            {selectedProduct.description || 'No product description provided.'}
          </p>
        </div>
        <div className="flex flex-col gap-3 border-t md:border-t-0 md:border-l border-outline pt-4 md:pt-0 md:pl-6">
          <div className="flex justify-between text-body-md">
            <span className="text-on-surface-variant">Unit</span>
            <span className="font-medium text-on-surface">{selectedProduct.unit}</span>
          </div>
          <div className="flex justify-between text-body-md">
            <span className="text-on-surface-variant">Catalog Status</span>
            <StatusBadge status={selectedProduct.status} />
          </div>
          <div className="flex justify-between text-body-md">
            <span className="text-on-surface-variant">Min Stock Alert</span>
            <span className="font-medium tabular-nums">
              {formatNumber(selectedProduct.minStockLevel)} {selectedProduct.unit}
            </span>
          </div>
        </div>
      </section>

      {/* Stock Movement History Table */}
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-headline text-title-lg text-on-surface">
              Stock Movement History
            </h2>
            <p className="font-body text-label-sm text-on-surface-variant">
              Immutable ledger entries from purchases, sales, and manual adjustments.
            </p>
          </div>
          {canReadInventory && (
            <select
              aria-label="Filter movement type"
              value={txnTypeFilter}
              onChange={(e) => {
                setTxnTypeFilter(e.target.value);
                setTxnPage(1);
              }}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All Movements</option>
              <option value="in">All Stock In</option>
              <option value="out">All Stock Out</option>
              <option value="adjustment">Manual Adjustments</option>
              <option value="opening_stock">Opening Stock</option>
              <option value="purchase_in">Purchase Receipt</option>
              <option value="sale_out">Sale Fulfillment</option>
              <option value="sale_return">Sale Return</option>
              <option value="adjustment_in">Adjustment In</option>
              <option value="adjustment_out">Adjustment Out</option>
              <option value="damage_out">Damage Out</option>
            </select>
          )}
        </div>

        <DataTable
          columns={movementColumns}
          rows={canReadInventory ? transactions : []}
          loading={loadingTransactions}
          emptyIcon="swap_vert"
          emptyTitle="No stock movements recorded"
          emptyDescription={
            canReadInventory
              ? 'No inventory ledger transactions match the selected filter.'
              : 'Inventory ledger viewing requires inventory:read permission.'
          }
        />

        {canReadInventory && (
          <Pagination
            page={transactionPagination.page}
            totalPages={transactionPagination.totalPages}
            total={transactionPagination.total}
            limit={transactionPagination.limit}
            onPageChange={setTxnPage}
            itemLabel="movements"
          />
        )}
      </section>
    </div>
  );
}
