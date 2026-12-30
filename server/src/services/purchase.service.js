import crypto from 'node:crypto';
import { query,withTransaction } from '../config/db.js';
import { insertActivityLog } from '../repositories/audit.repository.js';
import { insertInventoryTransaction } from '../repositories/inventory.repository.js';
import { findProductById,updateProductStockBalance } from '../repositories/product.repository.js';
import { findPurchaseById,findPurchaseItems,findReceiptEvent,findPaymentEvent } from '../repositories/purchase.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta,parsePaginationParams } from '../utils/pagination.js';

function roundMoney(v){return Number((Math.round((Number(v)+Number.EPSILON)*100)/100).toFixed(2));}
function derivePaymentStatus(total,paid){if(roundMoney(total)<=0||roundMoney(paid)>=roundMoney(total))return 'paid';if(roundMoney(paid)<=0)return 'pending';return 'partial';}
function mapPurchase(row){
 return {id:Number(row.id),companyId:Number(row.company_id),supplierId:Number(row.supplier_id),supplierName:row.supplier_name||null,createdBy:Number(row.created_by),poNumber:row.po_number,orderDate:row.order_date,expectedDate:row.expected_date,receivedAt:row.received_at,warehouseLocation:row.warehouse_location,subtotal:roundMoney(row.subtotal),discountAmount:roundMoney(row.discount_amount),taxAmount:roundMoney(row.tax_amount),grandTotal:roundMoney(row.grand_total),paidAmount:roundMoney(row.paid_amount),outstandingBalance:roundMoney(Math.max(0,Number(row.grand_total)-Number(row.paid_amount))),paymentStatus:row.payment_status,purchaseStatus:row.purchase_status,notes:row.notes,createdAt:row.created_at,updatedAt:row.updated_at};
}
function canonicalHash(purchaseId,mode,items){
 const canonical=JSON.stringify({purchaseId:Number(purchaseId),mode,items:items||[]});
 return crypto.createHash('sha256').update(canonical,'utf8').digest('hex');
}
function canonicalPaymentHash(purchaseId,payload){
 const canonical=JSON.stringify({
  purchaseId:Number(purchaseId),
  amount:Number(payload.amount).toFixed(2),
  paymentMethod:String(payload.paymentMethod),
  referenceNumber:payload.referenceNumber?.trim()||null,
  notes:payload.notes?.trim()||null,
 });
 return crypto.createHash('sha256').update(canonical,'utf8').digest('hex');
}
async function generateNumber(client,companyId,prefix,table,column,unique=false){
 await client.query('SELECT id FROM companies WHERE id=$1 FOR UPDATE',[companyId]);
 const year=new Date().getUTCFullYear();
 const regex=`^${prefix}-[0-9]{4}-[0-9]+$`;
 const r=await client.query(`SELECT COALESCE(MAX(CASE WHEN ${column} ~ $2 THEN NULLIF(SPLIT_PART(${column},'-',3),'')::int END),0)::int AS max_number FROM ${table} WHERE company_id=$1 AND ${column} LIKE $3`,[companyId,regex,`${prefix}-${year}-%`]);
 return `${prefix}-${year}-${String(Number(r.rows[0].max_number||0)+1).padStart(4,'0')}`;
}

export async function getPurchasesOverview(companyId){
 const summary=await query(`SELECT
   COALESCE(SUM(grand_total) FILTER (WHERE deleted_at IS NULL),0)::numeric AS total_purchases,
   COUNT(*) FILTER (WHERE deleted_at IS NULL AND purchase_status IN ('ordered','partial_received'))::int AS open_orders,
   COALESCE(SUM(GREATEST(grand_total-paid_amount,0)) FILTER (WHERE deleted_at IS NULL AND purchase_status<> 'cancelled'),0)::numeric AS outstanding_payables
  FROM purchases WHERE company_id=$1`,[companyId]);
 const recent=await query(`SELECT p.*,s.company_name AS supplier_name FROM purchases p JOIN suppliers s ON s.id=p.supplier_id AND s.company_id=p.company_id WHERE p.company_id=$1 AND p.deleted_at IS NULL ORDER BY p.created_at DESC,p.id DESC LIMIT 10`,[companyId]);
 return {summary:{totalPurchases:roundMoney(summary.rows[0].total_purchases),openOrders:Number(summary.rows[0].open_orders),outstandingPayables:roundMoney(summary.rows[0].outstanding_payables)},recentPurchases:recent.rows.map(mapPurchase)};
}
export async function getPurchases(companyId,params){
 const {page,limit,offset}=parsePaginationParams(params,{defaultLimit:20,maxLimit:100});
 const conditions=['p.company_id=$1','p.deleted_at IS NULL'];const values=[companyId];
 if(params.search){values.push(`%${params.search}%`);const n=values.length;conditions.push(`(p.po_number ILIKE $${n} OR s.company_name ILIKE $${n})`);}
 if(params.supplierId){values.push(Number(params.supplierId));conditions.push(`p.supplier_id=$${values.length}`);}
 if(params.purchaseStatus&&params.purchaseStatus!=='all'){values.push(params.purchaseStatus);conditions.push(`p.purchase_status=$${values.length}`);}
 if(params.paymentStatus&&params.paymentStatus!=='all'){values.push(params.paymentStatus);conditions.push(`p.payment_status=$${values.length}`);}
 if(params.startDate){values.push(params.startDate);conditions.push(`p.order_date>= $${values.length}::date`);}
 if(params.endDate){values.push(params.endDate);conditions.push(`p.order_date<= $${values.length}::date`);}
 const sortMap={poNumber:'p.po_number',orderDate:'p.order_date',grandTotal:'p.grand_total',paymentStatus:'p.payment_status',purchaseStatus:'p.purchase_status',createdAt:'p.created_at'};
 const sort=sortMap[params.sortBy]||sortMap.createdAt,direction=params.sortOrder==='asc'?'ASC':'DESC';
 const where=conditions.join(' AND ');
 const count=await query(`SELECT COUNT(*)::int total FROM purchases p JOIN suppliers s ON s.id=p.supplier_id AND s.company_id=p.company_id WHERE ${where}`,values);
 values.push(limit,offset);
 const {rows}=await query(`SELECT p.*,s.company_name AS supplier_name FROM purchases p JOIN suppliers s ON s.id=p.supplier_id AND s.company_id=p.company_id WHERE ${where} ORDER BY ${sort} ${direction},p.id DESC LIMIT $${values.length-1} OFFSET $${values.length}`,values);
 return {purchases:rows.map(mapPurchase),pagination:buildPaginationMeta(count.rows[0].total,page,limit)};
}
export async function getPurchaseDetails(companyId,purchaseId){
 const purchase=await findPurchaseById(companyId,purchaseId);if(!purchase)throw new AppError('Purchase not found.',404);
 const items=await findPurchaseItems(companyId,purchaseId);
 const payments=await query(`SELECT id,payment_number,payment_type,amount,payment_method,payment_date,reference_number,status,notes,created_at FROM payments WHERE company_id=$1 AND purchase_id=$2 AND status<> 'voided' ORDER BY payment_date DESC,id DESC`,[companyId,purchaseId]);
 return {...mapPurchase(purchase),items:items.map(i=>({id:Number(i.id),purchaseId:Number(i.purchase_id),productId:Number(i.product_id),productName:i.product_name,sku:i.sku,quantity:Number(i.quantity),receivedQuantity:Number(i.received_quantity),remainingQuantity:Number(i.quantity)-Number(i.received_quantity),unitCost:roundMoney(i.unit_cost),lineTotal:roundMoney(i.line_total)})),payments:payments.rows.map(p=>({id:Number(p.id),paymentNumber:p.payment_number,amount:roundMoney(p.amount),paymentMethod:p.payment_method,paymentDate:p.payment_date,referenceNumber:p.reference_number,status:p.status,notes:p.notes,createdAt:p.created_at}))};
}

export async function createPurchase(companyId,userId,payload,auditMeta={}){
 const seen=new Set();
 for(const item of payload.items){const id=Number(item.productId);if(seen.has(id))throw new AppError('Duplicate product in purchase items.',400);seen.add(id);}
 return withTransaction(async client=>{
  const companyRow=await client.query('SELECT id,default_tax_rate FROM companies WHERE id=$1 FOR UPDATE',[companyId]);
  const supplier=await client.query(`SELECT * FROM suppliers WHERE id=$1 AND company_id=$2 AND deleted_at IS NULL AND status='active' FOR UPDATE`,[Number(payload.supplierId),companyId]);
  if(!supplier.rows.length)throw new AppError('Supplier not found or inactive.',404);
  const sorted=[...payload.items].sort((a,b)=>Number(a.productId)-Number(b.productId));
  const calculated=[];let subtotal=0;
  for(const item of sorted){
   const product=await findProductById(companyId,Number(item.productId),client,{forUpdate:true});
   if(!product)throw new AppError(`Product ${item.productId} not found.`,404);
   if(product.status!=='active')throw new AppError(`Product ${product.name} is inactive.`,409);
   const qty=Number(item.quantity);if(!Number.isInteger(qty)||qty<1)throw new AppError(`Invalid quantity for ${product.name}.`,400);
   const unitCost=roundMoney(product.purchase_price),line=roundMoney(unitCost*qty);
   subtotal=roundMoney(subtotal+line);calculated.push({product,qty,unitCost,line});
  }
  const discount=roundMoney(payload.discountAmount||0);
  if(discount<0||discount>subtotal)throw new AppError('Invalid purchase discount amount.',400);
  const taxable=roundMoney(subtotal-discount);if(taxable<0)throw new AppError('Invalid purchase subtotal.',400);
  const taxRate=roundMoney(companyRow.rows[0]?.default_tax_rate||0);
  const tax=roundMoney(taxable*(taxRate/100));
  const grand=roundMoney(taxable+tax);
  const po=await generateNumber(client,companyId,'PO','purchases','po_number');
  const orderDate=payload.orderDate||new Date().toISOString().slice(0,10);
  const expectedDate=payload.expectedDate||null;
  if(expectedDate&&expectedDate<orderDate)throw new AppError('Expected date cannot be before order date.',400);
  const warehouse=payload.warehouseLocation?String(payload.warehouseLocation).trim():'Main Warehouse';
  const purchase=await client.query(`INSERT INTO purchases(company_id,supplier_id,created_by,po_number,order_date,expected_date,warehouse_location,subtotal,discount_amount,tax_amount,grand_total,paid_amount,payment_status,purchase_status,notes)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0,'pending','ordered',$12) RETURNING *`,
   [companyId,Number(payload.supplierId),userId,po,orderDate,expectedDate,warehouse,subtotal,discount,tax,grand,payload.notes?.trim()||null]);
  const p=purchase.rows[0];
  for(const line of calculated){
   await client.query(`INSERT INTO purchase_items(company_id,purchase_id,product_id,product_name,sku,quantity,received_quantity,unit_cost,line_total)
    VALUES($1,$2,$3,$4,$5,$6,0,$7,$8)`,
    [companyId,p.id,line.product.id,line.product.name,line.product.sku,line.qty,line.unitCost,line.line]);
  }
  await insertActivityLog(client,{companyId,userId,action:'purchase.created',entityType:'purchase',entityId:p.id,description:`Created purchase ${po}`,newValues:{poNumber:po,grandTotal:grand},...auditMeta});
  return {purchase:await getPurchaseDetailsInside(client,companyId,p.id)};
 });
}
async function getPurchaseDetailsInside(client,companyId,purchaseId){
 const p=await findPurchaseById(companyId,purchaseId,client);const items=await findPurchaseItems(companyId,purchaseId,client);
 return {...mapPurchase(p),items:items.map(i=>({id:Number(i.id),productId:Number(i.product_id),productName:i.product_name,sku:i.sku,quantity:Number(i.quantity),receivedQuantity:Number(i.received_quantity),remainingQuantity:Number(i.quantity)-Number(i.received_quantity),unitCost:roundMoney(i.unit_cost),lineTotal:roundMoney(i.line_total)})),payments:[]};
}

export async function updatePurchaseStatus(companyId,userId,purchaseId,nextStatus,auditMeta={}){
 return withTransaction(async client=>{
  const p=await findPurchaseById(companyId,purchaseId,client,{forUpdate:true});if(!p)throw new AppError('Purchase not found.',404);
  if(p.purchase_status==='draft'&&nextStatus==='ordered'){}
  else if(p.purchase_status==='ordered'&&nextStatus==='cancelled'){}
  else if(p.purchase_status==='draft'&&nextStatus==='cancelled'){}
  else throw new AppError('Invalid purchase status transition.',409);
  const r=await client.query(`UPDATE purchases SET purchase_status=$1,updated_at=NOW() WHERE id=$2 AND company_id=$3 RETURNING *`,[nextStatus,purchaseId,companyId]);
  await insertActivityLog(client,{companyId,userId,action:'purchase.status_changed',entityType:'purchase',entityId:purchaseId,description:`Changed purchase ${p.po_number} status to ${nextStatus}`,oldValues:{purchaseStatus:p.purchase_status},newValues:{purchaseStatus:nextStatus},...auditMeta});
  return mapPurchase({...r.rows[0],supplier_name:p.supplier_name});
 });
}

async function receivePurchaseTransaction(companyId,userId,purchaseId,idempotencyKey,payload,auditMeta={}){
 if(!idempotencyKey||!/^[A-Za-z0-9._~-]{1,128}$/.test(idempotencyKey))throw new AppError('A valid Idempotency-Key header is required.',400);
 return withTransaction(async client=>{
  const p=await findPurchaseById(companyId,purchaseId,client,{forUpdate:true});if(!p)throw new AppError('Purchase not found.',404);
  const items=await findPurchaseItems(companyId,purchaseId,client,{forUpdate:true});
  const targetProductIds=[...new Set(items.map(i=>Number(i.product_id)))].sort((a,b)=>a-b);
  const lockedProducts=new Map();
  for(const productId of targetProductIds){
   const product=await findProductById(companyId,productId,client,{forUpdate:true});
   if(!product)throw new AppError('Purchase product not found.',404);
   lockedProducts.set(productId,product);
  }
  const full=payload.receiveAll===true;
  let canonicalItems=[];
  if(full) canonicalItems=[];
  else{
   if(!Array.isArray(payload.items)||payload.items.length===0)throw new AppError('At least one receive line is required.',400);
   canonicalItems=payload.items.map(i=>({purchaseItemId:Number(i.purchaseItemId),receivedQuantity:Number(i.receivedQuantity)})).sort((a,b)=>a.purchaseItemId-b.purchaseItemId);
   const seen=new Set();for(const i of canonicalItems){if(seen.has(i.purchaseItemId))throw new AppError('Duplicate purchase item in receive payload.',400);seen.add(i.purchaseItemId);}
  }
  const mode=full?'full':'partial',hash=canonicalHash(purchaseId,mode,canonicalItems);
  const prior=await findReceiptEvent(client,companyId,idempotencyKey);
  if(prior){
   if(prior.request_hash!==hash)throw new AppError('Idempotency-Key was already used with a different payload.',409);
   return {status:Number(prior.response_status),body:prior.response_body};
  }
  if(p.purchase_status==='draft'||p.purchase_status==='cancelled'||p.purchase_status==='received')throw new AppError('Purchase is not in a receiveable state.',409);
  const ledger=[];
  if(full){
   for(const i of items){
    const remaining=Number(i.quantity)-Number(i.received_quantity);if(remaining<=0)continue;
    const product=lockedProducts.get(Number(i.product_id));if(!product)throw new AppError('Purchase product not found.',404);
    const before=Number(product.stock_quantity),after=before+remaining;
    await updateProductStockBalance(client,companyId,Number(i.product_id),after);
    await client.query(`UPDATE purchase_items SET received_quantity=$1 WHERE id=$2 AND company_id=$3`,[i.quantity,i.id,companyId]);
    ledger.push({productId:Number(i.product_id),quantityChange:remaining,quantityBefore:before,quantityAfter:after});
   }
   await client.query(`UPDATE purchases SET purchase_status='received',received_at=NOW(),updated_at=NOW() WHERE id=$1 AND company_id=$2`,[purchaseId,companyId]);
  }else{
   const byId=new Map(items.map(i=>[Number(i.id),i]));
   for(const c of canonicalItems){
    const i=byId.get(c.purchaseItemId);if(!i)throw new AppError('Purchase item not found.',404);
    const remaining=Number(i.quantity)-Number(i.received_quantity);
    if(!Number.isInteger(c.receivedQuantity)||c.receivedQuantity<0||c.receivedQuantity>remaining)throw new AppError('Received quantity exceeds remaining quantity.',409);
   }
   let receivedSomething=false;
   for(const c of canonicalItems){
    if(c.receivedQuantity===0)continue;
    receivedSomething=true;const i=byId.get(c.purchaseItemId);
    const product=lockedProducts.get(Number(i.product_id));if(!product)throw new AppError('Purchase product not found.',404);
    const before=Number(product.stock_quantity),after=before+c.receivedQuantity;
    await updateProductStockBalance(client,companyId,Number(i.product_id),after);
    await client.query(`UPDATE purchase_items SET received_quantity=received_quantity+$1 WHERE id=$2 AND company_id=$3`,[c.receivedQuantity,i.id,companyId]);
    ledger.push({productId:Number(i.product_id),quantityChange:c.receivedQuantity,quantityBefore:before,quantityAfter:after});
   }
   if(receivedSomething){
    const totals=await client.query(`SELECT bool_and(received_quantity=quantity) AS all_received FROM purchase_items WHERE purchase_id=$1 AND company_id=$2`,[purchaseId,companyId]);
    if(totals.rows[0].all_received){
     await client.query(`UPDATE purchases SET purchase_status='received',received_at=NOW(),updated_at=NOW() WHERE id=$1 AND company_id=$2`,[purchaseId,companyId]);
    }else{
     await client.query(`UPDATE purchases SET purchase_status='partial_received',updated_at=NOW() WHERE id=$1 AND company_id=$2`,[purchaseId,companyId]);
    }
   }
  }
  for(const l of ledger){
   await insertInventoryTransaction(client,{companyId,productId:l.productId,createdBy:userId,transactionType:'purchase_in',quantityChange:l.quantityChange,quantityBefore:l.quantityBefore,quantityAfter:l.quantityAfter,referenceType:'purchase',referenceId:purchaseId,referenceCode:p.po_number,warehouseLocation:p.warehouse_location,notes:`Goods receipt for purchase ${p.po_number}`});
  }
  await insertActivityLog(client,{companyId,userId,action:'purchase.received',entityType:'purchase',entityId:purchaseId,description:`Recorded goods receipt for ${p.po_number}`,newValues:{mode,ledgerCount:ledger.length},...auditMeta});
  const detail=await getPurchaseDetailsInside(client,companyId,purchaseId);
  const body={success:true,message:'Goods receipt recorded successfully.',data:detail};
  await client.query(`INSERT INTO purchase_receipt_events(company_id,purchase_id,created_by,idempotency_key,request_hash,response_status,response_body)
   VALUES($1,$2,$3,$4,$5,200,$6::jsonb)`,
   [companyId,purchaseId,userId,idempotencyKey,hash,JSON.stringify(body)]);
  return {status:200,body};
 });
}

export async function receivePurchase(companyId,userId,purchaseId,idempotencyKey,payload,auditMeta={}){
try {
 return await receivePurchaseTransaction(companyId,userId,purchaseId,idempotencyKey,payload,auditMeta);
} catch(error) {
 if(error?.code==='23505') {
  const {rows}=await query(`SELECT request_hash,response_status,response_body FROM purchase_receipt_events WHERE company_id=$1 AND idempotency_key=$2 LIMIT 1`,[companyId,idempotencyKey]);
  if(rows.length){
   const full=payload.receiveAll===true;
   const canonicalItems=full?[]: (Array.isArray(payload.items)?payload.items.map(i=>({purchaseItemId:Number(i.purchaseItemId),receivedQuantity:Number(i.receivedQuantity)})).sort((a,b)=>a.purchaseItemId-b.purchaseItemId):[]);
   const hash=canonicalHash(purchaseId,full?'full':'partial',canonicalItems);
   if(rows[0].request_hash===hash) return {status:Number(rows[0].response_status),body:rows[0].response_body};
  }
  throw new AppError('Idempotency-Key was already used with a different payload.',409);
 }
 throw error;
}
}

async function recordPurchasePaymentTransaction(companyId,userId,purchaseId,idempotencyKey,payload,auditMeta={}){
 if(!idempotencyKey||!/^[A-Za-z0-9._~-]{1,128}$/.test(idempotencyKey)){
  throw new AppError('A valid Idempotency-Key header is required.',400);
 }
 return withTransaction(async client=>{
  await client.query('SELECT id FROM companies WHERE id=$1 FOR UPDATE',[companyId]);
  const p=await findPurchaseById(companyId,purchaseId,client,{forUpdate:true});if(!p)throw new AppError('Purchase not found.',404);
  if(p.purchase_status==='cancelled')throw new AppError('Cannot pay a cancelled purchase.',409);
  const amount=roundMoney(payload.amount);if(amount<=0)throw new AppError('Payment amount must be positive.',400);
  const normalizedPayload={
   ...payload,
   amount,
   referenceNumber:payload.referenceNumber?.trim()||null,
   notes:payload.notes?.trim()||null,
  };
  const hash=canonicalPaymentHash(purchaseId,normalizedPayload);
  const prior=await findPaymentEvent(client,companyId,idempotencyKey);
  if(prior){
   if(prior.request_hash!==hash)throw new AppError('Idempotency-Key was already used with a different payload.',409);
   return {status:Number(prior.response_status),body:prior.response_body};
  }
  const paid=roundMoney(p.paid_amount),outstanding=roundMoney(Number(p.grand_total)-paid);
  if(amount>outstanding)throw new AppError('Payment amount exceeds outstanding balance.',409);
  const paymentNumber=await generateNumber(client,companyId,'PAY','payments','payment_number');
  const expenseNumber=await generateNumber(client,companyId,'EXP','expenses','expense_number');
  const payment=await client.query(`INSERT INTO payments(company_id,payment_number,payment_type,purchase_id,sale_id,amount,payment_method,payment_date,reference_number,status,notes,recorded_by)
   VALUES($1,$2,'purchase_payout',$3,NULL,$4,$5,NOW(),$6,'completed',$7,$8) RETURNING *`,
   [companyId,paymentNumber,purchaseId,amount,normalizedPayload.paymentMethod,normalizedPayload.referenceNumber,normalizedPayload.notes,userId]);
  const expense=await client.query(`INSERT INTO expenses(company_id,expense_number,category,title,vendor_name,supplier_id,payment_id,amount,expense_date,payment_method,reference_number,status,notes,recorded_by)
   VALUES($1,$2,'Inventory Purchase',$3,$4,$5,$6,$7,CURRENT_DATE,$8,$9,'paid',$10,$11) RETURNING id`,
   [companyId,expenseNumber,`Purchase Payment ${p.po_number}`,p.supplier_name,p.supplier_id,payment.rows[0].id,amount,normalizedPayload.paymentMethod,normalizedPayload.referenceNumber,normalizedPayload.notes,userId]);
  const newPaid=roundMoney(paid+amount),status=derivePaymentStatus(Number(p.grand_total),newPaid);
  await client.query(`UPDATE purchases SET paid_amount=$1,payment_status=$2,updated_at=NOW() WHERE id=$3 AND company_id=$4`,[newPaid,status,purchaseId,companyId]);
  await insertActivityLog(client,{companyId,userId,action:'purchase.payment_recorded',entityType:'purchase',entityId:purchaseId,description:`Recorded payment ${paymentNumber} for ${p.po_number}`,newValues:{amount:newPaid,paymentStatus:status},...auditMeta});
  const data={payment:{id:Number(payment.rows[0].id),paymentNumber,amount,paymentMethod:normalizedPayload.paymentMethod,referenceNumber:normalizedPayload.referenceNumber,status:'completed'},paidAmount:newPaid,paymentStatus:status,outstandingBalance:roundMoney(Number(p.grand_total)-newPaid)};
  const body={success:true,message:'Payment recorded successfully.',data};
  await client.query(`INSERT INTO purchase_payment_events(company_id,purchase_id,payment_id,expense_id,created_by,idempotency_key,request_hash,response_status,response_body)
   VALUES($1,$2,$3,$4,$5,$6,$7,201,$8::jsonb)`,
   [companyId,purchaseId,payment.rows[0].id,expense.rows[0].id,userId,idempotencyKey,hash,JSON.stringify(body)]);
  return {status:201,body};
 });
}

export async function recordPurchasePayment(companyId,userId,purchaseId,idempotencyKey,payload,auditMeta={}){
 try{
  return await recordPurchasePaymentTransaction(companyId,userId,purchaseId,idempotencyKey,payload,auditMeta);
 }catch(error){
  if(error?.code==='23505'){
   const {rows}=await query(`SELECT request_hash,response_status,response_body FROM purchase_payment_events WHERE company_id=$1 AND idempotency_key=$2 LIMIT 1`,[companyId,idempotencyKey]);
   if(rows.length){
    const normalized={...payload,amount:roundMoney(payload.amount),referenceNumber:payload.referenceNumber?.trim()||null,notes:payload.notes?.trim()||null};
    const hash=canonicalPaymentHash(purchaseId,normalized);
    if(rows[0].request_hash===hash)return {status:Number(rows[0].response_status),body:rows[0].response_body};
     throw new AppError('Idempotency-Key was already used with a different payload.',409);
   }
    throw error;
  }
  throw error;
 }
}
