import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../shared/errors.js';
import { initiateMovingInvoicePayment } from '../payments/payment.service.js';
import { resolveProviderContext } from '../provider/provider.authorization.js';

const SUPPORTED_OPERATION_TABLES: Record<string, string> = {
  moving: 'moving_jobs',
};

export function isMarketplaceInvoiceDomainSupported(domain: string): boolean {
  return Object.prototype.hasOwnProperty.call(SUPPORTED_OPERATION_TABLES, domain);
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function listCustomerInvoices(userId: string) {
  const result = await pool.query(`
    SELECT i.id, i.invoice_number AS "invoiceNumber", i.status, i.currency,
           i.total_amount AS "totalAmount", i.amount_paid AS "amountPaid",
           i.amount_outstanding AS "amountOutstanding",
           i.service_request_id AS "serviceRequestId",
           i.quotation_id AS "quotationId", i.moving_job_id AS "movingJobId",
           i.due_date AS "dueDate", i.created_at AS "createdAt"
      FROM invoices i
     WHERE i.customer_user_id = $1
       AND i.service_request_id IS NOT NULL
     ORDER BY i.created_at DESC`, [userId]);
  return result.rows;
}

export async function getCustomerInvoice(userId: string, invoiceId: string) {
  const invoice = await pool.query(`
    SELECT i.id, i.invoice_number AS "invoiceNumber", i.status, i.currency,
           i.subtotal, i.tax_amount AS "taxAmount", i.tax_status AS "taxStatus",
           i.total_amount AS "totalAmount", i.amount_paid AS "amountPaid",
           i.amount_outstanding AS "amountOutstanding",
           i.service_request_id AS "serviceRequestId",
           i.quotation_id AS "quotationId", i.moving_job_id AS "movingJobId",
           i.due_date AS "dueDate", i.created_at AS "createdAt"
      FROM invoices i
     WHERE i.id = $1 AND i.customer_user_id = $2`, [invoiceId, userId]);
  if (!invoice.rows[0]) throw new NotFoundError('Invoice not found');
  const [items, payments, receipts] = await Promise.all([
    pool.query(`
    SELECT id, charge_type AS "chargeType", description, quantity,
           unit_price AS "unitPrice", amount, currency
      FROM invoice_items WHERE invoice_id = $1 ORDER BY created_at`, [invoiceId]),
    pool.query(`
      SELECT id, transaction_reference AS "transactionReference",
             provider, provider_transaction_id AS "providerTransactionId",
             amount, currency, status, payment_date AS "paymentDate",
             created_at AS "createdAt"
        FROM payment_transactions
       WHERE invoice_id = $1
       ORDER BY created_at DESC`, [invoiceId]),
    pool.query(`
      SELECT id, receipt_number AS "receiptNumber", status, amount, currency,
             payment_method AS "paymentMethod", payment_date AS "paymentDate",
             created_at AS "createdAt"
        FROM receipts
       WHERE invoice_id = $1
       ORDER BY created_at DESC`, [invoiceId]),
  ]);
  return { ...invoice.rows[0], items: items.rows, payments: payments.rows, receipts: receipts.rows };
}

export async function listRequestInvoices(userId: string, requestId: string) {
  const access = await pool.query<{ customerUserId: string }>(
    `SELECT customer_user_id AS "customerUserId" FROM service_requests WHERE id = $1`,
    [requestId],
  );
  if (!access.rows[0]) throw new NotFoundError('Service request not found');
  if (access.rows[0].customerUserId !== userId) {
    throw new ForbiddenError('You may not access invoices for another customer');
  }
  const result = await pool.query(`
    SELECT id, invoice_number AS "invoiceNumber", status, currency,
           total_amount AS "totalAmount", amount_paid AS "amountPaid",
           amount_outstanding AS "amountOutstanding", due_date AS "dueDate",
           created_at AS "createdAt"
      FROM invoices
     WHERE service_request_id = $1
     ORDER BY created_at DESC`, [requestId]);
  return result.rows;
}

export async function createRequestInvoice(userId: string, requestId: string) {
  return transaction(async (client) => {
    const request = await client.query<{
      id: string;
      customerUserId: string;
      domain: string;
      status: string;
      acceptedQuotationId: string | null;
      assignedProviderId: string | null;
    }>(
      `SELECT id, customer_user_id AS "customerUserId", domain::text AS domain,
              status::text AS status, accepted_quotation_id AS "acceptedQuotationId",
              assigned_provider_id AS "assignedProviderId"
         FROM service_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const row = request.rows[0];
    if (!row) throw new NotFoundError('Service request not found');
    if (row.customerUserId !== userId) throw new ForbiddenError('You may not create an invoice for another customer');
    if (row.status !== 'accepted') throw new ConflictError('Only accepted service requests can generate invoices');
    if (!row.acceptedQuotationId) throw new ConflictError('Accepted quotation is missing');
    if (row.domain === 'moving') {
      const movingInvoice = await client.query<{ id: string }>(
        `SELECT id FROM invoices
          WHERE moving_job_id IS NOT NULL
            AND service_request_id = $1
            AND quotation_id = $2
          LIMIT 1`,
        [requestId, row.acceptedQuotationId],
      );
      if (movingInvoice.rows[0]) return movingInvoice.rows[0];
      throw new ConflictError('Moving invoice has not been generated by the moving workflow');
    }
    const table = SUPPORTED_OPERATION_TABLES[row.domain];
    if (!table) throw new ValidationError(`No invoice generator is configured for ${row.domain}`);

    const operations = await client.query<{ id: string }>(
      `SELECT id FROM ${table} WHERE service_request_id = $1 LIMIT 1`,
      [requestId],
    );
    if (!operations.rows[0]) throw new ConflictError('The operations job has not been created');

    const existing = await client.query<{ id: string }>(
      `SELECT id FROM invoices
        WHERE service_request_id = $1 AND quotation_id = $2
        LIMIT 1`,
      [requestId, row.acceptedQuotationId],
    );
    if (existing.rows[0]) return existing.rows[0];

    const quotation = await client.query<{
      id: string;
      version: number;
      currency: string;
      subtotal: string;
      total: string;
    }>(
      `SELECT id, version_number AS version, currency,
              subtotal_amount::text AS subtotal, total_amount::text AS total
         FROM service_quotations
        WHERE id = $1 AND service_request_id = $2 AND status = 'accepted'
        FOR SHARE`,
      [row.acceptedQuotationId, requestId],
    );
    const quote = quotation.rows[0];
    if (!quote) throw new NotFoundError('Accepted quotation not found');

    const quotationItems = await client.query<{
      description: string;
      quantity: string;
      unitPrice: string;
      amount: string;
    }>(
      `SELECT description, quantity::text AS quantity,
              unit_price::text AS "unitPrice", amount::text AS amount
         FROM service_quotation_items
        WHERE quotation_id = $1
        ORDER BY sort_order, id`,
      [quote.id],
    );

    const subtotal = roundMoney(Number(quote.subtotal));
    const total = roundMoney(Number(quote.total));
    if (!Number.isFinite(subtotal) || !Number.isFinite(total) || total < 0) {
      throw new ValidationError('Quotation contains an invalid monetary amount');
    }
    const due = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const invoiceNumber = `MKT-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO invoices (
         invoice_number, customer_user_id, property_id, unit_id, tenant_id, tenancy_id,
         status, currency, billing_period_start, billing_period_end, due_date,
         subtotal, tax_amount, total_amount, amount_paid, amount_outstanding,
         quotation_id, quotation_version, service_request_id, moving_job_id,
         marketplace_request_id, marketplace_provider_profile_id,
         source_event, created_by
       ) VALUES (
         $1, $2, NULL, NULL, NULL, NULL,
         'issued', $3, CURRENT_DATE, CURRENT_DATE, $4,
         $5, 0, $6, 0, $6,
         $7, $8, $9, NULL,
         $9, $10,
         'accepted_quotation', $2
       )
       ON CONFLICT (marketplace_request_id, quotation_id)
       WHERE marketplace_request_id IS NOT NULL AND quotation_id IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [
        invoiceNumber,
        userId,
        quote.currency,
        due,
        subtotal,
        total,
        quote.id,
        quote.version,
        requestId,
        row.assignedProviderId,
      ],
    );
    if (!inserted.rows[0]) {
      const existingRetry = await client.query<{ id: string }>(
        `SELECT id FROM invoices WHERE service_request_id = $1 AND quotation_id = $2 LIMIT 1`,
        [requestId, quote.id],
      );
      if (!existingRetry.rows[0]) throw new ConflictError('Invoice creation lost due to concurrent activity');
      return existingRetry.rows[0];
    }
    const invoiceId = inserted.rows[0].id;
    for (const item of quotationItems.rows) {
      const amount = roundMoney(Number(item.amount));
      await client.query(
        `INSERT INTO invoice_items (
           invoice_id, charge_type, description, amount, currency, quantity, unit_price
         ) VALUES ($1,'service_charge',$2,$3,$4,$5,$6)`,
        [
          invoiceId,
          item.description,
          amount,
          quote.currency,
          Math.max(1, Number(item.quantity || 1)),
          roundMoney(Number(item.unitPrice)),
        ],
      );
    }
    return { id: invoiceId };
  });
}

export async function payInvoice(
  userId: string,
  invoiceId: string,
  input: { amount: number; provider?: string; phoneNumber?: string; idempotencyKey: string },
) {
  const invoice = await pool.query<{ customerUserId: string | null; marketplaceRequestId: string | null }>(
    `SELECT customer_user_id AS "customerUserId",
            marketplace_request_id AS "marketplaceRequestId"
       FROM invoices WHERE id = $1`,
    [invoiceId],
  );
  if (!invoice.rows[0]) throw new NotFoundError('Invoice not found');
  if (invoice.rows[0].customerUserId !== userId) {
    throw new ForbiddenError('You may only pay your own marketplace invoices');
  }
  if (!invoice.rows[0].marketplaceRequestId) {
    throw new ValidationError('Invoice is not linked to a marketplace request');
  }
  return initiateMovingInvoicePayment({
    invoiceId,
    amount: input.amount,
    idempotencyKey: input.idempotencyKey,
    createdBy: userId,
    phoneNumber: input.phoneNumber,
    provider: input.provider,
  });
}

export async function getProviderRequestInvoice(
  userId: string,
  requestId: string,
  organizationId?: string | null,
) {
  const context = await resolveProviderContext(userId, organizationId ?? null);
  if (!context.isProvider) throw new ForbiddenError('No approved provider profile');
  const request = await pool.query<{
    assignedProviderId: string | null;
  }>(
    `SELECT assigned_provider_id AS "assignedProviderId"
       FROM service_requests WHERE id = $1`,
    [requestId],
  );
  if (!request.rows[0]) throw new NotFoundError('Service request not found');
  if (
    !request.rows[0].assignedProviderId ||
    !context.effectiveProfileIds.includes(request.rows[0].assignedProviderId)
  ) {
    throw new ForbiddenError('This invoice does not belong to your provider context');
  }
  const invoice = await pool.query(`
    SELECT id, invoice_number AS "invoiceNumber", status, currency,
           total_amount AS "totalAmount", amount_paid AS "amountPaid",
           amount_outstanding AS "amountOutstanding", due_date AS "dueDate",
           created_at AS "createdAt"
      FROM invoices
     WHERE service_request_id = $1
     ORDER BY created_at DESC LIMIT 1`, [requestId]);
  if (!invoice.rows[0]) throw new NotFoundError('Invoice not found');
  const payment = await pool.query(`
    SELECT status, amount, currency, provider,
           provider_transaction_id AS "providerTransactionId",
           payment_date AS "paymentDate", updated_at AS "updatedAt"
      FROM payment_transactions
     WHERE invoice_id = $1
     ORDER BY created_at DESC LIMIT 1`, [invoice.rows[0].id]);
  return {
    invoice: invoice.rows[0],
    paymentStatus: payment.rows[0]?.status ?? 'no_payment',
    confirmedPayment: payment.rows[0]?.status === 'completed'
      ? {
          amount: payment.rows[0].amount,
          currency: payment.rows[0].currency,
          provider: payment.rows[0].provider,
          providerTransactionId: payment.rows[0].providerTransactionId,
          paymentDate: payment.rows[0].paymentDate,
        }
      : null,
  };
}
