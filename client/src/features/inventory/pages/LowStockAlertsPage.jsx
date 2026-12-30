import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { formatNumber } from '../../../utils/formatters.js';
import {
  fetchLowStockAlertsThunk,
  selectInventoryState,
} from '../store/inventorySlice.js';

export default function LowStockAlertsPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { lowStockItems, lowStockPagination, loadingLowStock, error } =
    useSelector(selectInventoryState);

  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 280);
  const [severityFilter, setSeverityFilter] = useState('all'); // 'all' | 'out_of_stock' | 'low_stock'
  const [page, setPage] = useState(1);

  const canAdjust = hasPermission('inventory:adjust');
  const canCreatePurchase = hasPermission('purchases:create');

  useEffect(() => {
    if (!company?.id) return;
    dispatch(
      fetchLowStockAlertsThunk({
        search: debouncedSearch,
        stockStatus: severityFilter,
        page,
        limit: 20,
        sortBy: 'stockQuantity',
        sortOrder: 'asc',
      }),
    );
  }, [dispatch, company?.id, debouncedSearch, severityFilter, page]);

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (row) => (
        <div className="flex flex-col">
          <Link
            to={`/products/${row.id}`}
            className="font-title text-title-md text-on-surface hover:text-primary"
          >
            {row.name}
          </Link>
          <span className="font-label text-label-sm text-on-surface-variant">
            {row.categoryName}
          </span>
        </div>
      ),
    },
    {
      key: 'sku',
      label: 'SKU',
      cellClassName: 'font-mono text-mono-sm text-on-surface-variant',
    },
    {
      key: 'stockQuantity',
      label: 'Current',
      cellClassName: 'tabular-nums font-semibold',
      render: (row) => (
        <span className={row.stockQuantity === 0 ? 'text-danger' : 'text-warning-text'}>
          {formatNumber(row.stockQuantity)} {row.unit}
        </span>
      ),
    },
    {
      key: 'minStockLevel',
      label: 'Min Threshold',
      cellClassName: 'tabular-nums',
      render: (row) => `${formatNumber(row.minStockLevel)} ${row.unit}`,
    },
    {
      key: 'deficit',
      label: 'Shortfall',
      cellClassName: 'tabular-nums text-on-surface-variant',
      render: (row) => `${formatNumber(row.deficit)} ${row.unit}`,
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
          {canAdjust && (
            <Link
              to={`/inventory/adjust?productId=${row.id}`}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Restock
            </Link>
          )}
          {canCreatePurchase && (
            <Link
              to={`/purchases/new?productId=${row.id}`}
              className="font-label text-label-sm text-on-surface-variant hover:text-on-surface"
            >
              Create PO
            </Link>
          )}
          {!canAdjust && !canCreatePurchase && (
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
        title="Low Stock Products"
        subtitle="Products below minimum threshold requiring immediate restock or purchase orders."
        actions={
          <>
            <Link
              to="/inventory"
              className="inline-flex items-center gap-2 rounded bg-surface-container border border-outline text-on-surface px-4 py-2.5 font-label text-label-lg hover:bg-surface-container-low"
            >
              Inventory Overview
            </Link>
            {canAdjust && (
              <Link
                to="/inventory/adjust"
                className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  swap_vert
                </span>
                <span>Restock Selected</span>
              </Link>
            )}
          </>
        }
      />

      {error && <AlertBanner variant="error" message={error} />}

      <FilterBar
        searchValue={searchInput}
        onSearchChange={(val) => {
          setSearchInput(val);
          setPage(1);
        }}
        searchPlaceholder="Search low-stock product or SKU..."
        searchAriaLabel="Search low stock products"
        filters={
          <select
            aria-label="Filter by alert severity"
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Alerts</option>
            <option value="out_of_stock">Out of Stock Only</option>
            <option value="low_stock">Low Stock Only</option>
          </select>
        }
        rightSlot={
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            {formatNumber(lowStockPagination.total)} alert(s)
          </span>
        }
      />

      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <DataTable
          columns={columns}
          rows={lowStockItems}
          loading={loadingLowStock}
          emptyIcon="check_circle"
          emptyTitle="All stock levels are healthy"
          emptyDescription="No active products are currently at or below their minimum stock threshold."
        />
        <Pagination
          page={lowStockPagination.page}
          totalPages={lowStockPagination.totalPages}
          total={lowStockPagination.total}
          limit={lowStockPagination.limit}
          onPageChange={setPage}
          itemLabel="alerts"
        />
      </section>
    </div>
  );
}
