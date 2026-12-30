import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useSearchParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { formatCurrency, formatNumber } from '../../../utils/formatters.js';
import { fetchCategoriesRequest } from '../../categories/services/categoriesApi.js';
import { exportProductsCsvRequest } from '../services/productsApi.js';
import {
  deleteProductThunk,
  fetchProductsThunk,
  selectProductsState,
  setProductFilters,
} from '../store/productsSlice.js';

function combineStatusFilterValue(filters) {
  if (filters.stockStatus && filters.stockStatus !== 'all') {
    return `stock:${filters.stockStatus}`;
  }
  if (filters.status && filters.status !== 'all') {
    return `catalog:${filters.status}`;
  }
  return 'all';
}

export default function ProductListPage() {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const { company, hasPermission } = useAuth();
  const { items, pagination, filters, loadingList, deleting, error } =
    useSelector(selectProductsState);

  const initialCategoryFromUrl = searchParams.get('categoryId') || '';
  const [searchInput, setSearchInput] = useState(filters.search || '');
  const debouncedSearch = useDebounce(searchInput, 280);
  const [categories, setCategories] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [banner, setBanner] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiveError, setArchiveError] = useState(null);

  const canCreate = hasPermission('products:create');
  const canUpdate = hasPermission('products:update');
  const canDelete = hasPermission('products:delete');
  const canReadCategories = hasPermission('categories:read');
  const currencyCode = company?.currencyCode || 'USD';

  useEffect(() => {
    if (initialCategoryFromUrl && initialCategoryFromUrl !== filters.categoryId) {
      dispatch(setProductFilters({ categoryId: initialCategoryFromUrl, page: 1 }));
    }
    // Sync URL categoryId on mount/param change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCategoryFromUrl]);

  useEffect(() => {
    let active = true;
    if (!company?.id || !canReadCategories) {
      setCategories([]);
      return undefined;
    }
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
    if (!company?.id) return;
    if (initialCategoryFromUrl && initialCategoryFromUrl !== filters.categoryId) {
      return;
    }
    const nextFilters = {
      ...filters,
      search: debouncedSearch,
      page: debouncedSearch !== filters.search ? 1 : filters.page,
    };
    dispatch(fetchProductsThunk(nextFilters));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dispatch,
    company?.id,
    debouncedSearch,
    filters.categoryId,
    filters.status,
    filters.stockStatus,
    filters.sortBy,
    filters.sortOrder,
    filters.page,
  ]);

  function handleCategoryChange(categoryId) {
    dispatch(setProductFilters({ categoryId, page: 1 }));
    if (categoryId) {
      setSearchParams({ categoryId });
    } else {
      setSearchParams({});
    }
  }

  function handleCombinedStatusChange(val) {
    if (val === 'all') {
      dispatch(setProductFilters({ status: 'all', stockStatus: 'all', page: 1 }));
    } else if (val.startsWith('stock:')) {
      dispatch(
        setProductFilters({
          status: 'all',
          stockStatus: val.replace('stock:', ''),
          page: 1,
        }),
      );
    } else if (val.startsWith('catalog:')) {
      dispatch(
        setProductFilters({
          status: val.replace('catalog:', ''),
          stockStatus: 'all',
          page: 1,
        }),
      );
    }
  }

  function handleSortChange(value) {
    const [sortBy, sortOrder] = value.split(':');
    dispatch(setProductFilters({ sortBy, sortOrder, page: 1 }));
  }

  function handlePageChange(nextPage) {
    dispatch(setProductFilters({ page: nextPage }));
  }

  async function handleExportCsv() {
    setExporting(true);
    setBanner(null);
    try {
      const blob = await exportProductsCsvRequest({
        ...filters,
        search: debouncedSearch,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `bizflow-products-${company?.slug || 'catalog'}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      setBanner({ variant: 'error', message: 'Failed to export products CSV.' });
    } finally {
      setExporting(false);
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setArchiveError(null);
    const action = await dispatch(deleteProductThunk(archiveTarget.id));
    if (deleteProductThunk.fulfilled.match(action)) {
      const archivedName = archiveTarget.name;
      setArchiveTarget(null);
      setBanner({
        variant: 'success',
        message: `Product "${archivedName}" archived successfully.`,
      });
      const nextPage = items.length === 1 && pagination.page > 1 ? pagination.page - 1 : filters.page;
      dispatch(fetchProductsThunk({ ...filters, page: nextPage }));
    } else {
      setArchiveError(action.payload || 'Failed to archive product.');
    }
  }

  const startCount =
    pagination.total > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const endCount = Math.min(pagination.total, pagination.page * pagination.limit);

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.imageUrl ? (
            <img
              src={row.imageUrl}
              alt={row.name}
              className="w-10 h-10 rounded object-cover border border-outline bg-surface-container-low shrink-0"
            />
          ) : (
            <span className="w-10 h-10 rounded bg-surface-container-low border border-outline flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                inventory_2
              </span>
            </span>
          )}
          <div className="min-w-0">
            <Link
              to={`/products/${row.id}`}
              className="font-title text-title-md text-on-surface hover:text-primary transition-colors block truncate max-w-xs"
            >
              {row.name}
            </Link>
            <span className="font-label text-label-sm text-on-surface-variant">
              Unit: {row.unit}
            </span>
          </div>
        </div>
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
      render: (row) => row.categoryName || 'Uncategorized',
    },
    {
      key: 'purchasePrice',
      label: 'Purchase',
      cellClassName: 'tabular-nums',
      render: (row) => formatCurrency(row.purchasePrice, currencyCode),
    },
    {
      key: 'sellingPrice',
      label: 'Selling',
      cellClassName: 'tabular-nums font-medium',
      render: (row) => formatCurrency(row.sellingPrice, currencyCode),
    },
    {
      key: 'stockQuantity',
      label: 'Stock',
      cellClassName: 'tabular-nums',
      render: (row) => formatNumber(row.stockQuantity),
    },
    {
      key: 'stockStatus',
      label: 'Status',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={row.stockStatus} />
          {row.status !== 'active' && <StatusBadge status={row.status} />}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-3">
          <Link
            to={`/products/${row.id}`}
            className="font-label text-label-sm text-primary hover:underline"
          >
            View
          </Link>
          {canUpdate && (
            <Link
              to={`/products/${row.id}/edit`}
              className="font-label text-label-sm text-on-surface-variant hover:text-on-surface"
            >
              Edit
            </Link>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setArchiveError(null);
                setArchiveTarget(row);
              }}
              className="font-label text-label-sm text-danger hover:underline"
            >
              Archive
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Product Catalog"
        subtitle={`Manage ${formatNumber(pagination.total)} SKUs, pricing margins, and warehouse stock levels.`}
        actions={
          <>
            <Button
              variant="secondary"
              icon="download"
              onClick={handleExportCsv}
              loading={exporting}
            >
              Export CSV
            </Button>
            {canCreate && (
              <Link
                to="/products/new"
                className="inline-flex items-center justify-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5 font-label text-label-lg hover:bg-primary-hover transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  add
                </span>
                <span>Add Product</span>
              </Link>
            )}
          </>
        }
      />

      {banner && <AlertBanner variant={banner.variant} message={banner.message} />}
      {error && <AlertBanner variant="error" message={error} />}

      <FilterBar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Filter by name or SKU..."
        searchAriaLabel="Filter products by name or SKU"
        filters={
          <>
            <select
              aria-label="Filter by category"
              value={filters.categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by stock or catalog status"
              value={combineStatusFilterValue(filters)}
              onChange={(e) => handleCombinedStatusChange(e.target.value)}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All Statuses</option>
              <option value="stock:in_stock">In Stock</option>
              <option value="stock:low_stock">Low Stock</option>
              <option value="stock:out_of_stock">Out of Stock</option>
              <option value="catalog:active">Catalog: Active</option>
              <option value="catalog:inactive">Catalog: Inactive</option>
              <option value="catalog:discontinued">Catalog: Discontinued</option>
            </select>

            <select
              aria-label="Sort products"
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(e) => handleSortChange(e.target.value)}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="name:asc">Name (A–Z)</option>
              <option value="name:desc">Name (Z–A)</option>
              <option value="sku:asc">SKU (A–Z)</option>
              <option value="sellingPrice:desc">Selling Price (High–Low)</option>
              <option value="sellingPrice:asc">Selling Price (Low–High)</option>
              <option value="stockQuantity:asc">Stock (Low–High)</option>
              <option value="stockQuantity:desc">Stock (High–Low)</option>
              <option value="createdAt:desc">Newest First</option>
            </select>
          </>
        }
        rightSlot={
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            Showing {startCount}–{endCount} of {formatNumber(pagination.total)} products
          </span>
        }
      />

      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <DataTable
          columns={columns}
          rows={items}
          loading={loadingList}
          emptyIcon="inventory_2"
          emptyTitle="No matching products"
          emptyDescription="Adjust your search or filters, or add a new SKU to the catalog."
        />
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={handlePageChange}
          itemLabel="products"
        />
      </section>

      <ConfirmDialog
        isOpen={Boolean(archiveTarget)}
        onClose={() => {
          setArchiveTarget(null);
          setArchiveError(null);
        }}
        onConfirm={handleConfirmArchive}
        title="Archive Product"
        message={
          archiveTarget
            ? `Are you sure you want to archive "${archiveTarget.name}" (${archiveTarget.sku})? Historical sales, purchase orders, and inventory ledger entries will be preserved.`
            : ''
        }
        confirmLabel="Archive Product"
        loading={deleting}
        error={archiveError}
      />
    </div>
  );
}
