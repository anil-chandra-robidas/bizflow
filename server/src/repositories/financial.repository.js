export async function findFinancialWriteEvent(client, companyId, actorUserId, idempotencyKey) {
  const result = await client.query(
    `SELECT operation_type, request_hash, response_status, response_body
     FROM financial_write_events
     WHERE company_id = $1
       AND actor_user_id = $2
       AND idempotency_key = $3
     LIMIT 1`,
    [companyId, actorUserId, idempotencyKey],
  );
  return result.rows[0] || null;
}

export async function insertFinancialWriteEvent(client, values) {
  await client.query(
    `INSERT INTO financial_write_events (
       company_id, actor_user_id, operation_type, idempotency_key,
       request_hash, response_status, response_body,
       sale_id, payment_id, income_id, expense_id
     ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)`,
    [
      values.companyId,
      values.actorUserId,
      values.operationType,
      values.idempotencyKey,
      values.requestHash,
      values.responseStatus,
      JSON.stringify(values.responseBody),
      values.saleId || null,
      values.paymentId || null,
      values.incomeId || null,
      values.expenseId || null,
    ],
  );
}
