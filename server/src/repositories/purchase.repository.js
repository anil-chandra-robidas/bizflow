import { query } from '../config/db.js';

export async function findPurchaseById(companyId,purchaseId,client=null,{forUpdate=false}={}) {
 const runner=client||{query};
 const lock=forUpdate?'FOR UPDATE OF p':'';
 const {rows}=await runner.query(
 `SELECT p.*, s.company_name AS supplier_name,s.payment_terms
  FROM purchases p JOIN suppliers s ON s.id=p.supplier_id AND s.company_id=p.company_id
  WHERE p.id=$1 AND p.company_id=$2 AND p.deleted_at IS NULL ${lock} LIMIT 1`,
 [purchaseId,companyId]);
 return rows[0]||null;
}
export async function findPurchaseItems(companyId,purchaseId,client=null,{forUpdate=false}={}) {
 const runner=client||{query};
 const lock=forUpdate?'FOR UPDATE OF pi':'';
 const {rows}=await runner.query(
 `SELECT pi.* FROM purchase_items pi
  WHERE pi.purchase_id=$1 AND pi.company_id=$2
  ORDER BY pi.id ASC ${lock}`,
 [purchaseId,companyId]);
 return rows;
}
export async function findReceiptEvent(client,companyId,key) {
 const {rows}=await client.query(
 `SELECT * FROM purchase_receipt_events WHERE company_id=$1 AND idempotency_key=$2 LIMIT 1`,
 [companyId,key]);
 return rows[0]||null;
}

export async function findPaymentEvent(client,companyId,key) {
 const {rows}=await client.query(
 `SELECT * FROM purchase_payment_events WHERE company_id=$1 AND idempotency_key=$2 LIMIT 1`,
 [companyId,key]);
 return rows[0]||null;
}
