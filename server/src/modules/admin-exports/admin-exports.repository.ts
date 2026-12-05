import { pool } from "../../db/pool.js";

export async function walletAccounts(limit: number, offset: number) {
  const result = await pool.query(
    `SELECT wa.id, wa.owner_type AS "ownerType", wa.purpose,
            wa.property_id AS "propertyId", wa.currency, wa.status,
            COALESCE(SUM(CASE
              WHEN le.balance_class = 'available' AND le.direction IN ('credit','correction') THEN le.amount
              WHEN le.balance_class = 'available' AND le.direction = 'debit' THEN -le.amount
              ELSE 0
            END), 0)::numeric / 100 AS "availableBalance",
            COALESCE(SUM(CASE
              WHEN le.balance_class = 'pending' AND le.direction IN ('credit','correction') THEN le.amount
              WHEN le.balance_class = 'pending' AND le.direction = 'debit' THEN -le.amount
              ELSE 0
            END), 0)::numeric / 100 AS "pendingBalance",
            wa.created_at AS "createdAt"
       FROM wallet_accounts wa
       LEFT JOIN wallet_ledger_entries le ON le.wallet_account_id = wa.id
      GROUP BY wa.id
      ORDER BY wa.created_at DESC, wa.id
      LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return result.rows;
}

export async function walletLedger(limit: number, offset: number) {
  const result = await pool.query(
    `SELECT id, direction, balance_class AS "balanceClass", amount, currency,
            transaction_type AS "transactionType", source_type AS "sourceType",
            invoice_id AS "invoiceId", payment_transaction_id AS "paymentTransactionId",
            property_id AS "propertyId", created_at AS "createdAt"
       FROM wallet_ledger_entries
      ORDER BY created_at DESC, id
      LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
  return result.rows;
}

export async function moderationHistory(
  limit: number,
  offset: number,
  fromDate?: string,
  toDate?: string,
) {
  const result = await pool.query(
    `SELECT r.id, r.listing_id AS "listingId", l.title AS "listingTitle",
            r.decision, r.reason, r.created_at AS "createdAt"
       FROM listing_moderation_reviews r
       JOIN property_listings l ON l.id = r.listing_id
      WHERE ($1::date IS NULL OR r.created_at >= $1::date)
        AND ($2::date IS NULL OR r.created_at < ($2::date + INTERVAL '1 day'))
      ORDER BY r.created_at DESC, r.id
      LIMIT $3 OFFSET $4`,
    [fromDate ?? null, toDate ?? null, limit, offset],
  );
  return result.rows;
}
