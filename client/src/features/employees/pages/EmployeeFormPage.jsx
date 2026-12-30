import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import Button from '../../../components/common/Button.jsx';
import LoadingSpinner from '../../../components/common/LoadingSpinner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { fetchDepartmentsRequest } from '../../departments/services/departmentsApi.js';
import {
  createEmployeeRequest,
  fetchEmployeeRequest,
  updateEmployeeRequest,
} from '../services/employeesApi.js';

export default function EmployeeFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canReadSalary = hasPermission('employees:salary:read');
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    departmentId: '',
    userId: '',
    fullName: '',
    email: '',
    phone: '',
    designation: '',
    employmentType: 'full_time',
    salary: '0',
    hireDate: new Date().toISOString().slice(0, 10),
    location: '',
    status: 'active',
  });

  useEffect(() => {
    fetchDepartmentsRequest({ status: 'active', limit: 200 })
      .then((data) => setDepartments(data.departments || []))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Failed to load departments.'));

    if (isEdit) {
      fetchEmployeeRequest(id)
        .then((employee) => {
          setForm({
            departmentId: employee.departmentId ? String(employee.departmentId) : '',
            userId: employee.userId ? String(employee.userId) : '',
            fullName: employee.fullName || '',
            email: employee.email || '',
            phone: employee.phone || '',
            designation: employee.designation || '',
            employmentType: employee.employmentType || 'full_time',
            salary: employee.salary === undefined ? '0' : String(employee.salary),
            hireDate: employee.hireDate ? String(employee.hireDate).slice(0, 10) : '',
            location: employee.location || '',
            status: employee.status || 'active',
          });
        })
        .catch((requestError) => setError(requestError.response?.data?.message || 'Failed to load employee.'))
        .finally(() => setLoading(false));
    }
  }, [id, isEdit]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError(null);
    if (!form.departmentId) {
      setError('A department is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        departmentId: Number(form.departmentId),
        userId: form.userId ? Number(form.userId) : null,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        designation: form.designation.trim(),
        employmentType: form.employmentType,
        hireDate: form.hireDate,
        location: form.location.trim() || null,
        status: form.status,
      };
      if (canReadSalary) payload.salary = Number(form.salary);
      const employee = isEdit
        ? await updateEmployeeRequest(id, payload)
        : await createEmployeeRequest(payload);
      navigate(`/employees/${employee.id}`, { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to save employee.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <LoadingSpinner label="Loading employee..." />;

  return (
    <div className="max-w-4xl flex flex-col gap-6">
      <PageHeader
        title={isEdit ? 'Edit Employee' : 'Add New Employee'}
        subtitle="Create or update an employee record and department assignment."
        actions={<Link to={isEdit ? `/employees/${id}` : '/employees'} className="rounded border border-outline px-4 py-2.5">Cancel</Link>}
      />
      {error && <AlertBanner variant="error" message={error} />}
      <form onSubmit={submit} className="bg-surface-container border border-outline rounded-md p-6 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="sm:col-span-2 flex flex-col gap-1">
          <span>Department</span>
          <select value={form.departmentId} onChange={(event) => update('departmentId', event.target.value)} className="rounded border border-outline px-3 py-2" required>
            <option value="">Select department</option>
            {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1"><span>Full Name</span><input value={form.fullName} onChange={(event) => update('fullName', event.target.value)} className="rounded border border-outline px-3 py-2" required /></label>
        <label className="flex flex-col gap-1"><span>Work Email</span><input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} className="rounded border border-outline px-3 py-2" required /></label>
        <label className="flex flex-col gap-1"><span>Phone</span><input value={form.phone} onChange={(event) => update('phone', event.target.value)} className="rounded border border-outline px-3 py-2" /></label>
        <label className="flex flex-col gap-1"><span>Login User ID</span><input type="number" min="1" value={form.userId} onChange={(event) => update('userId', event.target.value)} className="rounded border border-outline px-3 py-2" /></label>
        <label className="flex flex-col gap-1"><span>Job Title / Designation</span><input value={form.designation} onChange={(event) => update('designation', event.target.value)} className="rounded border border-outline px-3 py-2" required /></label>
        <label className="flex flex-col gap-1">
          <span>Employment Type</span>
          <select value={form.employmentType} onChange={(event) => update('employmentType', event.target.value)} className="rounded border border-outline px-3 py-2">
            <option value="full_time">Full Time</option>
            <option value="part_time">Part Time</option>
            <option value="contract">Contract</option>
            <option value="intern">Intern</option>
          </select>
        </label>
        {canReadSalary && (
          <label className="flex flex-col gap-1"><span>Annual Salary</span><input type="number" min="0" step="0.01" value={form.salary} onChange={(event) => update('salary', event.target.value)} className="rounded border border-outline px-3 py-2" /></label>
        )}
        <label className="flex flex-col gap-1"><span>Hire Date</span><input type="date" value={form.hireDate} onChange={(event) => update('hireDate', event.target.value)} className="rounded border border-outline px-3 py-2" required /></label>
        <label className="flex flex-col gap-1"><span>Location</span><input value={form.location} onChange={(event) => update('location', event.target.value)} className="rounded border border-outline px-3 py-2" /></label>
        {isEdit && (
          <label className="flex flex-col gap-1">
            <span>Status</span>
            <select value={form.status} onChange={(event) => update('status', event.target.value)} className="rounded border border-outline px-3 py-2">
              <option value="active">Active</option>
              <option value="on_leave">On Leave</option>
              <option value="inactive">Inactive</option>
              <option value="terminated">Terminated</option>
            </select>
          </label>
        )}
        <div className="sm:col-span-2 flex justify-end">
          <Button type="submit" loading={saving} icon="save">{isEdit ? 'Save Changes' : 'Save Employee'}</Button>
        </div>
      </form>
    </div>
  );
}
