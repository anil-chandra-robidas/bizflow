import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AlertBanner from '../../../components/common/AlertBanner.jsx';
import PageHeader from '../../../components/common/PageHeader.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import { fetchDepartmentRequest } from '../services/departmentsApi.js';

export default function DepartmentDetailsPage() {
  const { id } = useParams();
  const [department, setDepartment] = useState(null);
  const [roster, setRoster] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchDepartmentRequest(id)
      .then((data) => {
        setDepartment(data.department);
        setRoster(data.roster || []);
      })
      .catch((requestError) => setError(requestError.response?.data?.message || 'Failed to load department.'));
  }, [id]);

  if (error) return <AlertBanner variant="error" message={error} />;
  if (!department) return <div className="p-6 text-on-surface-variant">Loading department...</div>;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={department.name}
        subtitle={`Department Lead: ${department.manager?.fullName || 'Not assigned'}${department.location ? ` · ${department.location}` : ''}`}
        badge={<StatusBadge status={department.status} />}
        actions={<Link to="/departments" className="rounded border border-outline px-4 py-2.5">Back</Link>}
      />
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface-container border border-outline rounded-md p-5">
          <div className="text-label-sm text-on-surface-variant uppercase">Total Active Headcount</div>
          <div className="mt-2 font-headline text-headline-md tabular-nums">{department.activeHeadcount || 0} Staff</div>
        </div>
        <div className="bg-surface-container border border-outline rounded-md p-5">
          <div className="text-label-sm text-on-surface-variant uppercase">Department Code</div>
          <div className="mt-2 font-mono text-mono-sm">{department.code || '—'}</div>
        </div>
        <div className="bg-surface-container border border-outline rounded-md p-5">
          <div className="text-label-sm text-on-surface-variant uppercase">Department Manager</div>
          <div className="mt-2 font-title text-title-lg">{department.manager?.fullName || 'Not assigned'}</div>
        </div>
      </section>
      <section className="bg-surface-container border border-outline rounded-md shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-outline">
          <h2 className="font-title text-title-lg">Department Roster</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left">
            <thead className="bg-surface-container-low border-b border-outline">
              <tr>
                {['Emp ID', 'Name', 'Role', 'Location', 'Status', ''].map((label) => (
                  <th key={label} className="px-4 py-3 font-label text-label-sm uppercase">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {roster.map((employee) => (
                <tr key={employee.id}>
                  <td className="px-4 py-3.5 font-mono text-mono-sm">{employee.employeeCode}</td>
                  <td className="px-4 py-3.5 font-title text-title-md">{employee.fullName}</td>
                  <td className="px-4 py-3.5">{employee.designation}</td>
                  <td className="px-4 py-3.5 text-on-surface-variant">{employee.location || '—'}</td>
                  <td className="px-4 py-3.5"><StatusBadge status={employee.status} /></td>
                  <td className="px-4 py-3.5 text-right"><Link to={`/employees/${employee.id}`} className="text-primary">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
