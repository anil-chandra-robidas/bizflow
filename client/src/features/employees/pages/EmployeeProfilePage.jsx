import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import ConfirmDialog from '../../../components/common/ConfirmDialog.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { formatCurrency, formatDate, getInitials } from '../../../utils/formatters.js';
import {
  archiveEmployeeRequest,
  fetchEmployeeRequest,
  restoreEmployeeRequest,
  updateEmployeeStatusRequest,
} from '../services/employeesApi.js';

export default function EmployeeProfilePage() {
  const { id } = useParams();
  const { company, hasPermission } = useAuth();
  const [employee, setEmployee] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState('active');

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setEmployee(await fetchEmployeeRequest(id));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to load employee.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [id]);

  async function changeStatus(status) {
    setSaving(true);
    try {
      await updateEmployeeStatusRequest(id, status);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to update status.');
    } finally {
      setSaving(false);
    }
  }

  async function restore() {
    setSaving(true);
    try {
      await restoreEmployeeRequest(id, restoreStatus);
      setRestoreOpen(false);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to restore employee.');
    } finally {
      setSaving(false);
    }
  }

  async function archive() {
    setSaving(true);
    try {
      await archiveEmployeeRequest(id);
      setConfirmArchive(false);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to archive employee.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingSpinner label="Loading employee..." />;
  if (error && !employee) return <AlertBanner variant="error" message={error} />;
  if (!employee) return null;

  const canReadSalary = hasPermission('employees:salary:read');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={employee.fullName}
        subtitle={`${employee.designation} · ${employee.departmentName || 'Unassigned'} · ${employee.employeeCode}`}
        badge={<StatusBadge status={employee.status} />}
        actions={
          <>
            <Link to="/employees" className="rounded border border-outline px-4 py-2.5">Back</Link>
            {hasPermission('employees:update') && (
              <Link to={`/employees/${id}/edit`} className="rounded bg-primary text-on-primary px-4 py-2.5">Edit Profile</Link>
            )}
          </>
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      <section className="bg-surface-container border border-outline rounded-md p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="w-14 h-14 rounded-full bg-primary-soft text-on-primary-soft flex items-center justify-center font-headline text-headline-md">
            {getInitials(employee.fullName)}
          </span>
          <div>
            <div className="font-headline text-headline-lg">{employee.fullName}</div>
            <div className="text-on-surface-variant">{employee.designation}</div>
          </div>
        </div>
      </section>
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {canReadSalary ? (
          <div className="bg-surface-container border border-outline rounded-md p-5">
            <div className="text-label-sm text-on-surface-variant uppercase">Annual Compensation</div>
            <div className="mt-2 font-headline text-headline-md tabular-nums">{formatCurrency(employee.salary || 0, company?.currencyCode || 'USD')}</div>
          </div>
        ) : (
          <div className="bg-surface-container border border-outline rounded-md p-5">
            <div className="text-label-sm text-on-surface-variant uppercase">Annual Compensation</div>
            <div className="mt-2 text-on-surface-variant">Restricted</div>
          </div>
        )}
        <div className="bg-surface-container border border-outline rounded-md p-5">
          <div className="text-label-sm text-on-surface-variant uppercase">Department</div>
          <div className="mt-2 font-title text-title-lg">{employee.departmentName || 'Unassigned'}</div>
        </div>
        <div className="bg-surface-container border border-outline rounded-md p-5">
          <div className="text-label-sm text-on-surface-variant uppercase">Employment Type</div>
          <div className="mt-2 font-title text-title-lg">{employee.employmentType?.replace('_', ' ')}</div>
        </div>
      </section>
      <section className="bg-surface-container border border-outline rounded-md p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div><div className="text-label-sm text-on-surface-variant">Work Email</div><div>{employee.email}</div></div>
        <div><div className="text-label-sm text-on-surface-variant">Phone</div><div>{employee.phone || '—'}</div></div>
        <div><div className="text-label-sm text-on-surface-variant">Hire Date</div><div>{formatDate(employee.hireDate)}</div></div>
        <div><div className="text-label-sm text-on-surface-variant">Location</div><div>{employee.location || '—'}</div></div>
      </section>
      {hasPermission('employees:update') && (
        <section className="bg-surface-container border border-outline rounded-md p-5 flex flex-wrap gap-3">
          {employee.status === 'terminated' ? (
            <Button type="button" onClick={() => setRestoreOpen(true)} loading={saving} icon="restore">Restore Employee</Button>
          ) : (
            <>
              {employee.status !== 'active' && <Button type="button" onClick={() => changeStatus('active')} loading={saving} icon="check_circle">Set Active</Button>}
              {employee.status !== 'on_leave' && <Button type="button" onClick={() => changeStatus('on_leave')} loading={saving} icon="schedule">Set On Leave</Button>}
              {employee.status !== 'inactive' && <Button type="button" onClick={() => changeStatus('inactive')} loading={saving} icon="pause">Set Inactive</Button>}
              {employee.status !== 'terminated' && <Button type="button" onClick={() => changeStatus('terminated')} loading={saving} icon="person_off">Terminate</Button>}
            </>
          )}
        </section>
      )}
      {hasPermission('employees:delete') && employee.status !== 'terminated' && (
        <button type="button" onClick={() => setConfirmArchive(true)} className="self-start rounded border border-danger/40 text-danger px-4 py-2">Archive Employee</button>
      )}
      <ConfirmDialog isOpen={confirmArchive} onClose={() => setConfirmArchive(false)} onConfirm={archive} title="Archive Employee" message="Archive this employee record? A current department manager may need reassignment first." confirmLabel="Archive" />
      <ConfirmDialog isOpen={restoreOpen} onClose={() => setRestoreOpen(false)} onConfirm={restore} title="Restore Employee" message={`Restore this employee to ${restoreStatus}?`} confirmLabel="Restore" />
    </div>
  );
}
