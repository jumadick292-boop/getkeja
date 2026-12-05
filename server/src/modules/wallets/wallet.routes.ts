import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { requireAuth, requirePermission } from '../auth/authorization.middleware.js';
import {
  fundingAttemptIdParamSchema,
  propertyIdParamSchema,
  walletFundingSchema,
  walletIdParamSchema,
  walletInvoicePaymentSchema,
  walletQuerySchema,
} from './wallet.schema.js';
import * as controller from './wallet.controller.js';

export function createWalletRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/customer/summary', controller.customerSummary);
  router.get('/customer/transactions', validate(walletQuerySchema, 'query'), controller.customerTransactions);
  router.post('/customer/funding', validate(walletFundingSchema), controller.initiateFunding);
  router.get('/customer/funding/:fundingAttemptId', validate(fundingAttemptIdParamSchema, 'params'), controller.fundingStatus);
  router.get('/customer/invoices/eligible', controller.eligibleInvoices);
  router.post('/customer/invoices/pay', validate(walletInvoicePaymentSchema), controller.payInvoice);
  router.get('/provider/summary', controller.providerSummary);
  router.get('/provider/transactions', validate(walletQuerySchema, 'query'), controller.providerTransactions);
  router.get('/properties/:propertyId/summary', validate(propertyIdParamSchema, 'params'), controller.propertySummary);
  router.get('/properties/:propertyId/transactions', validate(propertyIdParamSchema, 'params'), validate(walletQuerySchema, 'query'), controller.propertyTransactions);

  router.get('/admin/accounts', requirePermission('wallet.admin.view'), validate(walletQuerySchema, 'query'), controller.adminAccounts);
  router.get('/admin/accounts/:walletAccountId', requirePermission('wallet.admin.view'), validate(walletIdParamSchema, 'params'), controller.adminAccountDetail);
  router.get('/admin/accounts/:walletAccountId/transactions', requirePermission('wallet.admin.transactions.view'), validate(walletIdParamSchema, 'params'), validate(walletQuerySchema, 'query'), controller.adminAccountTransactions);

  return router;
}
