import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { fetchRolesRequest } from '../services/rolesApi.js';

export default function RoleListPage() {
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchRolesRequest().then((data) => {
      if (active) setRoles(data || []);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Failed to load company roles.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Roles & Permissions"
        subtitle="Company-scoped roles and their current permission assignments."
        actions={
          <Link to="/roles/new" className="inline-flex items-center gap-2 rounded bg-primary px-4 py-2.5 text-label-lg text-on-primary">
            <span className="material-symbols-outlined" aria-hidden="true">add_moderator</span>
            Create role
          </Link>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      <section className="overflow-hidden rounded-md border border-outline bg-surface-container shadow-sm">
        <DataTable
          columns={[
            {
              key: 'name',
              label: 'Role',
              render: (role) => (
                <Link to={`/roles/${role.id}`} className="font-title text-title-md text-primary hover:underline">
                  {role.name}
                </Link>
              ),
            },
            { key: 'description', label: 'Description', render: (role) => role.description || '—' },
            { key: 'members', label: 'Assigned members', align: 'right', render: (role) => role.memberCount },
            { key: 'permissions', label: 'Permissions', align: 'right', render: (role) => role.permissionCount },
            { key: 'type', label: 'Type', render: (role) => role.isSystem ? 'System' : 'Custom' },
          ]}
          rows={roles}
          loading={loading}
          emptyTitle="No company roles found"
          emptyDescription="Existing system roles and custom company roles appear here."
          emptyIcon="shield_person"
        />
      </section>
      <Link to="/users" className="text-primary">Back to user management</Link>
    </div>
  );
}
