import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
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
import { formatNumber } from '../../../utils/formatters.js';
import CategoryFormModal from '../components/CategoryFormModal.jsx';
import {
  createCategoryThunk,
  deleteCategoryThunk,
  fetchCategoriesThunk,
  selectCategoriesState,
  setCategoryFilters,
  updateCategoryThunk,
} from '../store/categoriesSlice.js';

export default function CategoryManagementPage() {
  const dispatch = useDispatch();
  const { company, hasPermission } = useAuth();
  const { items, pagination, filters, loading, saving, deleting, error } =
    useSelector(selectCategoriesState);

  const [searchInput, setSearchInput] = useState(filters.search || '');
  const debouncedSearch = useDebounce(searchInput, 280);
  const [banner, setBanner] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const canCreate = hasPermission('categories:create');
  const canUpdate = hasPermission('categories:update');
  const canDelete = hasPermission('categories:delete');

  useEffect(() => {
    if (!company?.id) return;
    const nextFilters = {
      ...filters,
      search: debouncedSearch,
      page: debouncedSearch !== filters.search ? 1 : filters.page,
    };
    dispatch(fetchCategoriesThunk(nextFilters));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dispatch,
    company?.id,
    debouncedSearch,
    filters.status,
    filters.sortBy,
    filters.sortOrder,
    filters.page,
  ]);

  function handleStatusFilterChange(status) {
    dispatch(setCategoryFilters({ status, page: 1 }));
  }

  function handleSortChange(value) {
    const [sortBy, sortOrder] = value.split(':');
    dispatch(setCategoryFilters({ sortBy, sortOrder, page: 1 }));
  }

  function handlePageChange(nextPage) {
    dispatch(setCategoryFilters({ page: nextPage }));
  }

  function openCreateModal() {
    setEditingCategory(null);
    setModalOpen(true);
  }

  function openEditModal(category) {
    setEditingCategory(category);
    setModalOpen(true);
  }

  async function handleSaveCategory(payload) {
    if (editingCategory) {
      const action = await dispatch(
        updateCategoryThunk({ id: editingCategory.id, payload }),
      );
      if (updateCategoryThunk.fulfilled.match(action)) {
        setModalOpen(false);
        setEditingCategory(null);
        setBanner({
          variant: 'success',
          message: `Category "${action.payload.name}" updated successfully.`,
        });
        dispatch(fetchCategoriesThunk(filters));
        return { ok: true };
      }
      return { error: action.payload || 'Failed to update category.' };
    }

    const action = await dispatch(createCategoryThunk(payload));
    if (createCategoryThunk.fulfilled.match(action)) {
      setModalOpen(false);
      setBanner({
        variant: 'success',
        message: `Category "${action.payload.name}" created successfully.`,
      });
      dispatch(fetchCategoriesThunk({ ...filters, page: 1 }));
      return { ok: true };
    }
    return { error: action.payload || 'Failed to create category.' };
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleteError(null);
    const action = await dispatch(deleteCategoryThunk(deleteTarget.id));
    if (deleteCategoryThunk.fulfilled.match(action)) {
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      setBanner({
        variant: 'success',
        message: `Category "${removedName}" archived successfully.`,
      });
      const nextPage = items.length === 1 && pagination.page > 1 ? pagination.page - 1 : filters.page;
      dispatch(fetchCategoriesThunk({ ...filters, page: nextPage }));
    } else {
      setDeleteError(action.payload || 'Failed to delete category.');
    }
  }

  const columns = [
    {
      key: 'name',
      label: 'Category Name',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-title text-title-md text-on-surface">{row.name}</span>
          {row.description && (
            <span className="font-body text-label-sm text-on-surface-variant truncate max-w-md">
              {row.description}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'code',
      label: 'Code',
      cellClassName: 'font-mono text-mono-sm text-on-surface-variant',
    },
    {
      key: 'productCount',
      label: 'Products',
      cellClassName: 'tabular-nums',
      render: (row) => (
        <Link
          to={`/products?categoryId=${row.id}`}
          className="font-body text-body-md text-primary hover:underline tabular-nums font-medium"
        >
          {formatNumber(row.productCount)}
        </Link>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-3">
          {canUpdate && (
            <button
              type="button"
              onClick={() => openEditModal(row)}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Edit
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(row);
              }}
              className="font-label text-label-sm text-danger hover:underline"
            >
              Delete
            </button>
          )}
          {!canUpdate && !canDelete && (
            <span className="font-label text-label-sm text-on-surface-variant">View only</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Category Management"
        subtitle="Organize product lines, tax groups, and catalog reporting."
        actions={
          canCreate ? (
            <Button icon="add" onClick={openCreateModal}>
              Add Category
            </Button>
          ) : null
        }
      />

      {banner && <AlertBanner variant={banner.variant} message={banner.message} />}
      {error && <AlertBanner variant="error" message={error} />}

      <FilterBar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search by category name or code..."
        searchAriaLabel="Search categories"
        filters={
          <>
            <select
              aria-label="Filter by category status"
              value={filters.status}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <select
              aria-label="Sort categories"
              value={`${filters.sortBy}:${filters.sortOrder}`}
              onChange={(e) => handleSortChange(e.target.value)}
              className="rounded bg-surface border border-outline text-on-surface px-3 py-2 font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="name:asc">Name (A–Z)</option>
              <option value="name:desc">Name (Z–A)</option>
              <option value="productCount:desc">Most Products</option>
              <option value="code:asc">Code (A–Z)</option>
            </select>
          </>
        }
        rightSlot={
          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
            {formatNumber(pagination.total)} categories
          </span>
        }
      />

      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <DataTable
          columns={columns}
          rows={items}
          loading={loading}
          emptyIcon="category"
          emptyTitle="No categories found"
          emptyDescription="Create a product category to organize your company catalog."
        />
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={handlePageChange}
          itemLabel="categories"
        />
      </section>

      <CategoryFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCategory(null);
        }}
        category={editingCategory}
        saving={saving}
        onSubmit={handleSaveCategory}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Archive Category"
        message={
          deleteTarget
            ? `Are you sure you want to archive "${deleteTarget.name}" (${deleteTarget.code})? Categories still referenced by active products cannot be deleted.`
            : ''
        }
        confirmLabel="Archive Category"
        loading={deleting}
        error={deleteError}
      />
    </div>
  );
}
