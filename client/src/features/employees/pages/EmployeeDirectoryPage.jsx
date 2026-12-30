import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { fetchDepartmentsRequest } from '../../departments/services/departmentsApi.js';
import { fetchEmployeesRequest } from '../services/employeesApi.js';
import { formatDate } from '../../../utils/formatters.js';

export default function EmployeeDirectoryPage() {
  const { hasPermission } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDepartmentsRequest({ limit: 200 })
      .then((data) => setDepartments(data.departments || []))
      .catch(() => setDepartments([]));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchEmployeesRequest({
      search,
      departmentId: departmentId || undefined,
      status,
      page: pagination.page,
      limit: 20,
    }).then((data) => {
      if (!active) return;
      setEmployees(data.employees || []);
      setPagination(data.pagination || pagination);
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Failed to load employees.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [search, departmentId, status, pagination.page]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Employee Directory"
        subtitle="Company employee records, departments, and lifecycle status."
        actions={
          hasPermission('employees:create') && (
            <Link to="/employees/new" className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">person_add</span>
              Add Employee
            </Link>
          )
        }
      />
      {error && <AlertBanner variant="error" message={error} />}
      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, ID, email, or role..."
        searchAriaLabel="Search employees"
        filters={
          <>
            <select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} className="rounded border border-outline bg-surface px-3 py-2">
              <option value="">All Departments</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded border border-outline bg-surface px-3 py-2">
              {['all', 'active', 'on_leave', 'inactive', 'terminated'].map((value) => (
                <option key={value} value={value}>{value === 'all' ? 'All Statuses' : value.replace('_', ' ')}</option>
              ))}
            </select>
          </>
        }
      />
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-surface-container-low border-b border-outline">
              <tr>
                {['Emp ID', 'Employee', 'Department', 'Email', 'Hire Date', 'Status', ''].map((label) => (
                  <th key={label} className="px-4 py-3 font-label text-label-sm uppercase">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {!loading && employees.map((employee) => (
                <tr key={employee.id}>
                  <td className="px-4 py-3.5 font-mono text-mono-sm">{employee.employeeCode}</td>
                  <td className="px-4 py-3.5">
                    <div className="font-title text-title-md">{employee.fullName}</div>
                    <div className="text-on-surface-variant">{employee.designation}</div>
                  </td>
                  <td className="px-4 py-3.5">{employee.departmentName || '—'}</td>
                  <td className="px-4 py-3.5 text-on-surface-variant">{employee.email}</td>
                  <td className="px-4 py-3.5">{formatDate(employee.hireDate)}</td>
                  <td className="px-4 py-3.5"><StatusBadge status={employee.status} /></td>
                  <td className="px-4 py-3.5 text-right"><Link to={`/employees/${employee.id}`} className="text-primary">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <div className="p-6 text-center text-on-surface-variant">Loading employees...</div>}
        {!loading && employees.length === 0 && <div className="p-6 text-center text-on-surface-variant">No employees found.</div>}
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          limit={pagination.limit}
          onPageChange={(page) => setPagination((current) => ({ ...current, page }))}
          itemLabel="employees"
        />
      </section>
    </div>
  );
}
