import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requirePermission } from '../auth/authorization.middleware.js';
import * as controller from './admin-finance.controller.js';
import {
  auditQuerySchema,
  depositQuerySchema,
  financeIdSchema,
  invoiceQuerySchema,
  overviewQuerySchema,
  receiptQuerySchema,
  reconciliationExceptionQuerySchema,
  reconciliationQuerySchema,
  trendsQuerySchema,
  transactionQuerySchema,
} from './admin-finance.schema.js';

export function createAdminFinanceRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/overview', requirePermission('finance.overview.view'), validate(overviewQuerySchema, 'query'), controller.overview);
  router.get('/trends', requirePermission('finance.overview.view'), validate(trendsQuerySchema, 'query'), controller.trends);
  router.get('/transactions', requirePermission('finance.transactions.view'), validate(transactionQuerySchema, 'query'), controller.transactions);
  router.get('/transactions/:id', requirePermission('finance.transactions.view'), validate(financeIdSchema, 'params'), controller.transactionDetail);
  router.get('/invoices', requirePermission('finance.invoices.view'), validate(invoiceQuerySchema, 'query'), controller.invoices);
  router.get('/invoices/:id', requirePermission('finance.invoices.view'), validate(financeIdSchema, 'params'), controller.invoiceDetail);
  router.get('/receipts', requirePermission('finance.receipts.view'), validate(receiptQuerySchema, 'query'), controller.receipts);
  router.get('/receipts/:id', requirePermission('finance.receipts.view'), validate(financeIdSchema, 'params'), controller.receiptDetail);
  router.get('/reconciliation/batches', requirePermission('finance.reconciliation.view'), validate(reconciliationQuerySchema, 'query'), controller.reconciliationBatches);
  router.get('/reconciliation/batches/:id', requirePermission('finance.reconciliation.view'), validate(financeIdSchema, 'params'), controller.reconciliationBatchDetail);
  router.get('/reconciliation/exceptions', requirePermission('finance.reconciliation.view'), validate(reconciliationExceptionQuerySchema, 'query'), controller.reconciliationExceptions);
  router.get('/deposits', requirePermission('finance.deposits.view'), validate(depositQuerySchema, 'query'), controller.deposits);
  router.get('/deposits/:id', requirePermission('finance.deposits.view'), validate(financeIdSchema, 'params'), controller.depositDetail);
  router.get('/audit', requirePermission('finance.audit.view'), validate(auditQuerySchema, 'query'), controller.audit);
  router.get('/integrations', requirePermission('finance.integrations.view'), controller.integrations);

  return router;
}
