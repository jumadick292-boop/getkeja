import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import { postJournal } from '../rms/finance/ledger.repository.js';
import * as authz from '../auth/authorization.service.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors.js';

const PAYABLE_INVOICE_STATUSES = ['issued', 'sent', 'partially_paid', 'overdue'];
const DEDUCTION_RESERVATION_STATUSES = ['proposed', 'disputed'];
const DEPOSIT_OUTFLOW_TYPES = ['deducted', 'refunded', 'released', 'forfeited'];

type ManagerDepositFilters = {
  propertyId?: string;
  tenancyId?: string;
  status?: string;
  limit?: number;
  offset?: number;
};

function amount(value: number | string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new ValidationError('Amount must be a finite number');
  return Math.round((parsed + Number.EPSILON) * 100) / 100;
}

async function assertPropertyPermission(
  userId: string,
  propertyId: string,
  permission: 'deposit.view' | 'deposit.manage',
): Promise<void> {
  const [access, permitted] = await Promise.all([
    authz.canAccessProperty(userId, propertyId),
    authz.hasPermission(userId, permission),
  ]);
  if (!access.allowed || !permitted) {
    throw new ForbiddenError(
      !access.allowed ? access.reason : `Missing ${permission} permission`,
    );
  }
}

async function getDeposit(
  client: PoolClient,
  depositId: string,
  lock = false,
) {
  const result = await client.query<{
    id: string;
    tenantId: string;
    propertyId: string;
    unitId: string | null;
    tenancyId: string | null;
    expectedAmount: string;
    receivedAmount: string;
    outstandingAmount: string;
    currency: string;
    status: string;
    heldBy: string | null;
  }>(
    `SELECT id, tenant_id AS "tenantId", property_id AS "propertyId",
            unit_id AS "unitId", tenancy_id AS "tenancyId",
            expected_amount::text AS "expectedAmount",
            received_amount::text AS "receivedAmount",
            outstanding_amount::text AS "outstandingAmount",
            currency, status, held_by AS "heldBy"
       FROM tenant_deposits
      WHERE id = $1${lock ? ' FOR UPDATE' : ''}`,
    [depositId],
  );
  const deposit = result.rows[0];
  if (!deposit) throw new NotFoundError('Deposit obligation not found');
  return deposit;
}

async function assertDepositManager(
  userId: string,
  depositId: string,
  permission: 'deposit.view' | 'deposit.manage',
): Promise<{ propertyId: string }> {
  const result = await pool.query<{ propertyId: string }>(
    'SELECT property_id AS "propertyId" FROM tenant_deposits WHERE id = $1',
    [depositId],
  );
  const deposit = result.rows[0];
  if (!deposit) throw new NotFoundError('Deposit obligation not found');
  await assertPropertyPermission(userId, deposit.propertyId, permission);
  return deposit;
}

async function getRecordedBalance(
  client: PoolClient,
  depositId: string,
): Promise<number> {
  const result = await client.query<{ balance: string }>(
    `SELECT GREATEST(0,
       COALESCE(SUM(amount) FILTER (WHERE transaction_type = 'received'), 0) -
       COALESCE(SUM(amount) FILTER (WHERE transaction_type = ANY($2::text[])), 0)
     )::text AS balance
       FROM deposit_transactions
      WHERE deposit_id = $1`,
    [depositId, DEPOSIT_OUTFLOW_TYPES],
  );
  return amount(result.rows[0]?.balance ?? '0');
}

async function recordEvent(
  client: PoolClient,
  input: {
    depositId: string;
    entityType: 'deposit' | 'deduction' | 'settlement';
    entityId: string;
    eventType: string;
    actorUserId: string;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO deposit_workflow_events
       (deposit_id, entity_type, entity_id, event_type, actor_user_id, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      input.depositId,
      input.entityType,
      input.entityId,
      input.eventType,
      input.actorUserId,
      JSON.stringify(input.details ?? {}),
    ],
  );
}

export async function listManagedDeposits(
  userId: string,
  filters: ManagerDepositFilters,
) {
  if (filters.propertyId) {
    await assertPropertyPermission(userId, filters.propertyId, 'deposit.view');
  } else if (!(await authz.hasPermission(userId, 'deposit.view'))) {
    throw new ForbiddenError('Missing deposit.view permission');
  }

  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  const offset = Math.max(filters.offset ?? 0, 0);
  const result = await pool.query(
    `SELECT td.id, td.tenant_id AS "tenantId",
            tn.full_name AS "tenantName",
            td.tenancy_id AS "tenancyId", td.property_id AS "propertyId",
            p.title AS "propertyTitle", td.unit_id AS "unitId",
            td.expected_amount AS "expectedAmount",
            td.received_amount AS "receivedAmount",
            td.outstanding_amount AS "outstandingAmount",
            GREATEST(0, td.received_amount - COALESCE((
              SELECT SUM(dt.amount) FROM deposit_transactions dt
               WHERE dt.deposit_id = td.id
                 AND dt.transaction_type = ANY($1::text[])
            ), 0)) AS "recordedBalance",
            td.currency, td.status,
            (SELECT pt.status FROM payment_transactions pt
              WHERE pt.deposit_id = td.id
                AND pt.status IN ('pending', 'processing')
              ORDER BY pt.created_at DESC LIMIT 1) AS "paymentStatus",
            (SELECT ds.status FROM deposit_settlements ds
              WHERE ds.deposit_id = td.id
                AND ds.status IN ('pending', 'processing')
              ORDER BY ds.created_at DESC LIMIT 1) AS "settlementStatus",
            td.created_at AS "createdAt", td.updated_at AS "updatedAt"
       FROM tenant_deposits td
       JOIN tenants tn ON tn.id = td.tenant_id
       JOIN properties p ON p.id = td.property_id
      WHERE ($2::uuid IS NULL OR td.property_id = $2)
        AND ($3::uuid IS NULL OR td.tenancy_id = $3)
        AND ($4::text IS NULL OR td.status::text = $4)
        AND (
          EXISTS (
            SELECT 1 FROM property_ownerships po
             WHERE po.property_id = td.property_id AND po.user_id = $5
               AND po.status = 'active'
               AND (po.effective_to IS NULL OR po.effective_to > NOW())
          )
          OR EXISTS (
            SELECT 1 FROM property_assignments pa
             WHERE pa.property_id = td.property_id AND pa.user_id = $5
               AND pa.status = 'active'
               AND pa.assignment_type IN ('property_manager', 'letting_agent')
               AND (pa.effective_from IS NULL OR pa.effective_from <= NOW())
               AND (pa.effective_to IS NULL OR pa.effective_to > NOW())
          )
        )
      ORDER BY td.updated_at DESC, td.id
      LIMIT $6 OFFSET $7`,
    [
      DEPOSIT_OUTFLOW_TYPES,
      filters.propertyId ?? null,
      filters.tenancyId ?? null,
      filters.status ?? null,
      userId,
      limit,
      offset,
    ],
  );
  return result.rows;
}

export async function listTenantDeposits(userId: string) {
  const tenant = await pool.query(
    'SELECT 1 FROM tenants WHERE user_id = $1 LIMIT 1',
    [userId],
  );
  if (!tenant.rows[0]) {
    throw new ForbiddenError('Tenant access required');
  }

  const result = await pool.query(
    `SELECT td.id, td.expected_amount AS "expectedAmount",
            td.received_amount AS "receivedAmount",
            td.outstanding_amount AS "outstandingAmount", td.currency, td.status,
            td.deposit_scheme_reference AS "depositSchemeReference",
            td.held_by AS "heldBy", td.refund_due_date AS "refundDueDate",
            td.refund_amount AS "refundAmount", td.refunded_at AS "refundedAt",
            GREATEST(0, td.received_amount - COALESCE((
              SELECT SUM(dt.amount) FROM deposit_transactions dt
               WHERE dt.deposit_id = td.id
                 AND dt.transaction_type = ANY($2::text[])
            ), 0)) AS "recordedBalance",
            (SELECT pt.status FROM payment_transactions pt
              WHERE pt.deposit_id = td.id
                AND pt.status IN ('pending', 'processing')
              ORDER BY pt.created_at DESC LIMIT 1) AS "paymentStatus",
            td.created_at AS "createdAt", td.updated_at AS "updatedAt"
       FROM tenant_deposits td
       JOIN tenants t ON t.id = td.tenant_id
      WHERE t.user_id = $1
      ORDER BY td.created_at DESC`,
    [userId, DEPOSIT_OUTFLOW_TYPES],
  );
  const depositIds: string[] = result.rows.map((row) => row.id);
  if (depositIds.length === 0) return { deposits: [], transactions: [] };

  const [transactions, payments, deductions, settlements, eligibility] = await Promise.all([
    pool.query(
      `SELECT id, deposit_id AS "depositId",
              transaction_type AS "transactionType", amount, currency,
              transaction_date AS "transactionDate", reference, notes,
              reason, evidence_reference AS "evidenceReference",
              created_by AS "createdBy", authorized_by AS "authorizedBy",
              created_at AS "createdAt"
         FROM deposit_transactions
        WHERE deposit_id = ANY($1::uuid[])
        ORDER BY transaction_date DESC`,
      [depositIds],
    ),
    pool.query(
      `SELECT pt.id, pt.deposit_id AS "depositId", pt.amount, pt.currency,
              pt.provider, pt.provider_transaction_id AS "providerTransactionId",
              pt.status, pt.created_at AS "createdAt",
              r.id AS "receiptId", r.receipt_number AS "receiptNumber",
              r.transaction_reference AS "receiptReference",
              r.payment_date AS "receiptDate"
         FROM payment_transactions pt
         LEFT JOIN receipts r ON r.payment_transaction_id = pt.id
        WHERE pt.deposit_id = ANY($1::uuid[])
        ORDER BY pt.created_at DESC`,
      [depositIds],
    ),
    pool.query(
      `SELECT id, deposit_id AS "depositId", amount, currency, reason, description,
              evidence_reference AS "evidenceReference", status,
              tenant_response AS "tenantResponse",
              responded_by AS "respondedBy", responded_at AS "respondedAt",
              reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
              created_by AS "createdBy", created_at AS "createdAt"
         FROM deposit_deductions WHERE deposit_id = ANY($1::uuid[])
        ORDER BY created_at DESC`,
      [depositIds],
    ),
    pool.query(
      `SELECT id, deposit_id AS "depositId", amount, currency, status, method,
              evidence_reference AS "evidenceReference",
              provider_transaction_reference AS "externalTransactionReference",
              failure_reason AS "failureReason", created_by AS "createdBy",
              evidence_submitted_by AS "evidenceSubmittedBy",
              evidence_submitted_at AS "evidenceSubmittedAt",
              confirmed_by AS "confirmedBy", confirmed_at AS "confirmedAt",
              created_at AS "createdAt", updated_at AS "updatedAt"
         FROM deposit_settlements WHERE deposit_id = ANY($1::uuid[])
        ORDER BY created_at DESC`,
      [depositIds],
    ),
    pool.query(
      `SELECT DISTINCT ON (deposit_id)
              deposit_id AS "depositId", eligible, reason,
              tenancy_status AS "tenancyStatus",
              outstanding_rent AS "outstandingRent",
              inspection_id AS "inspectionId", actor_user_id AS "actorUserId",
              created_at AS "createdAt"
         FROM deposit_eligibility_checks
        WHERE deposit_id = ANY($1::uuid[])
        ORDER BY deposit_id, created_at DESC`,
      [depositIds],
    ),
  ]);
  const grouped = <T extends { depositId: string }>(rows: T[]) =>
    rows.reduce<Record<string, T[]>>((accumulator, row) => {
      (accumulator[row.depositId] ??= []).push(row);
      return accumulator;
    }, {});
  const transactionRows = grouped(transactions.rows);
  const paymentRows = grouped(payments.rows);
  const deductionRows = grouped(deductions.rows);
  const settlementRows = grouped(settlements.rows);
  const eligibilityRows = new Map(
    eligibility.rows.map((row) => [row.depositId, row]),
  );
  return {
    deposits: result.rows.map((deposit) => ({
      ...deposit,
      transactions: transactionRows[deposit.id] ?? [],
      payments: paymentRows[deposit.id] ?? [],
      deductions: deductionRows[deposit.id] ?? [],
      settlements: settlementRows[deposit.id] ?? [],
      eligibility: eligibilityRows.get(deposit.id) ?? null,
    })),
    transactions: transactions.rows,
  };
}

export async function getDepositDetail(
  userId: string,
  depositId: string,
) {
  const ownDeposit = await pool.query(
    `SELECT 1 FROM tenant_deposits td
       JOIN tenants t ON t.id = td.tenant_id
      WHERE td.id = $1 AND t.user_id = $2`,
    [depositId, userId],
  );
  if (!ownDeposit.rows[0]) {
    await assertDepositManager(userId, depositId, 'deposit.view');
  }

  const client = await pool.connect();
  try {
    const deposit = await getDeposit(client, depositId);
    const balance = await getRecordedBalance(client, depositId);
    const transactions = await client.query(
      `SELECT id, transaction_type AS "transactionType", amount, currency,
              transaction_date AS "transactionDate", reference, notes,
              reason, evidence_reference AS "evidenceReference",
              created_by AS "createdBy", authorized_by AS "authorizedBy",
              created_at AS "createdAt"
         FROM deposit_transactions
        WHERE deposit_id = $1 ORDER BY transaction_date DESC`,
      [depositId],
    );
    const payments = await client.query(
      `SELECT pt.id, pt.amount, pt.currency, pt.provider,
              pt.provider_transaction_id AS "providerTransactionId",
              pt.status, pt.created_at AS "createdAt",
              r.id AS "receiptId", r.receipt_number AS "receiptNumber",
              r.transaction_reference AS "receiptReference",
              r.payment_date AS "receiptDate"
         FROM payment_transactions pt
         LEFT JOIN receipts r ON r.payment_transaction_id = pt.id
        WHERE pt.deposit_id = $1 ORDER BY pt.created_at DESC`,
      [depositId],
    );
    const deductions = await client.query(
      `SELECT id, amount, currency, reason, description,
              evidence_reference AS "evidenceReference", status,
              tenant_response AS "tenantResponse",
              responded_by AS "respondedBy", responded_at AS "respondedAt",
              reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
              created_by AS "createdBy", created_at AS "createdAt"
         FROM deposit_deductions WHERE deposit_id = $1
        ORDER BY created_at DESC`,
      [depositId],
    );
    const settlements = await client.query(
      `SELECT id, amount, currency, status, method,
              evidence_reference AS "evidenceReference",
              provider_transaction_reference AS "externalTransactionReference",
              failure_reason AS "failureReason", created_by AS "createdBy",
              evidence_submitted_by AS "evidenceSubmittedBy",
              evidence_submitted_at AS "evidenceSubmittedAt",
              confirmed_by AS "confirmedBy", confirmed_at AS "confirmedAt",
              created_at AS "createdAt", updated_at AS "updatedAt"
         FROM deposit_settlements WHERE deposit_id = $1
        ORDER BY created_at DESC`,
      [depositId],
    );
    const eligibility = await client.query(
      `SELECT eligible, reason, tenancy_status AS "tenancyStatus",
              outstanding_rent AS "outstandingRent",
              inspection_id AS "inspectionId", actor_user_id AS "actorUserId",
              created_at AS "createdAt"
         FROM deposit_eligibility_checks WHERE deposit_id = $1
        ORDER BY created_at DESC LIMIT 1`,
      [depositId],
    );
    const events = await client.query(
      `SELECT id, entity_type AS "entityType", entity_id AS "entityId",
              event_type AS "eventType", actor_user_id AS "actorUserId",
              details, created_at AS "createdAt"
         FROM deposit_workflow_events WHERE deposit_id = $1
        ORDER BY created_at DESC`,
      [depositId],
    );

    return {
      ...deposit,
      recordedBalance: balance,
      transactions: transactions.rows,
      payments: payments.rows,
      deductions: deductions.rows,
      settlements: settlements.rows,
      eligibility: eligibility.rows[0] ?? null,
      workflowEvents: events.rows,
    };
  } finally {
    client.release();
  }
}

async function calculateEligibility(
  client: PoolClient,
  depositId: string,
  actorUserId: string,
) {
  const deposit = await getDeposit(client, depositId, true);
  let tenancyStatus: string | null = null;
  let inspectionId: string | null = null;
  let outstandingRent = 0;
  const reasons: string[] = [];

  if (!deposit.tenancyId) {
    reasons.push('The deposit is not linked to a tenancy.');
  } else {
    const tenancy = await client.query<{
      status: string;
      propertyId: string;
    }>(
      `SELECT status::text AS status, property_id AS "propertyId"
         FROM tenancies WHERE id = $1`,
      [deposit.tenancyId],
    );
    tenancyStatus = tenancy.rows[0]?.status ?? null;
    if (tenancyStatus !== 'terminated') {
      reasons.push('The tenancy must be terminated before settlement.');
    }

    const inspection = await client.query<{ id: string }>(
      `SELECT id FROM move_out_inspections
        WHERE tenancy_id = $1 ORDER BY inspection_date DESC LIMIT 1`,
      [deposit.tenancyId],
    );
    inspectionId = inspection.rows[0]?.id ?? null;
    if (!inspectionId) {
      reasons.push('A move-out inspection must be recorded before settlement.');
    }

    const invoices = await client.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount_outstanding), 0)::text AS total
         FROM invoices
        WHERE tenancy_id = $1
          AND status::text = ANY($2::text[])
          AND amount_outstanding > 0`,
      [deposit.tenancyId, PAYABLE_INVOICE_STATUSES],
    );
    outstandingRent = amount(invoices.rows[0]?.total ?? '0');
    if (outstandingRent > 0) {
      reasons.push('Outstanding rent obligations must be resolved separately.');
    }
  }

  const pendingDeductions = await client.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM deposit_deductions
      WHERE deposit_id = $1 AND status = ANY($2::text[])`,
    [depositId, DEDUCTION_RESERVATION_STATUSES],
  );
  if (pendingDeductions.rows[0]!.count > 0) {
    reasons.push('Proposed or disputed deductions must be resolved first.');
  }

  const activeSettlement = await client.query<{ id: string }>(
    `SELECT id FROM deposit_settlements
      WHERE deposit_id = $1 AND status IN ('pending', 'processing') LIMIT 1`,
    [depositId],
  );
  if (activeSettlement.rows[0]) {
    reasons.push('A deposit settlement is already pending.');
  }

  const recordedBalance = await getRecordedBalance(client, depositId);
  if (recordedBalance <= 0) reasons.push('There is no recorded balance to settle.');

  const eligible = reasons.length === 0;
  const reason = eligible
    ? 'Tenancy termination, move-out inspection and recorded obligations are clear.'
    : reasons.join(' ');
  const saved = await client.query<{ id: string }>(
    `INSERT INTO deposit_eligibility_checks
       (deposit_id, eligible, reason, tenancy_status, outstanding_rent,
        inspection_id, actor_user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [depositId, eligible, reason, tenancyStatus, outstandingRent, inspectionId, actorUserId],
  );
  await recordEvent(client, {
    depositId,
    entityType: 'deposit',
    entityId: depositId,
    eventType: 'eligibility_checked',
    actorUserId,
    details: {
      checkId: saved.rows[0]!.id,
      eligible,
      reason,
      tenancyStatus,
      outstandingRent,
      inspectionId,
    },
  });
  return { eligible, reason, tenancyStatus, outstandingRent, inspectionId, recordedBalance };
}

export async function checkSettlementEligibility(
  userId: string,
  depositId: string,
) {
  const ownDeposit = await pool.query(
    `SELECT 1 FROM tenant_deposits td
       JOIN tenants t ON t.id = td.tenant_id
      WHERE td.id = $1 AND t.user_id = $2`,
    [depositId, userId],
  );
  if (!ownDeposit.rows[0]) {
    await assertDepositManager(userId, depositId, 'deposit.view');
  }
  return transaction((client) => calculateEligibility(client, depositId, userId));
}

async function applyApprovedDeduction(
  client: PoolClient,
  input: {
    deductionId: string;
    depositId: string;
    actorUserId: string;
  },
): Promise<void> {
  const deduction = await client.query<{
    amount: string;
    currency: string;
    reason: string;
    evidenceReference: string | null;
    status: string;
  }>(
    `SELECT amount::text AS amount, currency, reason,
            evidence_reference AS "evidenceReference", status
       FROM deposit_deductions WHERE id = $1 AND deposit_id = $2 FOR UPDATE`,
    [input.deductionId, input.depositId],
  );
  const row = deduction.rows[0];
  if (!row) throw new NotFoundError('Deposit deduction not found');
  if (row.status !== 'approved' && row.status !== 'applied') {
    throw new ConflictError('Only an approved deduction can be applied');
  }
  if (row.status === 'applied') return;

  const balance = await getRecordedBalance(client, input.depositId);
  const deductionAmount = amount(row.amount);
  if (deductionAmount > balance) {
    throw new ConflictError('Deduction exceeds the available deposit balance');
  }

  const transactionResult = await client.query<{ id: string }>(
    `INSERT INTO deposit_transactions
       (deposit_id, transaction_type, amount, currency, reference, notes,
        created_by, idempotency_key, reason, evidence_reference, authorized_by)
     VALUES ($1, 'deducted', $2, $3, $4,
             'Tenant-approved or finance-reviewed deposit deduction',
             $5, $6, $7, $8, $5)
     ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
     RETURNING id`,
    [
      input.depositId,
      deductionAmount,
      row.currency,
      `DED-${input.deductionId}`,
      input.actorUserId,
      `deposit-deduction:${input.deductionId}`,
      row.reason,
      row.evidenceReference,
    ],
  );
  if (transactionResult.rows[0]) {
    await postJournal(client, {
      sourceType: 'deposit_deduction',
      sourceEventId: input.deductionId,
      currency: row.currency,
      description: `Approved rental deposit deduction: ${row.reason}`,
      postedBy: input.actorUserId,
      lines: [
        { account: 'DEPOSIT_LIABILITY', debit: deductionAmount },
        { account: 'DEPOSIT_DED_CLEARING', credit: deductionAmount },
      ],
    });
  }
  await client.query(
    `UPDATE deposit_deductions SET status = 'applied', updated_at = NOW()
      WHERE id = $1 AND status = 'approved'`,
    [input.deductionId],
  );
}

export async function proposeDeduction(
  userId: string,
  input: {
    depositId: string;
    amount: number;
    currency: string;
    reason: string;
    description: string;
    evidenceReference?: string;
    idempotencyKey: string;
  },
) {
  await assertDepositManager(userId, input.depositId, 'deposit.manage');
  const requestedAmount = amount(input.amount);
  return transaction(async (client) => {
    const deposit = await getDeposit(client, input.depositId, true);
    const existing = await client.query<{
      id: string;
      amount: string;
      reason: string;
      description: string;
      status: string;
    }>(
      `SELECT id, amount::text AS amount, reason, description, status
         FROM deposit_deductions
        WHERE deposit_id = $1 AND idempotency_key = $2`,
      [input.depositId, input.idempotencyKey],
    );
    if (existing.rows[0]) {
      const row = existing.rows[0];
      if (amount(row.amount) !== requestedAmount || row.reason !== input.reason ||
          row.description !== input.description) {
        throw new ConflictError('Idempotency key was already used for a different deduction');
      }
      return row;
    }

    if (deposit.currency !== input.currency) {
      throw new ValidationError('Deduction currency must match the deposit currency');
    }
    const balance = await getRecordedBalance(client, input.depositId);
    const reservedResult = await client.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS total
         FROM deposit_deductions
        WHERE deposit_id = $1 AND status = ANY($2::text[])`,
      [input.depositId, DEDUCTION_RESERVATION_STATUSES],
    );
    const reserved = amount(reservedResult.rows[0]?.total ?? '0');
    if (requestedAmount > balance - reserved) {
      throw new ValidationError('Total proposed deductions exceed the available deposit balance');
    }

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO deposit_deductions
         (deposit_id, amount, currency, reason, description, evidence_reference,
          idempotency_key, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        input.depositId,
        requestedAmount,
        deposit.currency,
        input.reason,
        input.description,
        input.evidenceReference ?? null,
        input.idempotencyKey,
        userId,
      ],
    );
    const id = inserted.rows[0]!.id;
    await recordEvent(client, {
      depositId: input.depositId,
      entityType: 'deduction',
      entityId: id,
      eventType: 'proposed',
      actorUserId: userId,
      details: {
        amount: requestedAmount,
        currency: deposit.currency,
        reason: input.reason,
        evidenceReference: input.evidenceReference ?? null,
      },
    });
    const result = await client.query(
      `SELECT id, amount, currency, reason, description, evidence_reference AS "evidenceReference",
              status, created_at AS "createdAt"
         FROM deposit_deductions WHERE id = $1`,
      [id],
    );
    return result.rows[0];
  });
}

export async function respondToDeduction(
  userId: string,
  input: { deductionId: string; decision: 'approve' | 'dispute'; response?: string },
) {
  const result = await pool.query<{ depositId: string; tenantId: string }>(
    `SELECT d.deposit_id AS "depositId", td.tenant_id AS "tenantId"
       FROM deposit_deductions d
       JOIN tenant_deposits td ON td.id = d.deposit_id
       JOIN tenants t ON t.id = td.tenant_id
      WHERE d.id = $1 AND t.user_id = $2`,
    [input.deductionId, userId],
  );
  const row = result.rows[0];
  if (!row) throw new NotFoundError('Deposit deduction not found');

  return transaction(async (client) => {
    await getDeposit(client, row.depositId, true);
    const current = await client.query<{ status: string }>(
      `SELECT status FROM deposit_deductions WHERE id = $1 AND deposit_id = $2 FOR UPDATE`,
      [input.deductionId, row.depositId],
    );
    if (!current.rows[0]) throw new NotFoundError('Deposit deduction not found');
    if (current.rows[0].status !== 'proposed') {
      throw new ConflictError('This deduction is no longer awaiting tenant response');
    }
    const nextStatus = input.decision === 'approve' ? 'approved' : 'disputed';
    await client.query(
      `UPDATE deposit_deductions
          SET status = $2, tenant_response = $3, responded_by = $4,
              responded_at = NOW(), updated_at = NOW()
        WHERE id = $1`,
      [input.deductionId, nextStatus, input.response ?? null, userId],
    );
    await recordEvent(client, {
      depositId: row.depositId,
      entityType: 'deduction',
      entityId: input.deductionId,
      eventType: input.decision === 'approve' ? 'tenant_approved' : 'tenant_disputed',
      actorUserId: userId,
      details: { response: input.response ?? null },
    });
    if (input.decision === 'approve') {
      await applyApprovedDeduction(client, {
        deductionId: input.deductionId,
        depositId: row.depositId,
        actorUserId: userId,
      });
    }
    const updated = await client.query(
      `SELECT id, status, tenant_response AS "tenantResponse",
              responded_at AS "respondedAt"
         FROM deposit_deductions WHERE id = $1`,
      [input.deductionId],
    );
    return updated.rows[0];
  });
}

export async function reviewDisputedDeduction(
  userId: string,
  input: { deductionId: string; decision: 'approve' | 'reject'; reason: string },
) {
  if (!(await authz.hasPermission(userId, 'deposit.dispute.resolve'))) {
    throw new ForbiddenError('Insufficient permissions to review disputed deductions');
  }
  const found = await pool.query<{ depositId: string; propertyId: string }>(
    `SELECT d.deposit_id AS "depositId", td.property_id AS "propertyId"
       FROM deposit_deductions d
       JOIN tenant_deposits td ON td.id = d.deposit_id WHERE d.id = $1`,
    [input.deductionId],
  );
  const row = found.rows[0];
  if (!row) throw new NotFoundError('Deposit deduction not found');

  return transaction(async (client) => {
    await getDeposit(client, row.depositId, true);
    const current = await client.query<{ status: string }>(
      `SELECT status FROM deposit_deductions WHERE id = $1 AND deposit_id = $2 FOR UPDATE`,
      [input.deductionId, row.depositId],
    );
    if (current.rows[0]?.status !== 'disputed') {
      throw new ConflictError('Only disputed deductions can be reviewed');
    }
    const nextStatus = input.decision === 'approve' ? 'approved' : 'rejected';
    await client.query(
      `UPDATE deposit_deductions
          SET status = $2, reviewed_by = $3, reviewed_at = NOW(),
              tenant_response = concat_ws(E'\\n', tenant_response, $4::text),
              updated_at = NOW()
        WHERE id = $1`,
      [input.deductionId, nextStatus, userId, `Finance review: ${input.reason}`],
    );
    await recordEvent(client, {
      depositId: row.depositId,
      entityType: 'deduction',
      entityId: input.deductionId,
      eventType: input.decision === 'approve' ? 'finance_approved' : 'finance_rejected',
      actorUserId: userId,
      details: { reason: input.reason },
    });
    if (input.decision === 'approve') {
      await applyApprovedDeduction(client, {
        deductionId: input.deductionId,
        depositId: row.depositId,
        actorUserId: userId,
      });
    }
    return { id: input.deductionId, status: input.decision === 'approve' ? 'applied' : 'rejected' };
  });
}

export async function initiateManualSettlement(
  userId: string,
  input: {
    depositId: string;
    amount: number;
    idempotencyKey: string;
  },
) {
  await assertDepositManager(userId, input.depositId, 'deposit.manage');
  const requestedAmount = amount(input.amount);
  return transaction(async (client) => {
    const deposit = await getDeposit(client, input.depositId, true);
    const existing = await client.query<{
      id: string;
      amount: string;
      status: string;
      method: string;
    }>(
      `SELECT id, amount::text AS amount, status, method
         FROM deposit_settlements
        WHERE deposit_id = $1 AND idempotency_key = $2`,
      [input.depositId, input.idempotencyKey],
    );
    if (existing.rows[0]) {
      if (amount(existing.rows[0].amount) !== requestedAmount) {
        throw new ConflictError('Idempotency key was already used for a different settlement');
      }
      return existing.rows[0];
    }

    const eligibility = await calculateEligibility(client, input.depositId, userId);
    if (!eligibility.eligible) throw new ConflictError(eligibility.reason);
    if (requestedAmount > eligibility.recordedBalance) {
      throw new ValidationError('Settlement amount exceeds the recorded deposit balance');
    }
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO deposit_settlements
         (deposit_id, amount, currency, status, method, idempotency_key, created_by)
       VALUES ($1, $2, $3, 'pending', 'manual', $4, $5)
       RETURNING id`,
      [input.depositId, requestedAmount, deposit.currency, input.idempotencyKey, userId],
    );
    const settlementId = inserted.rows[0]!.id;
    await recordEvent(client, {
      depositId: input.depositId,
      entityType: 'settlement',
      entityId: settlementId,
      eventType: 'manual_settlement_requested',
      actorUserId: userId,
      details: { amount: requestedAmount, currency: deposit.currency, method: 'manual' },
    });
    return { id: settlementId, amount: requestedAmount, status: 'pending', method: 'manual' };
  });
}

export async function submitManualSettlementEvidence(
  userId: string,
  input: {
    settlementId: string;
    evidenceReference: string;
    externalTransactionReference?: string;
  },
) {
  const found = await pool.query<{ depositId: string }>(
    'SELECT deposit_id AS "depositId" FROM deposit_settlements WHERE id = $1',
    [input.settlementId],
  );
  const depositId = found.rows[0]?.depositId;
  if (!depositId) throw new NotFoundError('Deposit settlement not found');
  await assertDepositManager(userId, depositId, 'deposit.manage');

  return transaction(async (client) => {
    await getDeposit(client, depositId, true);
    const settlement = await client.query<{
      status: string;
      evidenceReference: string | null;
      externalTransactionReference: string | null;
    }>(
      `SELECT status, evidence_reference AS "evidenceReference",
              provider_transaction_reference AS "externalTransactionReference"
         FROM deposit_settlements
        WHERE id = $1 AND deposit_id = $2 FOR UPDATE`,
      [input.settlementId, depositId],
    );
    const row = settlement.rows[0];
    if (!row) throw new NotFoundError('Deposit settlement not found');
    if (row.status === 'processing' &&
        row.evidenceReference === input.evidenceReference &&
        row.externalTransactionReference === (input.externalTransactionReference ?? null)) {
      return { id: input.settlementId, status: row.status };
    }
    if (row.status !== 'pending') {
      throw new ConflictError('Evidence can only be submitted for a pending settlement');
    }
    await client.query(
      `UPDATE deposit_settlements
          SET status = 'processing', evidence_reference = $2,
              provider_transaction_reference = $3,
              evidence_submitted_by = $4, evidence_submitted_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [
        input.settlementId,
        input.evidenceReference,
        input.externalTransactionReference ?? null,
        userId,
      ],
    );
    await recordEvent(client, {
      depositId,
      entityType: 'settlement',
      entityId: input.settlementId,
      eventType: 'manual_settlement_evidence_submitted',
      actorUserId: userId,
      details: {
        evidenceReference: input.evidenceReference,
        externalTransactionReference: input.externalTransactionReference ?? null,
      },
    });
    return { id: input.settlementId, status: 'processing' };
  });
}

export async function confirmManualSettlement(
  userId: string,
  settlementId: string,
) {
  if (!(await authz.hasPermission(userId, 'deposit.settlement.confirm'))) {
    throw new ForbiddenError('Insufficient permissions to confirm manual settlements');
  }
  const found = await pool.query<{ depositId: string }>(
    'SELECT deposit_id AS "depositId" FROM deposit_settlements WHERE id = $1',
    [settlementId],
  );
  const depositId = found.rows[0]?.depositId;
  if (!depositId) throw new NotFoundError('Deposit settlement not found');

  return transaction(async (client) => {
    const deposit = await getDeposit(client, depositId, true);
    const settlementResult = await client.query<{
      amount: string;
      currency: string;
      status: string;
      evidenceReference: string | null;
      externalTransactionReference: string | null;
    }>(
      `SELECT amount::text AS amount, currency, status,
              evidence_reference AS "evidenceReference",
              provider_transaction_reference AS "externalTransactionReference"
         FROM deposit_settlements
        WHERE id = $1 AND deposit_id = $2 FOR UPDATE`,
      [settlementId, depositId],
    );
    const settlement = settlementResult.rows[0];
    if (!settlement) throw new NotFoundError('Deposit settlement not found');
    if (settlement.status === 'completed') {
      return { id: settlementId, status: 'completed' };
    }
    if (settlement.status !== 'processing' || !settlement.evidenceReference) {
      throw new ConflictError('Settlement evidence must be submitted before confirmation');
    }
    const settlementAmount = amount(settlement.amount);
    const balance = await getRecordedBalance(client, depositId);
    if (settlementAmount > balance) {
      throw new ConflictError('Settlement exceeds the current recorded deposit balance');
    }

    const history = await client.query<{ id: string }>(
      `INSERT INTO deposit_transactions
         (deposit_id, transaction_type, amount, currency, reference, notes,
          created_by, idempotency_key, reason, evidence_reference, authorized_by)
       VALUES ($1, 'refunded', $2, $3, $4,
               'Manually recorded settlement; not a provider-confirmed refund',
               $5, $6, 'Manual deposit settlement', $7, $5)
       ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
       RETURNING id`,
      [
        depositId,
        settlementAmount,
        settlement.currency,
        settlement.externalTransactionReference ?? `SET-${settlementId}`,
        userId,
        `deposit-settlement:${settlementId}`,
        settlement.evidenceReference,
      ],
    );
    if (history.rows[0]) {
      await postJournal(client, {
        sourceType: 'deposit_settlement',
        sourceEventId: settlementId,
        currency: settlement.currency,
        description: 'Manual rental deposit settlement confirmed with evidence',
        postedBy: userId,
        lines: [
          { account: 'DEPOSIT_LIABILITY', debit: settlementAmount },
          { account: 'CASH', credit: settlementAmount },
        ],
      });
    }
    const remaining = amount(balance - settlementAmount);
    await client.query(
      `UPDATE tenant_deposits
          SET status = $2::deposit_status,
              refund_amount = COALESCE(refund_amount, 0) + $3,
              refunded_at = NOW(), updated_by = $4, updated_at = NOW()
        WHERE id = $1`,
      [
        depositId,
        remaining === 0 ? 'refunded' : 'partially_refunded',
        settlementAmount,
        userId,
      ],
    );
    await client.query(
      `UPDATE deposit_settlements
          SET status = 'completed', confirmed_by = $2, confirmed_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [settlementId, userId],
    );
    await recordEvent(client, {
      depositId,
      entityType: 'settlement',
      entityId: settlementId,
      eventType: 'manual_settlement_confirmed',
      actorUserId: userId,
      details: {
        amount: settlementAmount,
        currency: settlement.currency,
        evidenceReference: settlement.evidenceReference,
        externalTransactionReference: settlement.externalTransactionReference,
        recordedBalanceAfter: remaining,
        providerConfirmed: false,
      },
    });
    return {
      id: settlementId,
      status: 'completed',
      method: 'manual',
      providerConfirmed: false,
      recordedBalanceAfter: remaining,
    };
  });
}

export async function failManualSettlement(
  userId: string,
  settlementId: string,
  reason: string,
) {
  if (!(await authz.hasPermission(userId, 'deposit.settlement.confirm'))) {
    throw new ForbiddenError('Insufficient permissions to fail manual settlements');
  }
  const found = await pool.query<{ depositId: string }>(
    'SELECT deposit_id AS "depositId" FROM deposit_settlements WHERE id = $1',
    [settlementId],
  );
  const depositId = found.rows[0]?.depositId;
  if (!depositId) throw new NotFoundError('Deposit settlement not found');
  return transaction(async (client) => {
    await getDeposit(client, depositId, true);
    const settlement = await client.query<{ status: string }>(
      `SELECT status FROM deposit_settlements
        WHERE id = $1 AND deposit_id = $2 FOR UPDATE`,
      [settlementId, depositId],
    );
    if (!settlement.rows[0]) throw new NotFoundError('Deposit settlement not found');
    if (settlement.rows[0].status === 'failed') {
      return { id: settlementId, status: 'failed' };
    }
    if (!['pending', 'processing'].includes(settlement.rows[0].status)) {
      throw new ConflictError('Only pending or processing settlements can fail');
    }
    await client.query(
      `UPDATE deposit_settlements
          SET status = 'failed', failure_reason = $2, confirmed_by = $3,
              confirmed_at = NOW(), updated_at = NOW()
        WHERE id = $1`,
      [settlementId, reason, userId],
    );
    await recordEvent(client, {
      depositId,
      entityType: 'settlement',
      entityId: settlementId,
      eventType: 'manual_settlement_failed',
      actorUserId: userId,
      details: { reason },
    });
    return { id: settlementId, status: 'failed' };
  });
}

export async function reconcileDeposit(userId: string, depositId: string) {
  await assertDepositManager(userId, depositId, 'deposit.view');
  const result = await pool.query<{
    receivedAmount: string;
    recordedBalance: string;
    transactionReceived: string;
    transactionBalance: string;
    journalLiability: string;
  }>(
    `WITH tx AS (
       SELECT
         COALESCE(SUM(amount) FILTER (WHERE transaction_type = 'received'), 0) AS received,
         COALESCE(SUM(amount) FILTER (WHERE transaction_type = ANY($2::text[])), 0) AS outflows
       FROM deposit_transactions WHERE deposit_id = $1
     ), journal AS (
       SELECT COALESCE(SUM(jel.credit - jel.debit), 0) AS liability
         FROM journal_entries je
         JOIN journal_entry_lines jel ON jel.journal_entry_id = je.id
        WHERE jel.account_code = 'DEPOSIT_LIABILITY'
          AND (
            (je.source_type = 'deposit_received' AND je.source_event_id IN (
              SELECT payment_transaction_id::text FROM deposit_transactions
               WHERE deposit_id = $1 AND payment_transaction_id IS NOT NULL
            ))
            OR (je.source_type = 'deposit_deduction' AND je.source_event_id IN (
              SELECT id::text FROM deposit_deductions WHERE deposit_id = $1
            ))
            OR (je.source_type = 'deposit_settlement' AND je.source_event_id IN (
              SELECT id::text FROM deposit_settlements WHERE deposit_id = $1
            ))
          )
     )
     SELECT td.received_amount::text AS "receivedAmount",
            GREATEST(0, td.received_amount - tx.outflows)::text AS "recordedBalance",
            tx.received::text AS "transactionReceived",
            GREATEST(0, tx.received - tx.outflows)::text AS "transactionBalance",
            journal.liability::text AS "journalLiability"
       FROM tenant_deposits td CROSS JOIN tx CROSS JOIN journal
      WHERE td.id = $1`,
    [depositId, DEPOSIT_OUTFLOW_TYPES],
  );
  const row = result.rows[0];
  if (!row) throw new NotFoundError('Deposit obligation not found');
  const reconciled =
    amount(row.receivedAmount) === amount(row.transactionReceived) &&
    amount(row.recordedBalance) === amount(row.transactionBalance) &&
    amount(row.recordedBalance) === amount(row.journalLiability);
  return {
    depositId,
    reconciled,
    receivedAmount: amount(row.receivedAmount),
    transactionReceived: amount(row.transactionReceived),
    transactionBalance: amount(row.transactionBalance),
    recordedBalance: amount(row.recordedBalance),
    journalLiability: amount(row.journalLiability),
  };
}
