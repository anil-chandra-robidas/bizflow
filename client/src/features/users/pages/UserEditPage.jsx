import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import FormField from '../../../components/forms/FormField.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { fetchRolesRequest } from '../../roles/services/rolesApi.js';
import { assignUserRoleRequest, fetchUserRequest } from '../services/usersApi.js';

export default function UserEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { membership: currentMembership } = useAuth();
  const [membership, setMembership] = useState(null);
  const [roles, setRoles] = useState([]);
  const [roleId, setRoleId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchUserRequest(id), fetchRolesRequest()]).then(([user, availableRoles]) => {
      if (!active) return;
      setMembership(user);
      setRoleId(String(user.roleId));
      setRoles(availableRoles);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Failed to load membership details.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  async function saveRole() {
    if (!membership || Number(id) === Number(currentMembership?.id)) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await assignUserRoleRequest(id, Number(roleId));
      setMembership(updated);
      setSuccess('Company role updated. The member may need to sign in again because existing company tokens include the previous role assignment.');
      setConfirmOpen(false);
      window.setTimeout(() => navigate(`/users/${id}`), 1500);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Role assignment failed.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="p-6 text-on-surface-variant" role="status">Loading membership...</p>;
  if (!membership) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Edit Membership" />
        <AlertBanner variant="error" message={error || 'Company membership not found.'} />
        <Link to="/users" className="text-primary">Back to users</Link>
      </div>
    );
  }

  const isCurrentMember = Number(id) === Number(currentMembership?.id);
  const nextRoleName = roles.find((role) => Number(role.id) === Number(roleId))?.name || 'selected role';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Edit Membership" subtitle={`${membership.fullName} · ${membership.email}`} />
      {error && <AlertBanner variant="error" message={error} />}
      {success && <AlertBanner variant="success" message={success} />}
      {isCurrentMember && <AlertBanner variant="warning" message="Your current company role cannot be changed from this session." />}
      <form onSubmit={(event) => { event.preventDefault(); setError(''); setConfirmOpen(true); }} className="max-w-2xl rounded-md border border-outline bg-surface-container p-5">
        <FormField label="Company-scoped role" htmlFor="membership-role">
          <select
            id="membership-role"
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
            disabled={isCurrentMember || membership.status === 'invited'}
            className="w-full rounded border border-outline bg-surface px-3 py-2.5"
          >
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name}{role.isSystem ? ' · system' : ''}</option>)}
          </select>
        </FormField>
        {membership.status === 'invited' && (
          <p className="mt-3 text-body-sm text-warning-text">Legacy invited memberships cannot be activated or assigned a role through this page.</p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="submit" loading={saving} disabled={isCurrentMember || membership.status === 'invited' || Number(roleId) === membership.roleId}>
            Save role
          </Button>
          <Link to={`/users/${id}`} className="inline-flex items-center rounded border border-outline px-4 py-2.5 text-label-lg">Cancel</Link>
        </div>
      </form>
      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={saveRole}
        title="Confirm role assignment"
        message={`Change ${membership.fullName}'s company role from ${membership.role.name} to ${nextRoleName}? The server will reject permissions outside your authority.`}
        confirmLabel="Assign role"
        loading={saving}
        error={error}
      />
    </div>
  );
}
