import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatDate } from '../../../utils/formatters.js';
import {
  fetchUserRequest,
  removeUserMembershipRequest,
  updateUserStatusRequest,
} from '../services/usersApi.js';

export default function UserDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { membership: currentMembership } = useAuth();
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');
  const [requestError, setRequestError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setRequestError('');
    fetchUserRequest(id).then((data) => {
      if (active) setMembership(data);
    }).catch((error) => {
      if (active) setRequestError(error.response?.data?.message || 'Failed to load this company membership.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  const isCurrentMember = Number(id) === Number(currentMembership?.id);
  const groupedPermissions = (membership?.permissions || []).reduce((groups, permission) => {
    const group = groups[permission.module] || [];
    group.push(permission);
    groups[permission.module] = group;
    return groups;
  }, {});

  async function confirmAction() {
    setActionLoading(true);
    setActionError('');
    try {
      if (action === 'remove') {
        await removeUserMembershipRequest(id);
        navigate('/users', { replace: true });
        return;
      }
      const nextStatus = membership.status === 'active' ? 'suspended' : 'active';
      setMembership(await updateUserStatusRequest(id, nextStatus));
      setAction('');
    } catch (error) {
      setActionError(error.response?.data?.message || 'The membership change failed.');
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) return <p className="p-6 text-on-surface-variant" role="status">Loading membership...</p>;
  if (!membership) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="User Details" />
        <AlertBanner variant="error" message={requestError || 'Company membership not found.'} />
        <Link to="/users" className="text-primary">Back to users</Link>
      </div>
    );
  }

  const canChangeStatus = !isCurrentMember && ['active', 'suspended'].includes(membership.status);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={membership.fullName}
        subtitle={membership.email}
        actions={
          <>
            <Link to="/users" className="rounded border border-outline bg-surface px-4 py-2.5 text-label-lg">Back to users</Link>
            {!isCurrentMember && membership.status !== 'invited' && (
              <Link to={`/users/${membership.id}/edit`} className="rounded bg-primary px-4 py-2.5 text-label-lg text-on-primary">Edit membership</Link>
            )}
          </>
        }
      />
      {requestError && <AlertBanner variant="error" message={requestError} />}
      {isCurrentMember && <AlertBanner variant="info" message="Your current company membership cannot be suspended, removed, or reassigned from this session." />}

      <section className="grid gap-4 rounded-md border border-outline bg-surface-container p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-label-sm text-on-surface-variant">Email</p>
          <p className="mt-1 break-all font-title text-title-md">{membership.email}</p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-variant">Phone</p>
          <p className="mt-1 font-title text-title-md">{membership.phone || '—'}</p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-variant">Company role</p>
          <p className="mt-1 font-title text-title-md">{membership.role.name}</p>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-variant">Membership status</p>
          <div className="mt-1"><StatusBadge status={membership.status} /></div>
        </div>
        <div>
          <p className="text-label-sm text-on-surface-variant">Joined</p>
          <p className="mt-1 font-title text-title-md">{formatDate(membership.joinedAt)}</p>
        </div>
      </section>

      {membership.status === 'invited' && (
        <AlertBanner
          variant="warning"
          message="This is a legacy invited membership record, not a deliverable invitation. Secure invitation acceptance and resend are unavailable until an approved email provider is configured."
        />
      )}

      <section className="rounded-md border border-outline bg-surface-container p-5">
        <h2 className="font-title text-title-lg">Effective permissions</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">Permissions are loaded from this company role and refreshed by the server on each authenticated request.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {Object.entries(groupedPermissions).map(([module, permissions]) => (
            <div key={module} className="rounded border border-outline bg-surface p-4">
              <h3 className="mb-2 font-label text-label-lg capitalize">{module}</h3>
              <ul className="space-y-2">
                {permissions.map((permission) => (
                  <li key={permission.code} className="flex flex-col">
                    <span className="font-mono text-body-sm">{permission.code}</span>
                    {permission.description && <span className="text-body-sm text-on-surface-variant">{permission.description}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {Object.keys(groupedPermissions).length === 0 && (
            <p className="text-body-md text-on-surface-variant">This role currently has no permissions.</p>
          )}
        </div>
      </section>

      <section className="rounded-md border border-outline bg-surface-container p-5">
        <h2 className="font-title text-title-lg">Company activity</h2>
        <div className="mt-3 divide-y divide-outline">
          {(membership.activity || []).map((entry) => (
            <div key={entry.id} className="py-3">
              <p className="font-body text-body-md">{entry.description}</p>
              <p className="mt-1 text-body-sm text-on-surface-variant">
                {entry.actorName || 'System'} · {formatDate(entry.createdAt)}
              </p>
            </div>
          ))}
          {!membership.activity?.length && <p className="py-3 text-body-md text-on-surface-variant">No recorded membership activity.</p>}
        </div>
      </section>

      <section className="flex flex-wrap gap-3">
        {canChangeStatus && (
          <button
            type="button"
            onClick={() => { setAction('status'); setActionError(''); }}
            className="rounded border border-outline bg-surface-container px-4 py-2.5 text-label-lg"
          >
            {membership.status === 'active' ? 'Suspend membership' : 'Reactivate membership'}
          </button>
        )}
        {!isCurrentMember && (
          <button
            type="button"
            onClick={() => { setAction('remove'); setActionError(''); }}
            className="rounded border border-danger/40 px-4 py-2.5 text-label-lg text-danger hover:bg-danger-bg"
          >
            Remove from company
          </button>
        )}
      </section>

      <ConfirmDialog
        isOpen={Boolean(action)}
        onClose={() => setAction('')}
        onConfirm={confirmAction}
        title={action === 'remove' ? 'Remove company membership?' : `${membership.status === 'active' ? 'Suspend' : 'Reactivate'} membership?`}
        message={action === 'remove'
          ? `This removes ${membership.fullName} from this company only. Their global user account and other company memberships will remain.`
          : `This changes ${membership.fullName}'s membership access for this company only.`}
        confirmLabel={action === 'remove' ? 'Remove membership' : membership.status === 'active' ? 'Suspend' : 'Reactivate'}
        loading={actionLoading}
        error={actionError}
      />
    </div>
  );
}
