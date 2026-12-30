import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import {
  createRoleRequest,
  fetchPermissionsRequest,
  fetchRoleRequest,
  updateRoleRequest,
} from '../services/rolesApi.js';

export default function RoleEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { permissions: actorPermissions = [], membership: currentMembership } = useAuth();
  const isNew = !id;
  const [role, setRole] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCodes, setSelectedCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    const requests = [fetchPermissionsRequest()];
    if (!isNew) requests.push(fetchRoleRequest(id));
    Promise.all(requests).then(([permissions, currentRole]) => {
      if (!active) return;
      setCatalog(permissions || []);
      if (currentRole) {
        setRole(currentRole);
        setName(currentRole.name);
        setDescription(currentRole.description || '');
        setSelectedCodes((currentRole.permissions || []).map((permission) => permission.code));
      }
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Failed to load role editor.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id, isNew]);

  const groupedCatalog = useMemo(() => catalog.reduce((groups, permission) => {
    (groups[permission.module] ||= []).push(permission);
    return groups;
  }, {}), [catalog]);
  const actorPermissionSet = useMemo(() => new Set(actorPermissions), [actorPermissions]);
  const currentCodes = role?.permissions?.map((permission) => permission.code) || [];
  const addedCodes = selectedCodes.filter((code) => !currentCodes.includes(code));
  const removedCodes = currentCodes.filter((code) => !selectedCodes.includes(code));
  const unauthorizedSelected = selectedCodes.filter((code) => !actorPermissionSet.has(code));

  function togglePermission(code) {
    setSelectedCodes((current) => current.includes(code)
      ? current.filter((value) => value !== code)
      : [...current, code]);
  }

  async function saveRole(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        permissionCodes: selectedCodes,
      };
      const saved = isNew
        ? await createRoleRequest(payload)
        : await updateRoleRequest(id, payload);
      const permissionsChanged = !isNew && (
        [...selectedCodes].sort().join('|')
        !== [...currentCodes].sort().join('|')
      );
      if (permissionsChanged && Number(currentMembership?.roleId) === Number(saved.id)) {
        window.location.reload();
        return;
      }
      setSuccess('Role saved successfully.');
      navigate(`/roles/${saved.id}`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Role could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="p-6 text-on-surface-variant" role="status">Loading role editor...</p>;
  if (!isNew && !role) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Edit Role" />
        <AlertBanner variant="error" message={error || 'Role not found.'} />
        <Link to="/roles" className="text-primary">Back to roles</Link>
      </div>
    );
  }
  if (role?.isSystem) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={role.name} />
        <AlertBanner variant="warning" message="System roles are protected and cannot be edited." />
        <Link to={`/roles/${id}`} className="text-primary">Back to role details</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={isNew ? 'Create Role' : `Edit ${role.name}`} subtitle="Custom roles are scoped to this company and begin with only explicitly selected permissions." />
      {error && <AlertBanner variant="error" message={error} />}
      {success && <AlertBanner variant="success" message={success} />}
      {unauthorizedSelected.length > 0 && (
        <AlertBanner
          variant="warning"
          message="This role contains permissions outside your own authority. Remove those permissions before saving; you cannot preserve or grant them."
        />
      )}
      <form onSubmit={saveRole} className="flex flex-col gap-6">
        <section className="grid gap-4 rounded-md border border-outline bg-surface-container p-5 md:grid-cols-2">
          <FormField label="Role name" htmlFor="role-name">
            <input id="role-name" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded border border-outline bg-surface px-3 py-2.5" />
          </FormField>
          <FormField label="Description" htmlFor="role-description">
            <textarea id="role-description" rows="3" maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} className="w-full rounded border border-outline bg-surface px-3 py-2.5" />
          </FormField>
        </section>

        <section className="rounded-md border border-outline bg-surface-container p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-title text-title-lg">Permission matrix</h2>
              <p className="mt-1 text-body-sm text-on-surface-variant">Only permissions in your current effective permission set can be granted. No permissions are selected by default.</p>
            </div>
            <span className="rounded-full bg-surface-container-low px-3 py-1 text-label-sm">{selectedCodes.length} selected</span>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            {Object.entries(groupedCatalog).map(([module, permissions]) => (
              <fieldset key={module} className="rounded border border-outline bg-surface p-4">
                <legend className="px-2 font-label text-label-lg capitalize">{module}</legend>
                <div className="space-y-3">
                  {permissions.map((permission) => {
                    const selected = selectedCodes.includes(permission.code);
                    const canGrant = actorPermissionSet.has(permission.code);
                    return (
                      <label key={permission.code} className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!canGrant && !selected}
                          onChange={() => togglePermission(permission.code)}
                          className="mt-1 rounded border-outline text-primary focus:ring-primary"
                        />
                        <span className="min-w-0">
                          <span className="block font-mono text-body-sm">{permission.code}</span>
                          {permission.description && <span className="block text-body-sm text-on-surface-variant">{permission.description}</span>}
                          {!canGrant && selected && <span className="block text-body-sm text-warning-text">Remove to continue; you cannot grant this permission.</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        {!isNew && (
          <section className="rounded-md border border-outline bg-surface-container p-5">
            <h2 className="font-title text-title-lg">Permission changes</h2>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <p className="text-body-sm text-success-text">Added: {addedCodes.length ? addedCodes.join(', ') : 'None'}</p>
              <p className="text-body-sm text-danger">Removed: {removedCodes.length ? removedCodes.join(', ') : 'None'}</p>
            </div>
          </section>
        )}

        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={saving} disabled={!name.trim() || unauthorizedSelected.length > 0}>
            {isNew ? 'Create role' : 'Save role'}
          </Button>
          <Link to={isNew ? '/roles' : `/roles/${id}`} className="inline-flex items-center rounded border border-outline px-4 py-2.5 text-label-lg">Cancel</Link>
        </div>
      </form>
    </div>
  );
}
