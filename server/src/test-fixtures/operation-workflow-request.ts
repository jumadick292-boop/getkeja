import { pool } from '../db/pool.js';

export async function insertAcceptedOperationWorkflow(input: {
  customerUserId: string;
  providerUserId: string;
  providerProfileId: string;
  categoryId: string;
  description: string;
  details: Record<string, unknown>;
  serviceCounty: string;
  amount: number;
  validUntil: string;
}): Promise<{ requestId: string; quotationId: string }> {
  const category = await pool.query<{ domain: string }>(
    'SELECT domain FROM service_categories WHERE id = $1',
    [input.categoryId],
  );
  const domain = category.rows[0]?.domain;
  if (!domain) {
    throw new Error(`Operation workflow fixture category "${input.categoryId}" does not exist.`);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const request = await client.query<{ id: string }>(
      `INSERT INTO service_requests
         (category_id, domain, customer_user_id, status, description, details,
          service_county, service_city, service_address, assigned_provider_id, created_by)
       VALUES ($1, $2, $3, 'accepted', $4, $5::jsonb, $6, $7, $8, $9, $3)
       RETURNING id`,
      [
        input.categoryId,
        domain,
        input.customerUserId,
        input.description,
        JSON.stringify(input.details),
        input.serviceCounty,
        input.serviceCounty,
        input.serviceCounty,
        input.providerProfileId,
      ],
    );
    const requestId = request.rows[0]!.id;
    const quotation = await client.query<{ id: string }>(
      `INSERT INTO service_quotations
         (service_request_id, provider_profile_id, status, subtotal_amount, total_amount,
          valid_until, created_by)
       VALUES ($1, $2, 'accepted', $3, $3, $4, $5)
       RETURNING id`,
      [
        requestId,
        input.providerProfileId,
        input.amount,
        input.validUntil,
        input.providerUserId,
      ],
    );
    const quotationId = quotation.rows[0]!.id;
    await client.query(
      'UPDATE service_requests SET accepted_quotation_id = $2 WHERE id = $1',
      [requestId, quotationId],
    );
    await client.query('COMMIT');
    return { requestId, quotationId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
