// Payment routes — mounted at /api/v1/payments.
//
// Provider callbacks (M-Pesa, Pesapal, Paybill, Till) are public webhooks
// (no auth). All other endpoints require authentication and are scoped to
// the caller's tenant/tenancy or landlord ownership.

import { Router } from 'express';
import { requireAuth } from '../auth/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import { createRateLimiter } from '../../middleware/rate-limit.js';
import {
  initiatePayment,
  initiateDepositPayment,
  mpesaCallback,
  pesapalCallback,
  pesapalIpn,
  paybillCallback,
  tillCallback,
  getPaymentStatus,
  getProviders,
  reconcilePayment as reconcilePaymentController,
  listReceipts,
  getReceipt,
  downloadReceipt,
  getStatement,
  listDeposits,
  listUnmatchedPayments,
  resolveUnmatchedPayment,
  recordReversal,
  getLandlordDashboard,
} from './payment.controller.js';
import {
  initiateMpesaPaymentSchema,
  initiateDepositPaymentSchema,
  depositIdParamSchema,
  receiptQuerySchema,
  recordReversalSchema,
  statementQuerySchema,
} from './payments.schema.js';
import * as depositManagement from './deposit-management.controller.js';
import {
  depositIdSchema as managementDepositIdSchema,
  deductionIdSchema,
  initiateSettlementSchema,
  managedDepositsQuerySchema,
  proposeDeductionSchema,
  reviewDeductionSchema,
  settlementEvidenceSchema,
  settlementFailureSchema,
  settlementIdSchema,
  tenantDeductionResponseSchema,
} from './deposit-management.schema.js';

export function createPaymentsRouter(): Router {
  const router = Router();

  const paymentRateLimit = createRateLimiter({
    windowMs: 60_000,
    max: 30,
    keyPrefix: 'payments',
    identifierField: 'userId',
    ipMax: 100,
  });

  // ---- Payment initiation (tenant-initiated, any provider) ----
  router.post(
    '/initiate',
    requireAuth,
    paymentRateLimit,
    validate(initiateMpesaPaymentSchema),
    initiatePayment,
  );

  router.post(
    '/deposits/:depositId/payments',
    requireAuth,
    paymentRateLimit,
    validate(depositIdParamSchema, 'params'),
    validate(initiateDepositPaymentSchema),
    initiateDepositPayment,
  );

  router.get(
    '/deposits/managed',
    requireAuth,
    validate(managedDepositsQuerySchema, 'query'),
    depositManagement.listManagedDeposits,
  );
  router.get(
    '/deposits/:depositId',
    requireAuth,
    validate(managementDepositIdSchema, 'params'),
    depositManagement.getDepositDetail,
  );
  router.get(
    '/deposits/:depositId/eligibility',
    requireAuth,
    validate(managementDepositIdSchema, 'params'),
    depositManagement.checkDepositEligibility,
  );
  router.post(
    '/deposits/:depositId/deductions',
    requireAuth,
    paymentRateLimit,
    validate(managementDepositIdSchema, 'params'),
    validate(proposeDeductionSchema),
    depositManagement.proposeDepositDeduction,
  );
  router.post(
    '/deposits/deductions/:deductionId/respond',
    requireAuth,
    validate(deductionIdSchema, 'params'),
    validate(tenantDeductionResponseSchema),
    depositManagement.respondToDepositDeduction,
  );
  router.post(
    '/deposits/deductions/:deductionId/review',
    requireAuth,
    validate(deductionIdSchema, 'params'),
    validate(reviewDeductionSchema),
    depositManagement.reviewDepositDeduction,
  );
  router.post(
    '/deposits/:depositId/settlements',
    requireAuth,
    paymentRateLimit,
    validate(managementDepositIdSchema, 'params'),
    validate(initiateSettlementSchema),
    depositManagement.initiateDepositSettlement,
  );
  router.post(
    '/deposits/settlements/:settlementId/evidence',
    requireAuth,
    validate(settlementIdSchema, 'params'),
    validate(settlementEvidenceSchema),
    depositManagement.submitDepositSettlementEvidence,
  );
  router.post(
    '/deposits/settlements/:settlementId/confirm',
    requireAuth,
    validate(settlementIdSchema, 'params'),
    depositManagement.confirmDepositSettlement,
  );
  router.post(
    '/deposits/settlements/:settlementId/fail',
    requireAuth,
    validate(settlementIdSchema, 'params'),
    validate(settlementFailureSchema),
    depositManagement.failDepositSettlement,
  );
  router.get(
    '/deposits/managed/:depositId/reconciliation',
    requireAuth,
    validate(managementDepositIdSchema, 'params'),
    depositManagement.reconcileDeposit,
  );

  // Backward-compatible alias for M-Pesa STK Push initiation.
  router.post(
    '/mpesa/initiate',
    requireAuth,
    paymentRateLimit,
    validate(initiateMpesaPaymentSchema),
    initiatePayment,
  );

  // ---- Available payment providers (tenant-facing configuration) ----
  router.get(
    '/providers',
    requireAuth,
    getProviders,
  );

  // ---- M-Pesa callbacks (public webhooks, no auth) ----
  router.post('/mpesa/callback', mpesaCallback);
  router.post('/paybill/callback', paybillCallback);
  router.post('/till/callback', tillCallback);

  // ---- Pesapal callbacks and IPN (public webhooks, no auth) ----
  router.post('/pesapal/callback', pesapalCallback);
  router.post('/pesapal/ipn', pesapalIpn);

  // ---- Payment status (tenant-pollable, idempotent) ----
  router.get(
    '/status/:providerTransactionId',
    requireAuth,
    getPaymentStatus,
  );

  // Backward-compatible alias for M-Pesa status polling.
  router.get(
    '/mpesa/status/:checkoutRequestId',
    requireAuth,
    getPaymentStatus,
  );

  // ---- Reconciliation (tenant-initiated for own payments) ----
  router.post(
    '/reconcile/:paymentTransactionId',
    requireAuth,
    reconcilePaymentController,
  );

  // ---- Receipts ----
  router.get(
    '/receipts',
    requireAuth,
    validate(receiptQuerySchema, 'query'),
    listReceipts,
  );
  router.get(
    '/receipts/:receiptId',
    requireAuth,
    getReceipt,
  );
  router.get(
    '/receipts/:receiptId/download',
    requireAuth,
    downloadReceipt,
  );

  // ---- Tenant statement ----
  router.get(
    '/statement',
    requireAuth,
    validate(statementQuerySchema, 'query'),
    getStatement,
  );

  // ---- Deposits ----
  router.get('/deposits', requireAuth, listDeposits);

  // ---- Unmatched payments (admin/landlord) ----
  router.get(
    '/unmatched',
    requireAuth,
    listUnmatchedPayments,
  );
  router.post(
    '/unmatched/:unmatchedPaymentId/resolve',
    requireAuth,
    resolveUnmatchedPayment,
  );

  // ---- Reversals/refunds ----
  router.post('/reversals', requireAuth, validate(recordReversalSchema), recordReversal);

  // ---- Landlord financial dashboard ----
  router.get(
    '/landlord/dashboard',
    requireAuth,
    getLandlordDashboard,
  );

  return router;
}
