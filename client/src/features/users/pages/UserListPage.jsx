import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatDate } from '../../../utils/formatters.js';
import { fetchRolesRequest } from '../../roles/services/rolesApi.js';
import { fetchUsersRequest } from '../services/usersApi.js';

const PAGE_LIMIT = 20;

export default function UserListPage() {
  const { hasPermission } = useAuth();
  const [memberships, setMemberships] = useState([]);
  const [pendingMemberships, setPendingMemberships] = useState([]);
  const [roles, setRoles] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 });
  const [pendingCount, setPendingCount] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('members');
  const [roleId, setRoleId] = useState('');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      fetchUsersRequest({
        search,
        status,
        roleId: roleId || undefined,
        sortBy,
        sortOrder,
        page: pagination.page,
        limit: PAGE_LIMIT,
      }),
      fetchUsersRequest({
        status: 'invited',
        roleId: roleId || undefined,
        sortBy: 'joinedAt',
        sortOrder: 'desc',
        limit: 200,
      }),
      fetchRolesRequest(),
    ]).then(([memberData, pendingData, roleData]) => {
      if (!active) return;
      setMemberships(memberData.memberships || []);
      setPagination(memberData.pagination || pagination);
      setPendingMemberships(pendingData.memberships || []);
      setPendingCount(pendingData.pagination?.total || 0);
      setRoles(roleData || []);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Failed to load company users.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [search, status, roleId, sortBy, sortOrder, pagination.page]);

  function changeSort(column) {
    if (sortBy === column) {
      setSortOrder((current) => current === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
    setPagination((current) => ({ ...current, page: 1 }));
  }

  const sortLabel = (label, key) => (
    <button
      type="button"
      onClick={() => changeSort(key)}
      aria-label={`Sort by ${label}`}
      className="font-label text-label-sm uppercase hover:text-primary"
    >
      {label}{sortBy === key ? (sortOrder === 'asc' ? ' ↑' : ' ↓') : ''}
    </button>
  );

  const columns = [
    {
      key: 'name',
      label: sortLabel('Name', 'name'),
      render: (membership) => (
        <Link to={`/users/${membership.id}`} className="font-title text-title-md text-primary hover:underline">
          {membership.fullName}
        </Link>
      ),
    },
    { key: 'email', label: sortLabel('Email', 'email') },
    { key: 'role', label: sortLabel('Role', 'role'), render: (membership) => membership.role.name },
    { key: 'status', label: sortLabel('Membership', 'status'), render: (membership) => <StatusBadge status={membership.status} /> },
    { key: 'joinedAt', label: sortLabel('Joined', 'joinedAt'), render: (membership) => formatDate(membership.joinedAt) },
    {
      key: 'view',
      label: '',
      align: 'right',
      render: (membership) => <Link to={`/users/${membership.id}`} className="text-primary">View</Link>,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="User Management"
        subtitle="Manage company memberships and company-scoped role assignments."
        actions={
          <>
            {hasPermission('roles:manage') && (
              <Link to="/roles" className="inline-flex items-center gap-2 rounded border border-outline bg-surface px-4 py-2.5 text-label-lg text-on-surface hover:bg-surface-container-low">
                <span className="material-symbols-outlined" aria-hidden="true">shield_person</span>
                Roles
              </Link>
            )}
            <Link to="/users/invite" className="inline-flex items-center gap-2 rounded bg-primary px-4 py-2.5 text-label-lg text-on-primary">
              <span className="material-symbols-outlined" aria-hidden="true">person_add</span>
              Invite User
            </Link>
          </>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      <FilterBar
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          setPagination((current) => ({ ...current, page: 1 }));
        }}
        searchPlaceholder="Search name or email..."
        searchAriaLabel="Search users by name or email"
        filters={
          <>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPagination((current) => ({ ...current, page: 1 }));
              }}
              aria-label="Filter by membership status"
              className="rounded border border-outline bg-surface px-3 py-2"
            >
              <option value="members">Active and suspended</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <select
              value={roleId}
              onChange={(event) => {
                setRoleId(event.target.value);
                setPagination((current) => ({ ...current, page: 1 }));
              }}
              aria-label="Filter by assigned role"
              className="rounded border border-outline bg-surface px-3 py-2"
            >
              <option value="">All roles</option>
              {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </>
        }
      />

      <section className="overflow-hidden rounded-md border border-outline bg-surface-container shadow-sm">
        <div className="flex flex-col gap-1 border-b border-outline px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-title text-title-lg text-on-surface">Company members</h2>
          <p className="text-body-sm text-on-surface-variant">Identity accounts remain global; actions here affect this company membership only.</p>
        </div>
        <DataTable
          columns={columns}
          rows={memberships}
          loading={loading}
          emptyTitle="No company members found"
          emptyDescription="Try a different search or membership filter."
          emptyIcon="group_off"
        />
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={(page) => setPagination((current) => ({ ...current, page }))}
          itemLabel="members"
        />
      </section>

      <section className="overflow-hidden rounded-md border border-outline bg-surface-container shadow-sm">
        <div className="flex flex-col gap-1 border-b border-outline px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-title text-title-lg text-on-surface">Pending membership records</h2>
            <p className="text-body-sm text-on-surface-variant">Legacy invited memberships only; secure invite delivery is currently unavailable.</p>
          </div>
          <span className="rounded-full bg-surface-container-low px-3 py-1 text-label-sm text-on-surface-variant">{pendingCount} records</span>
        </div>
        <DataTable
          columns={[
            { key: 'name', label: 'Name', render: (membership) => <Link to={`/users/${membership.id}`} className="text-primary hover:underline">{membership.fullName}</Link> },
            { key: 'email', label: 'Email' },
            { key: 'role', label: 'Role', render: (membership) => membership.role.name },
            { key: 'joinedAt', label: 'Created', render: (membership) => formatDate(membership.joinedAt) },
          ]}
          rows={pendingMemberships}
          loading={loading}
          emptyTitle="No legacy pending memberships"
          emptyDescription="New invitations are paused until an approved email provider is available."
          emptyIcon="mail"
        />
      </section>
    </div>
  );
}
