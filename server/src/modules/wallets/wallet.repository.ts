import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';

export interface WalletAccount {
  id: string;
  ownerType: 'user' | 'organisation';
  ownerUserId: string | null;
  ownerOrganisationId: string | null;
  purpose: 'customer' | 'provider' | 'property_owner';
  propertyId: string | null;
  currency: 'KES';
  status: 'active' | 'frozen' | 'closed';
}

export async function findAccountById(id: string): Promise<WalletAccount | undefined> {
  const r = await pool.query<WalletAccount>(
    `SELECT id, owner_type AS "ownerType", owner_user_id AS "ownerUserId",
            owner_organisation_id AS "ownerOrganisationId", purpose, property_id AS "propertyId",
            currency, status
       FROM wallet_accounts WHERE id = $1`,
    [id],
  );
  return r.rows[0];
}

export async function findOrCreateAccount(
  client: PoolClient,
  input: {
    ownerType: 'user' | 'organisation';
    ownerUserId: string | null;
    ownerOrganisationId: string | null;
    purpose: 'customer' | 'provider' | 'property_owner';
    propertyId: string | null;
  },
): Promise<WalletAccount> {
  const r = await client.query<WalletAccount>(
    `INSERT INTO wallet_accounts (
       owner_type, owner_user_id, owner_organisation_id, purpose, property_id, currency, status
     ) VALUES ($1,$2,$3,$4,$5,'KES','active')
     ON CONFLICT DO NOTHING
     RETURNING id, owner_type AS "ownerType", owner_user_id AS "ownerUserId",
       owner_organisation_id AS "ownerOrganisationId", purpose,
       property_id AS "propertyId", currency, status`,
    [input.ownerType, input.ownerUserId, input.ownerOrganisationId, input.purpose, input.propertyId],
  );
  if (r.rows[0]) return r.rows[0];

  const existing = await client.query<WalletAccount>(
    input.ownerType === 'user'
      ? `SELECT id, owner_type AS "ownerType", owner_user_id AS "ownerUserId",
                owner_organisation_id AS "ownerOrganisationId", purpose,
                property_id AS "propertyId", currency, status
           FROM wallet_accounts
          WHERE owner_type='user' AND owner_user_id=$1 AND purpose=$2
            AND currency='KES' AND status='active'
            ${input.propertyId ? 'AND property_id=$3' : 'AND property_id IS NULL'}
          LIMIT 1`
      : `SELECT id, owner_type AS "ownerType", owner_user_id AS "ownerUserId",
                owner_organisation_id AS "ownerOrganisationId", purpose,
                property_id AS "propertyId", currency, status
           FROM wallet_accounts
          WHERE owner_type='organisation' AND owner_organisation_id=$1 AND purpose=$2
            AND currency='KES' AND status='active'
            ${input.propertyId ? 'AND property_id=$3' : 'AND property_id IS NULL'}
          LIMIT 1`,
    input.propertyId ? [input.ownerType === 'user' ? input.ownerUserId : input.ownerOrganisationId, input.purpose, input.propertyId] : [input.ownerType === 'user' ? input.ownerUserId : input.ownerOrganisationId, input.purpose],
  );
  if (!existing.rows[0]) throw new Error('Wallet account could not be resolved');
  return existing.rows[0];
}

export async function balance(walletAccountId: string) {
  const r = await pool.query<{ balanceClass: string; balance: string }>(
    `SELECT balance_class AS "balanceClass",
            COALESCE(SUM(CASE WHEN direction IN ('credit','correction') THEN amount
                              WHEN direction='debit' THEN -amount ELSE 0 END),0)::text AS balance
       FROM wallet_ledger_entries
      WHERE wallet_account_id=$1
      GROUP BY balance_class`,
    [walletAccountId],
  );
  const pending = r.rows.find((row) => row.balanceClass === 'pending')?.balance ?? '0';
  const available = r.rows.find((row) => row.balanceClass === 'available')?.balance ?? '0';
  return { currency: 'KES', pendingMinor: BigInt(pending), availableMinor: BigInt(available) };
}

export async function entries(walletAccountId: string, limit: number, offset: number) {
  const r = await pool.query(
    `SELECT id, direction, balance_class AS "balanceClass", amount,
            currency, transaction_type AS "transactionType",
            source_type AS "sourceType", source_event_id AS "sourceEventId",
            CASE
              WHEN balance_class = 'pending' THEN 'pending'
              WHEN reversal_of_entry_id IS NOT NULL THEN 'reversed'
              ELSE 'completed'
            END AS "status",
            CASE
              WHEN metadata ? 'providerReceipt'
                THEN metadata->>'providerReceipt'
              ELSE NULL
            END AS "providerReference",
            reversal_of_entry_id AS "reversalOfEntryId",
            general_ledger_entry_id AS "generalLedgerEntryId",
            invoice_id AS "invoiceId", payment_transaction_id AS "paymentTransactionId",
            service_request_id AS "serviceRequestId", property_id AS "propertyId",
            metadata, created_at AS "createdAt"
       FROM wallet_ledger_entries
      WHERE wallet_account_id=$1
      ORDER BY created_at DESC
      LIMIT $2 OFFSET $3`,
    [walletAccountId, limit, offset],
  );
  return r.rows;
}

export async function postEntry(
  client: PoolClient,
  input: {
    walletAccountId: string;
    direction: 'credit' | 'debit';
    balanceClass: 'pending' | 'available';
    amountMinor: bigint;
    transactionType: string;
    sourceType: string;
    sourceEventId: string;
    reversalOfEntryId?: string;
    generalLedgerEntryId?: string;
    invoiceId?: string;
    paymentTransactionId?: string;
    serviceRequestId?: string;
    propertyId?: string;
    metadata?: Record<string, unknown>;
  },
) {
  if (input.direction === 'debit') {
    await client.query(`SELECT id FROM wallet_accounts WHERE id=$1 FOR UPDATE`, [input.walletAccountId]);
    const balance = await client.query<{ balance: string }>(
      `SELECT COALESCE(SUM(
         CASE WHEN direction='credit' THEN amount
              WHEN direction='debit' THEN -amount
              ELSE 0 END),0)::text AS balance
       FROM wallet_ledger_entries
       WHERE wallet_account_id=$1 AND balance_class=$2`,
      [input.walletAccountId, input.balanceClass],
    );
    if (BigInt(balance.rows[0]?.balance ?? '0') < input.amountMinor) {
      throw new Error(`Insufficient wallet ${input.balanceClass} balance`);
    }
  }
  const r = await client.query<{ id: string }>(
    `INSERT INTO wallet_ledger_entries (
       wallet_account_id,direction,balance_class,amount,currency,transaction_type,
       source_type,source_event_id,reversal_of_entry_id,general_ledger_entry_id,
       invoice_id,payment_transaction_id,service_request_id,property_id,metadata
     ) VALUES ($1,$2,$3,$4,'KES',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     ON CONFLICT (wallet_account_id, source_type, source_event_id) DO NOTHING
     RETURNING id`,
    [input.walletAccountId, input.direction, input.balanceClass, input.amountMinor.toString(),
      input.transactionType, input.sourceType, input.sourceEventId,
      input.reversalOfEntryId ?? null, input.generalLedgerEntryId ?? null,
      input.invoiceId ?? null, input.paymentTransactionId ?? null,
      input.serviceRequestId ?? null, input.propertyId ?? null,
      JSON.stringify(input.metadata ?? {})],
  );
  return r.rows[0] ?? null;
}
