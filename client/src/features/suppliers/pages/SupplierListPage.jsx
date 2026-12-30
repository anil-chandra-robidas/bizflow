import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../../../hooks/useAuth.js';
import {fetchSuppliersRequest} from '../services/suppliersApi.js';
import PageHeader from '../../../components/common/PageHeader.jsx';
import DataTable from '../../../components/common/DataTable.jsx';
import FilterBar from '../../../components/common/FilterBar.jsx';
import Pagination from '../../../components/common/Pagination.jsx';
import StatusBadge from '../../../components/common/StatusBadge.jsx';
import {formatCurrency} from '../../../utils/formatters.js';
export default function SupplierListPage(){
 const {company,hasPermission}=useAuth();const [rows,setRows]=useState([]);const [pagination,setPagination]=useState({page:1,totalPages:1,total:0,limit:20});const [search,setSearch]=useState('');const [status,setStatus]=useState('all');const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setLoading(true);fetchSuppliersRequest({search,status,page:pagination.page,limit:20}).then(d=>{if(active){setRows(d.suppliers||[]);setPagination(d.pagination||pagination)}}).finally(()=>active&&setLoading(false));return()=>{active=false}},[search,status,pagination.page]);
 const columns=[{key:'companyName',label:'Supplier',render:r=><Link className="text-primary hover:underline" to={`/suppliers/${r.id}`}>{r.companyName}</Link>},{key:'contactPerson',label:'Contact',render:r=>r.contactPerson||'—'},{key:'phone',label:'Phone',render:r=>r.phone||'—'},{key:'purchaseCount',label:'POs',align:'right',render:r=>r.purchaseCount||0},{key:'outstandingPayable',label:'Payable',align:'right',render:r=>formatCurrency(r.outstandingPayable||0,company?.currencyCode||'USD')},{key:'status',label:'Status',render:r=><StatusBadge status={r.status}/>},{key:'action',label:'',align:'right',render:r=><Link className="text-primary" to={`/suppliers/${r.id}`}>View</Link>}];
 return <div className="flex flex-col gap-6"><PageHeader title="Supplier Directory" subtitle="Manage vendor accounts, purchase history, and outstanding payables." actions={hasPermission('suppliers:create')&&<Link to="/suppliers/new" className="inline-flex items-center gap-2 rounded bg-primary text-on-primary px-4 py-2.5"><span className="material-symbols-outlined">add</span>Add Supplier</Link>}/><FilterBar searchValue={search} onSearchChange={setSearch} searchPlaceholder="Search suppliers..." searchAriaLabel="Search suppliers" filters={<select value={status} onChange={e=>setStatus(e.target.value)} className="rounded border border-outline bg-surface px-3 py-2"><option value="all">All Statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>}/><section className="bg-surface-container border border-outline rounded-md overflow-hidden"><DataTable columns={columns} rows={rows} loading={loading} emptyIcon="local_shipping" emptyTitle="No suppliers found" emptyDescription="Create a supplier or adjust filters."/><Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} limit={pagination.limit} onPageChange={page=>setPagination(p=>({...p,page}))} itemLabel="suppliers"/></section></div>
}
