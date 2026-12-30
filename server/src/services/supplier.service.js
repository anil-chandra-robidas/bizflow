import { withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import { archiveSupplier, findSupplierById, findSupplierDetail, findSuppliers, insertSupplier, updateSupplier } from '../repositories/supplier.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePaginationParams } from '../utils/pagination.js';
import { query } from '../config/db.js';

function roundMoney(v) { return Number((Math.round((Number(v)+Number.EPSILON)*100)/100).toFixed(2)); }
function mapSupplier(row) {
  return {
    id:Number(row.id), companyId:Number(row.company_id), companyName:row.company_name,
    contactPerson:row.contact_person, email:row.email, phone:row.phone, address:row.address,
    taxNumber:row.tax_number, paymentTerms:row.payment_terms, status:row.status, notes:row.notes,
    totalPurchases: row.total_purchases === undefined ? undefined : roundMoney(row.total_purchases),
    outstandingPayable: row.outstanding_payable === undefined ? undefined : roundMoney(row.outstanding_payable),
    purchaseCount: row.purchase_count === undefined ? undefined : Number(row.purchase_count),
    createdAt:row.created_at, updatedAt:row.updated_at,
  };
}
function normalizePayload(payload) {
  const email = payload.email ? payload.email.trim().toLowerCase() || null : null;
  return {
    companyName:String(payload.companyName||'').trim(),
    contactPerson:payload.contactPerson?.trim() || null,
    email,
    phone:payload.phone?.trim() || null,
    address:payload.address?.trim() || null,
    taxNumber:payload.taxNumber?.trim() || null,
    paymentTerms:payload.paymentTerms || 'net_30',
    status:payload.status || 'active',
    notes:payload.notes?.trim() || null,
  };
}
async function rejectDuplicateEmail(companyId,email,excludeId=null) {
  if (!email) return;
  const r=await query(`SELECT id FROM suppliers WHERE company_id=$1 AND deleted_at IS NULL AND LOWER(email)=LOWER($2) AND ($3::bigint IS NULL OR id<>$3) LIMIT 1`,
    [companyId,email,excludeId]);
  if(r.rows.length) throw new AppError('An active supplier with this email already exists.',409);
}
export async function listSuppliers(companyId,params) {
  const {page,limit,offset}=parsePaginationParams(params,{defaultLimit:20,maxLimit:100});
  const {rows,total}=await findSuppliers(companyId,{...params,page,limit,offset});
  return {suppliers:rows.map(mapSupplier),pagination:buildPaginationMeta(total,page,limit)};
}
export async function getSupplierDetail(companyId,supplierId) {
  const found=await findSupplierDetail(companyId,supplierId);
  if(!found) throw new AppError('Supplier not found.',404);
  return {supplier:{...mapSupplier(found.supplier),totalPurchases:roundMoney(found.summary.total_purchases),outstandingPayable:roundMoney(found.summary.outstanding_payable),purchaseCount:Number(found.summary.purchase_count)},
    purchaseHistory:found.history.map(p=>({id:Number(p.id),poNumber:p.po_number,orderDate:p.order_date,grandTotal:roundMoney(p.grand_total),paidAmount:roundMoney(p.paid_amount),paymentStatus:p.payment_status,purchaseStatus:p.purchase_status,createdAt:p.created_at}))};
}
export async function createSupplier(companyId,userId,payload,auditMeta={}) {
  const data=normalizePayload(payload);
  if(!data.companyName) throw new AppError('Supplier company name is required.',400);
  await rejectDuplicateEmail(companyId,data.email);
  return withTransaction(async client=>{
    const existing=await findSupplierById(companyId,0,client);
    void existing;
    const supplier=await insertSupplier(client,{companyId,...data});
    await insertActivityLog(client,{companyId,userId:userId,action:'supplier.created',entityType:'supplier',entityId:supplier.id,description:`Created supplier ${supplier.company_name}`,newValues:{companyName:supplier.company_name},...auditMeta});
    return mapSupplier(supplier);
  });
}
export async function updateSupplierService(companyId,userId,supplierId,payload,auditMeta={}) {
  return withTransaction(async client=>{
    const old=await findSupplierById(companyId,supplierId,client,{forUpdate:true});
    if(!old) throw new AppError('Supplier not found.',404);
    const data=normalizePayload(payload);
    await rejectDuplicateEmail(companyId,data.email,supplierId);
    const supplier=await updateSupplier(client,companyId,supplierId,data);
    await insertActivityLog(client,{companyId,userId,action:'supplier.updated',entityType:'supplier',entityId:supplier.id,description:`Updated supplier ${supplier.company_name}`,oldValues:{status:old.status},newValues:{status:supplier.status},...auditMeta});
    return mapSupplier(supplier);
  });
}
export async function archiveSupplierService(companyId,userId,supplierId,auditMeta={}) {
  return withTransaction(async client=>{
    const old=await findSupplierById(companyId,supplierId,client,{forUpdate:true});
    if(!old) throw new AppError('Supplier not found.',404);
    const active=await client.query(`SELECT 1 FROM purchases WHERE company_id=$1 AND supplier_id=$2 AND purchase_status IN ('draft','ordered','partial_received') AND deleted_at IS NULL LIMIT 1`,[companyId,supplierId]);
    if(active.rows.length) throw new AppError('Supplier with active purchase orders cannot be archived.',409);
    const supplier=await archiveSupplier(client,companyId,supplierId);
    await insertActivityLog(client,{companyId,userId,action:'supplier.archived',entityType:'supplier',entityId:supplier.id,description:`Archived supplier ${supplier.company_name}`,oldValues:{status:old.status},newValues:{deleted:true},...auditMeta});
    return {id:Number(supplier.id)};
  });
}
