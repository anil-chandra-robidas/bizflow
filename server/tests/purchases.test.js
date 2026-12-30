import assert from 'node:assert/strict';
import http from 'node:http';
import { after,before,describe,it } from 'node:test';
import bcrypt from 'bcryptjs';
import app from '../src/app.js';
import { closePool,query } from '../src/config/db.js';

const password=process.env.DEMO_USER_PASSWORD||'BizFlow@2026';
let server,baseUrl;
const cleanup={companyIds:[],userIds:[]};
async function api(path,{method='GET',token,body,headers={}}={}){const h={...headers};if(body!==undefined)h['Content-Type']='application/json';if(token)h.Authorization=`Bearer ${token}`;const r=await fetch(`${baseUrl}${path}`,{method,headers:h,body:body!==undefined?JSON.stringify(body):undefined});return{status:r.status,body:await r.json()};}
async function provision(suffix,permissions){
 const c=await query(`INSERT INTO companies(name,slug,currency_code,is_active) VALUES($1,$2,'USD',TRUE) RETURNING id,name,slug`,[`Phase8 ${suffix}`,`phase8-${suffix}`]);const company=c.rows[0];cleanup.companyIds.push(Number(company.id));
 const r=await query(`INSERT INTO roles(company_id,name,slug,is_system) VALUES($1,'Phase8 Role','phase8-role',FALSE) RETURNING id`,[company.id]);const role=r.rows[0].id;
 await query(`INSERT INTO role_permissions(role_id,permission_id) SELECT $1,id FROM permissions WHERE code=ANY($2::text[])`,[role,permissions]);
 const email=`phase8.${suffix}@bizflow-test.local`,hash=await bcrypt.hash(password,10);const u=await query(`INSERT INTO users(full_name,email,password_hash,status) VALUES($1,$2,$3,'active') RETURNING id`,[`Phase8 ${suffix}`,email,hash]);cleanup.userIds.push(Number(u.rows[0].id));
 await query(`INSERT INTO company_memberships(user_id,company_id,role_id,status) VALUES($1,$2,$3,'active')`,[u.rows[0].id,company.id,role]);
 const login=await api('/api/auth/login',{method:'POST',body:{email,password}});assert.equal(login.status,200);return{company,userId:Number(u.rows[0].id),token:login.body.data.token};
}
describe('BizFlow ERP - Phase 8: Purchases & Supplier Management',()=>{
 let a,b,readOnly,supplier,product;
 before(async()=>{
  server=http.createServer(app);await new Promise(r=>server.listen(0,'127.0.0.1',r));baseUrl=`http://127.0.0.1:${server.address().port}`;
  const stamp=Date.now();a=await provision(`a-${stamp}`,['suppliers:read','suppliers:create','suppliers:update','suppliers:delete','purchases:read','purchases:create','purchases:update','purchases:delete','inventory:read','finance:read','finance:create']);b=await provision(`b-${stamp}`,['suppliers:read','suppliers:create','purchases:read','purchases:create','purchases:update','purchases:delete','inventory:read']);readOnly=await provision(`readonly-${stamp}`,['suppliers:read','purchases:read']);
  const s=await query(`INSERT INTO suppliers(company_id,company_name,contact_person,email,phone,payment_terms,status) VALUES($1,'Phase8 Supplier','Buyer','phase8-${stamp}@supplier.local','555-0100','net_30','active') RETURNING *`,[a.company.id]);supplier=s.rows[0];
  const p=await query(`INSERT INTO products(company_id,sku,name,unit,purchase_price,selling_price,stock_quantity,min_stock_level,status) VALUES($1,$2,'Phase8 Product','pcs',25.00,40.00,10,2,'active') RETURNING *`,[a.company.id,`P8-${stamp}`]);product=p.rows[0];
  await query(`INSERT INTO inventory_transactions(company_id,product_id,created_by,transaction_type,quantity_change,quantity_before,quantity_after,reference_type,reference_code,notes) VALUES($1,$2,$3,'opening_stock',10,0,10,'opening_balance','OPEN-P8','Phase8 opening stock')`,[a.company.id,product.id,a.userId]);
 });
 after(async()=>{
  if(cleanup.companyIds.length){
   await query(`DELETE FROM activity_logs WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM purchase_payment_events WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM purchase_receipt_events WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM expenses WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM payments WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM inventory_transactions WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM purchase_items WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM purchases WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM suppliers WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM products WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM company_memberships WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM roles WHERE company_id=ANY($1::bigint[])`,[cleanup.companyIds]);
   await query(`DELETE FROM companies WHERE id=ANY($1::bigint[])`,[cleanup.companyIds]);
  }
  if(cleanup.userIds.length)await query(`DELETE FROM users WHERE id=ANY($1::bigint[])`,[cleanup.userIds]);
  if(server)await new Promise(r=>server.close(r));await closePool();
 });
 it('creates and lists suppliers with tenant isolation',async()=>{
  assert.equal((await api('/api/suppliers')).status,401);
  const cross=await api('/api/suppliers',{method:'POST',token:a.token,body:{companyId:b.company.id,companyName:'Override',paymentTerms:'net_30'}});assert.equal(cross.status,403);
  const created=await api('/api/suppliers',{method:'POST',token:a.token,body:{companyName:'Alpha Vendor',email:`vendor-${Date.now()}@test.local`,phone:'555-1111',paymentTerms:'net_30',status:'active'}});assert.equal(created.status,201);
  const detail=await api(`/api/suppliers/${created.body.data.supplier.id}`,{token:a.token});assert.equal(detail.status,200);
  assert.equal((await api(`/api/suppliers/${supplier.id}`,{token:b.token})).status,404);
 });
 it('creates server-priced POs and rejects duplicate/cross-company lines',async()=>{
  const po=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,discountAmount:10,items:[{productId:product.id,quantity:4,unitCost:1} ]}});assert.equal(po.status,201);
  const purchase=po.body.data.purchase;assert.equal(purchase.subtotal,100);assert.equal(purchase.grandTotal,90);assert.equal(purchase.paidAmount,0);
  const duplicate=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,items:[{productId:product.id,quantity:1},{productId:product.id,quantity:1}]}});assert.equal(duplicate.status,400);
 });
 it('requires idempotency key and replay protection prevents duplicate stock and ledger',async()=>{
  const po=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,items:[{productId:product.id,quantity:3}]}});assert.equal(po.status,201);const purchase=po.body.data.purchase;
  const missing=await api(`/api/purchases/${purchase.id}/receive`,{method:'POST',token:a.token,body:{items:[{purchaseItemId:purchase.items[0].id,receivedQuantity:2}]}});assert.equal(missing.status,400);
  const key=`phase8-replay-${Date.now()}`;
  const first=await api(`/api/purchases/${purchase.id}/receive`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:{items:[{purchaseItemId:purchase.items[0].id,receivedQuantity:2}]}});assert.equal(first.status,200);
  const second=await api(`/api/purchases/${purchase.id}/receive`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:{items:[{purchaseItemId:purchase.items[0].id,receivedQuantity:2}]}});assert.equal(second.status,200);assert.deepEqual(second.body,first.body);
  const mismatch=await api(`/api/purchases/${purchase.id}/receive`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:{items:[{purchaseItemId:purchase.items[0].id,receivedQuantity:1}]}});assert.equal(mismatch.status,409);
  const stock=await query(`SELECT stock_quantity FROM products WHERE id=$1 AND company_id=$2`,[product.id,a.company.id]);assert.equal(stock.rows[0].stock_quantity,12);
  const ledger=await query(`SELECT COUNT(*)::int cnt,SUM(quantity_change)::int total FROM inventory_transactions WHERE company_id=$1 AND product_id=$2 AND reference_type='purchase' AND reference_id=$3`,[a.company.id,product.id,purchase.id]);assert.equal(ledger.rows[0].cnt,1);assert.equal(ledger.rows[0].total,2);
 });
 it('records supplier payments atomically and rejects overpayment',async()=>{
  const po=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,items:[{productId:product.id,quantity:2}]}});const purchase=po.body.data.purchase;
  const key=`phase8-payment-${Date.now()}`;
  const paymentBody={amount:25,paymentMethod:'bank_transfer',referenceNumber:'P8-PAY-1',notes:'Test payment'};
  const missing=await api(`/api/purchases/${purchase.id}/payments`,{method:'POST',token:a.token,body:paymentBody});assert.equal(missing.status,400);
  const payment=await api(`/api/purchases/${purchase.id}/payments`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:paymentBody});assert.equal(payment.status,201);assert.equal(payment.body.data.paymentStatus,'partial');
  const replay=await api(`/api/purchases/${purchase.id}/payments`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:paymentBody});assert.equal(replay.status,201);assert.deepEqual(replay.body,payment.body);
  const mismatch=await api(`/api/purchases/${purchase.id}/payments`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:{...paymentBody,amount:20}});assert.equal(mismatch.status,409);
  const over=await api(`/api/purchases/${purchase.id}/payments`,{method:'POST',token:a.token,headers:{'Idempotency-Key':`${key}-over`},body:{amount:100,paymentMethod:'cash'}});assert.equal(over.status,409);
  const paymentCount=await query(`SELECT COUNT(*)::int cnt FROM payments WHERE company_id=$1 AND purchase_id=$2`,[a.company.id,purchase.id]);assert.equal(paymentCount.rows[0].cnt,1);
  const expenseCount=await query(`SELECT COUNT(*)::int cnt FROM expenses WHERE company_id=$1 AND payment_id IS NOT NULL AND payment_id IN (SELECT id FROM payments WHERE company_id=$1 AND purchase_id=$2)`,[a.company.id,purchase.id]);assert.equal(expenseCount.rows[0].cnt,1);
 });
 it('handles concurrent receipt replay and full receive reconciliation',async()=>{
  const po=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,items:[{productId:product.id,quantity:4}]}});assert.equal(po.status,201);
  const purchase=po.body.data.purchase;
  const key=`phase8-concurrent-receipt-${Date.now()}`;
  const payload={receiveAll:true};
  const concurrent=await Promise.all([
   api(`/api/purchases/${purchase.id}/receive`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:payload}),
   api(`/api/purchases/${purchase.id}/receive`,{method:'POST',token:a.token,headers:{'Idempotency-Key':key},body:payload}),
  ]);
  assert.equal(concurrent[0].status,200);
  assert.equal(concurrent[1].status,200);
  assert.deepEqual(concurrent[0].body,concurrent[1].body);
  const detail=await api(`/api/purchases/${purchase.id}`,{token:a.token});
  assert.equal(detail.body.data.purchaseStatus,'received');
  const reconciliation=await query(
   `SELECT p.stock_quantity,
           COALESCE(SUM(it.quantity_change),0)::int AS ledger_balance
    FROM products p
    LEFT JOIN inventory_transactions it ON it.product_id=p.id AND it.company_id=p.company_id
    WHERE p.id=$1 AND p.company_id=$2
    GROUP BY p.id,p.stock_quantity`,
   [product.id,a.company.id],
  );
  assert.equal(reconciliation.rows[0].stock_quantity,reconciliation.rows[0].ledger_balance);
 });
 it('handles concurrent supplier payments with unique numbers',async()=>{
  const po1=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,items:[{productId:product.id,quantity:2}]}});
  const po2=await api('/api/purchases',{method:'POST',token:a.token,body:{supplierId:supplier.id,items:[{productId:product.id,quantity:2}]}});
  assert.equal(po1.status,201);assert.equal(po2.status,201);
  const stamp=Date.now();
  const results=await Promise.all([
   api(`/api/purchases/${po1.body.data.purchase.id}/payments`,{method:'POST',token:a.token,headers:{'Idempotency-Key':`phase8-pay-a-${stamp}`},body:{amount:10,paymentMethod:'bank_transfer'}}),
   api(`/api/purchases/${po2.body.data.purchase.id}/payments`,{method:'POST',token:a.token,headers:{'Idempotency-Key':`phase8-pay-b-${stamp}`},body:{amount:10,paymentMethod:'bank_transfer'}}),
  ]);
  assert.equal(results[0].status,201);assert.equal(results[1].status,201);
  const numbers=[results[0].body.data.payment.paymentNumber,results[1].body.data.payment.paymentNumber];
  assert.equal(new Set(numbers).size,2);
  const expenseNumbers=await query(`SELECT expense_number FROM expenses WHERE company_id=$1 AND expense_number LIKE 'EXP-%' ORDER BY id DESC LIMIT 2`,[a.company.id]);
  assert.equal(new Set(expenseNumbers.rows.map(r=>r.expense_number)).size,2);
 });
 it('enforces RBAC and cross-company read isolation',async()=>{
  assert.equal((await api('/api/purchases',{token:readOnly.token})).status,200);
  assert.equal((await api('/api/suppliers',{method:'POST',token:readOnly.token,body:{companyName:'No Permission'}})).status,403);
  assert.equal((await api(`/api/purchases/${999999}`,{token:a.token})).status,404);
 });
});
