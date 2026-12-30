import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import Modal from '../../../components/common/Modal.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import {
  archiveDepartmentRequest,
  createDepartmentRequest,
  fetchDepartmentsRequest,
  updateDepartmentRequest,
} from '../services/departmentsApi.js';
import { fetchEmployeesRequest } from '../../employees/services/employeesApi.js';

export default function DepartmentsPage() {
  const { hasPermission } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [managerOptions, setManagerOptions] = useState([]);
  const [form, setForm] = useState({
    name: '',
    code: '',
    description: '',
    location: '',
    managerEmployeeId: '',
    status: 'active',
  });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDepartmentsRequest({ limit: 200 });
      setDepartments(data.departments || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to load departments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditing(null);
    setForm({ name: '', code: '', description: '', location: '', managerEmployeeId: '', status: 'active' });
    setModalOpen(true);
  }

  async function openEdit(department) {
    setEditing(department);
    setForm({
      name: department.name || '',
      code: department.code || '',
      description: department.description || '',
      location: department.location || '',
      managerEmployeeId: department.managerEmployeeId ? String(department.managerEmployeeId) : '',
      status: department.status || 'active',
    });
    setModalOpen(true);
    try {
      const data = await fetchEmployeesRequest({
        departmentId: department.id,
        status: 'active',
        limit: 200,
      });
      setManagerOptions(data.employees || []);
    } catch {
      setManagerOptions([]);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim() || null,
        description: form.description.trim() || null,
        location: form.location.trim() || null,
        status: form.status,
      };
      if (editing) {
        payload.managerEmployeeId = form.managerEmployeeId ? Number(form.managerEmployeeId) : null;
        await updateDepartmentRequest(editing.id, payload);
      } else {
        await createDepartmentRequest(payload);
      }
      setModalOpen(false);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to save department.');
    } finally {
      setSaving(false);
    }
  }

  async function archiveDepartment(id) {
    try {
      await archiveDepartmentRequest(id);
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to archive department.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Departments"
        subtitle="Organizational structure, department leads, and active headcount."
        actions={
          hasPermission('departments:create') && (
            <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
              Add Department
            </button>
          )
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      {loading ? (
        <div className="p-6 text-center text-on-surface-variant">Loading departments...</div>
      ) : departments.length === 0 ? (
        <div className="p-6 text-center text-on-surface-variant">No departments found.</div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {departments.map((department) => (
            <article key={department.id} className="bg-surface-container border border-outline rounded-md p-6 shadow-sm flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-title text-title-md text-on-surface">{department.name}</h2>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Lead: {department.manager?.fullName || 'Not assigned'}
                  </p>
                </div>
                <StatusBadge status={department.status} />
              </div>
              <div className="pt-3 border-t border-outline flex items-center justify-between gap-3">
                <span className="text-on-surface-variant">
                  <strong className="text-on-surface tabular-nums">{department.activeHeadcount || 0}</strong> active staff
                </span>
                <div className="flex items-center gap-3">
                  {hasPermission('departments:update') && (
                    <button type="button" onClick={() => openEdit(department)} className="text-primary hover:underline">Edit</button>
                  )}
                  <Link to={`/departments/${department.id}`} className="text-primary hover:underline">View</Link>
                </div>
              </div>
              {hasPermission('departments:delete') && department.status === 'active' && (
                <button type="button" onClick={() => archiveDepartment(department.id)} className="self-start text-danger text-label-sm">Archive</button>
              )}
            </article>
          ))}
        </section>
      )}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Department' : 'Add Department'}
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="rounded border border-outline px-4 py-2">Cancel</button>
            <Button type="button" loading={saving} onClick={submit} icon="save">Save Department</Button>
          </>
        }
      >
        <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span>Name</span>
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="rounded border border-outline px-3 py-2" />
          </label>
          <label className="flex flex-col gap-1">
            <span>Code</span>
            <input value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} className="rounded border border-outline px-3 py-2" />
          </label>
          <label className="flex flex-col gap-1">
            <span>Status</span>
            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="rounded border border-outline px-3 py-2">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span>Location</span>
            <input value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} className="rounded border border-outline px-3 py-2" />
          </label>
          <label className="sm:col-span-2 flex flex-col gap-1">
            <span>Description</span>
            <textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="rounded border border-outline px-3 py-2" />
          </label>
          {editing && (
            <label className="sm:col-span-2 flex flex-col gap-1">
              <span>Department Manager</span>
              <select value={form.managerEmployeeId} onChange={(event) => setForm({ ...form, managerEmployeeId: event.target.value })} className="rounded border border-outline px-3 py-2">
                <option value="">No manager</option>
                {managerOptions.map((employee) => (
                  <option key={employee.id} value={employee.id}>{employee.fullName}</option>
                ))}
              </select>
            </label>
          )}
        </form>
      </Modal>
    </div>
  );
}
