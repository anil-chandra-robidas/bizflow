import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatCard from '../../../components/common/StatCard.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateTime,
  formatNumber,
} from '../../../utils/formatters.js';
import {
  fetchInventoryOverviewThunk,
  fetchInventoryTransactionsThunk,
  selectInventoryState,
} from '../store/inventorySlice.js';

export default function InventoryOverviewPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const {
    summary,
    stockItems,
    stockPagination,
    transactions,
    transactionPagination,
    loadingOverview,
    loadingTransactions,
    error,
  } = useSelector(selectInventoryState);

  const [activeTab, setActiveTab] = useState('ledger'); // 'ledger' | 'balances'

  // Movement ledger filters
  const [txnSearch, setTxnSearch] = useState('');
  const debouncedTxnSearch = useDebounce(txnSearch, 280);
  const [txnType, setTxnType] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [txnPage, setTxnPage] = useState(1);

  // Stock balance filters
  const [stockSearch, setStockSearch] = useState('');
  const debouncedStockSearch = useDebounce(stockSearch, 280);
  const [stockStatus, setStockStatus] = useState('all');
  const [stockPage, setStockPage] = useState(1);

  const canAdjust = hasPermission('inventory:adjust');
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    if (!company?.id) return;
    dispatch(
      fetchInventoryOverviewThunk({
        search: debouncedStockSearch,
        stockStatus,
        page: stockPage,
        limit: 15,
        sortBy: 'stockQuantity',
        sortOrder: 'asc',
      }),
    );
  }, [dispatch, company?.id, debouncedStockSearch, stockStatus, stockPage]);

  useEffect(() => {
    if (!company?.id) return;
    if (startDate && endDate && startDate > endDate) return;
    dispatch(
      fetchInventoryTransactionsThunk({
        search: debouncedTxnSearch,
        transactionType: txnType,
        startDate,
        endDate,
        page: txnPage,
        limit: 15,
      }),
    );
  }, [dispatch, company?.id, debouncedTxnSearch, txnType, startDate, endDate, txnPage]);

  const dateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);

  const ledgerColumns = [
    {
      key: 'createdAt',
      label: 'Date',
      cellClassName: 'tabular-nums',
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: 'productName',
      label: 'Product',
      render: (row) => (
        <div className="flex flex-col">
          <Link
            to={`/products/${row.productId}`}
            className="font-title text-title-md text-on-surface hover:text-primary transition-colors"
          >
            {row.productName}
          </Link>
          <span className="font-mono text-mono-sm text-on-surface-variant">{row.productSku}</span>
        </div>
      ),
    },
    {
      key: 'transactionType',
      label: 'Movement',
      render: (row) => <StatusBadge status={row.transactionType} />,
    },
    {
      key: 'quantityChange',
      label: 'Qty',
      cellClassName: 'tabular-nums font-medium',
      render: (row) => (
        <span className={row.quantityChange > 0 ? 'text-success-text' : 'text-danger'}>
          {row.quantityChange > 0 ? `+${row.quantityChange}` : row.quantityChange}
        </span>
      ),
    },
    {
      key: 'quantityAfter',
      label: 'Stock After',
      cellClassName: 'tabular-nums',
      render: (row) => (
        <span title={`Before: ${row.quantityBefore}`}>
          {formatNumber(row.quantityAfter)} {row.productUnit}
        </span>
      ),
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

  const stockColumns = [
    {
      key: 'name',
      label: 'Product',
      render: (row) => (
        <Link
          to={`/products/${row.id}`}
          className="font-title text-title-md text-on-surface hover:text-primary"
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: 'sku',
      label: 'SKU',
      cellClassName: 'font-mono text-mono-sm text-on-surface-variant',
    },
    {
      key: 'categoryName',
      label: 'Category',
      cellClassName: 'text-on-surface-variant',
    },
    {
      key: 'stockQuantity',
      label: 'On Hand',
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => `${formatNumber(row.stockQuantity)} ${row.unit}`,
    },
    {
      key: 'minStockLevel',
      label: 'Min Alert',
      cellClassName: 'tabular-nums text-on-surface-variant',
      render: (row) => `${formatNumber(row.minStockLevel)} ${row.unit}`,
    },
    {
      key: 'stockValue',
      label: 'Stock Value',
      cellClassName: 'tabular-nums',
      render: (row) => formatCurrency(row.stockValue, currencyCode),
    },
    {
      key: 'stockStatus',
      label: 'Status',
      render: (row) => <StatusBadge status={row.stockStatus} />,
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-3">
          {canAdjust ? (
            <Link
              to={`/inventory/adjust?productId=${row.id}`}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Adjust
            </Link>
          ) : (
            <Link
              to={`/products/${row.id}`}
              className="font-label text-label-sm text-primary hover:underline"
            >
              View
            </Link>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Inventory Overview"
        subtitle="Track warehouse stock levels, stock-in/out movements, and reorder alerts."
        actions={
          <>
            <Link
              to="/inventory/low-stock"
              className="inline-flex items-center gap-2 rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low"
            >
              <span>Low Stock ({formatNumber(summary?.lowStockCount || 0)})</span>
            </Link>
            {canAdjust && (
              <Link
                to="/inventory/adjust"
                className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  swap_vert
                </span>
                <span>Stock Adjustment</span>
              </Link>
            )}
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      {/* 4 KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Stock Value"
          value={formatCompactCurrency(summary?.totalStockValue || 0, currencyCode)}
          subtext={`Retail value: ${formatCompactCurrency(summary?.totalRetailValue || 0, currencyCode)}`}
          icon="payments"
          iconTone="primary"
          loading={loadingOverview && !summary}
        />
        <StatCard
          label="Total Units"
          value={formatNumber(summary?.totalUnits || 0)}
          subtext={`${formatNumber(summary?.totalSkus || 0)} active catalog SKUs`}
          icon="inventory_2"
          iconTone="neutral"
          loading={loadingOverview && !summary}
        />
        <StatCard
          label="Low Stock SKUs"
          value={formatNumber(summary?.lowStockCount || 0)}
          subtext="At or below reorder threshold"
          trendTone={(summary?.lowStockCount || 0) > 0 ? 'warning' : 'success'}
          icon="warning"
          iconTone="warning"
          loading={loadingOverview && !summary}
        />
        <StatCard
          label="Out of Stock"
          value={formatNumber(summary?.outOfStockCount || 0)}
          subtext="Zero units available"
          trendTone={(summary?.outOfStockCount || 0) > 0 ? 'danger' : 'success'}
          icon="error"
          iconTone="danger"
          loading={loadingOverview && !summary}
        />
      </div>

      {/* View Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-outline">
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={[
            'px-4 py-2.5 font-label text-label-lg border-b-2 transition-colors duration-state-change -mb-px',
            activeTab === 'ledger'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-on-surface-variant hover:text-on-surface',
          ].join(' ')}
        >
          Inventory Movement Log
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('balances')}
          className={[
            'px-4 py-2.5 font-label text-label-lg border-b-2 transition-colors duration-state-change -mb-px',
            activeTab === 'balances'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-on-surface-variant hover:text-on-surface',
          ].join(' ')}
        >
          Current Stock Quantities
        </button>
      </div>

      {activeTab === 'ledger' ? (
        <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-outline flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <h2 className="font-headline text-title-lg text-on-surface">
              Inventory Movement Log
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <span
                  className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-title-md pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={txnSearch}
                  onChange={(e) => {
                    setTxnSearch(e.target.value);
                    setTxnPage(1);
                  }}
                  placeholder="Search SKU, product, or ref..."
                  aria-label="Search inventory transactions"
                  className="w-full rounded bg-surface border border-outline pl-9 pr-3 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <select
                aria-label="Filter by movement type"
                value={txnType}
                onChange={(e) => {
                  setTxnType(e.target.value);
                  setTxnPage(1);
                }}
                className="rounded bg-surface border border-outline px-3 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Movements</option>
                <option value="in">Stock In</option>
                <option value="out">Stock Out</option>
                <option value="adjustment">Manual Adjustments</option>
                <option value="opening_stock">Opening Stock</option>
                <option value="purchase_in">Purchase Receipt</option>
                <option value="sale_out">Sale Fulfillment</option>
                <option value="sale_return">Sale Return</option>
                <option value="adjustment_in">Adjustment In</option>
                <option value="adjustment_out">Adjustment Out</option>
                <option value="damage_out">Damage Out</option>
              </select>

              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="Start date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setTxnPage(1);
                  }}
                  className="rounded bg-surface border border-outline px-2.5 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <span className="text-on-surface-variant text-label-sm">to</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setTxnPage(1);
                  }}
                  className="rounded bg-surface border border-outline px-2.5 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>
          </div>

          {dateRangeInvalid && (
            <div className="p-4 border-b border-outline">
              <AlertBanner
                variant="warning"
                message="Start date must be on or before end date."
              />
            </div>
          )}

          <DataTable
            columns={ledgerColumns}
            rows={transactions}
            loading={loadingTransactions}
            emptyIcon="swap_vert"
            emptyTitle="No inventory movements found"
            emptyDescription="Stock movements from product creation, sales, purchases, and adjustments appear here."
          />
          <Pagination
            page={transactionPagination.page}
            totalPages={transactionPagination.totalPages}
            total={transactionPagination.total}
            limit={transactionPagination.limit}
            onPageChange={setTxnPage}
            itemLabel="transactions"
          />
        </section>
      ) : (
        <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <h2 className="font-headline text-title-lg text-on-surface">
              Current Stock Quantities
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                value={stockSearch}
                onChange={(e) => {
                  setStockSearch(e.target.value);
                  setStockPage(1);
                }}
                placeholder="Search SKU or product..."
                aria-label="Search stock items"
                className="rounded bg-surface border border-outline px-3 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <select
                aria-label="Filter by stock status"
                value={stockStatus}
                onChange={(e) => {
                  setStockStatus(e.target.value);
                  setStockPage(1);
                }}
                className="rounded bg-surface border border-outline px-3 py-1.5 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
              >
                <option value="all">All Stock States</option>
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>
            </div>
          </div>

          <DataTable
            columns={stockColumns}
            rows={stockItems}
            loading={loadingOverview}
            emptyIcon="warehouse"
            emptyTitle="No inventory items found"
            emptyDescription="No products match the current stock filters."
          />
          <Pagination
            page={stockPagination.page}
            totalPages={stockPagination.totalPages}
            total={stockPagination.total}
            limit={stockPagination.limit}
            onPageChange={setStockPage}
            itemLabel="products"
          />
        </section>
      )}
    </div>
  );
}
