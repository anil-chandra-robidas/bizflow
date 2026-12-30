import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { deleteRoleRequest, fetchRoleRequest } from '../services/rolesApi.js';

export default function RoleDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchRoleRequest(id).then((data) => {
      if (active) setRole(data);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Failed to load this role.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  const groupedPermissions = useMemo(() => (role?.permissions || []).reduce((groups, permission) => {
    (groups[permission.module] ||= []).push(permission);
    return groups;
  }, {}), [role]);

  async function deleteRole() {
    setDeleting(true);
    setError('');
    try {
      await deleteRoleRequest(id);
      navigate('/roles', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Role deletion failed.');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <p className="p-6 text-on-surface-variant" role="status">Loading role...</p>;
  if (!role) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Role Details" />
        <AlertBanner variant="error" message={error || 'Role not found.'} />
        <Link to="/roles" className="text-primary">Back to roles</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={role.name}
        subtitle={role.description || (role.isSystem ? 'Reserved system role.' : 'Custom company role.')}
        actions={
          <>
            <Link to="/roles" className="rounded border border-outline bg-surface px-4 py-2.5 text-label-lg">Back to roles</Link>
            {hasPermission('roles:manage') && !role.isSystem && (
              <Link to={`/roles/${role.id}/edit`} className="rounded bg-primary px-4 py-2.5 text-label-lg text-on-primary">Edit role</Link>
            )}
          </>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      {role.isSystem && <AlertBanner variant="info" message="System roles are protected and cannot be changed or deleted." />}
      <section className="grid gap-4 rounded-md border border-outline bg-surface-container p-5 sm:grid-cols-3">
        <div><p className="text-label-sm text-on-surface-variant">Type</p><p className="mt-1 font-title text-title-md">{role.isSystem ? 'System' : 'Custom'}</p></div>
        <div><p className="text-label-sm text-on-surface-variant">Assigned members</p><p className="mt-1 font-title text-title-md">{role.memberCount}</p></div>
        <div><p className="text-label-sm text-on-surface-variant">Permission count</p><p className="mt-1 font-title text-title-md">{role.permissionCount}</p></div>
      </section>
      <section className="rounded-md border border-outline bg-surface-container p-5">
        <h2 className="font-title text-title-lg">Permission summary</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {Object.entries(groupedPermissions).map(([module, permissions]) => (
            <div key={module} className="rounded border border-outline bg-surface p-4">
              <h3 className="mb-2 font-label text-label-lg capitalize">{module}</h3>
              <ul className="space-y-2">
                {permissions.map((permission) => (
                  <li key={permission.code}>
                    <span className="font-mono text-body-sm">{permission.code}</span>
                    {permission.description && <p className="text-body-sm text-on-surface-variant">{permission.description}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!role.permissions?.length && <p className="text-body-md text-on-surface-variant">This role has no assigned permissions.</p>}
        </div>
      </section>
      {hasPermission('roles:manage') && !role.isSystem && (
        <section className="rounded-md border border-danger/30 bg-surface-container p-5">
          <h2 className="font-title text-title-lg text-danger">Delete custom role</h2>
          <p className="mt-1 text-body-md text-on-surface-variant">A role can only be deleted when no company memberships use it. Members will never be reassigned automatically.</p>
          <button
            type="button"
            disabled={role.memberCount > 0}
            onClick={() => setDeleteOpen(true)}
            className="mt-4 rounded border border-danger/40 px-4 py-2.5 text-label-lg text-danger disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete role
          </button>
          {role.memberCount > 0 && <p className="mt-2 text-body-sm text-on-surface-variant">Reassign or remove all members before deletion.</p>}
        </section>
      )}
      <ConfirmDialog
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={deleteRole}
        title="Delete role?"
        message={`Delete the custom role "${role.name}"? This cannot be undone. No users will be reassigned.`}
        confirmLabel="Delete role"
        loading={deleting}
        error={error}
      />
    </div>
  );
}
