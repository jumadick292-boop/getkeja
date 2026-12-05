import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { validate } from '../../middleware/validate.js';
import * as controller from './marketplace-invoices.controller.js';

const requestIdSchema = z.object({ requestId: z.string().uuid() }).strict();
const invoiceIdSchema = z.object({ invoiceId: z.string().uuid() }).strict();
const paySchema = z.object({
  amount: z.coerce.number().positive().max(100_000_000),
  provider: z.enum(['mpesa', 'mpesa_paybill', 'mpesa_till', 'pesapal']).default('mpesa'),
  phoneNumber: z.string().trim().max(50).optional(),
  idempotencyKey: z.string().trim().min(1).max(255),
}).strict();

export function createMarketplaceInvoiceRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/invoices', controller.listCustomerInvoices);
  router.get('/invoices/:invoiceId', validate(invoiceIdSchema, 'params'), controller.getCustomerInvoice);
  router.post('/invoices/:invoiceId/pay', validate(invoiceIdSchema, 'params'), validate(paySchema), controller.payInvoice);
  router.get('/requests/:requestId/invoices', validate(requestIdSchema, 'params'), controller.listRequestInvoices);
  router.post('/requests/:requestId/invoices', validate(requestIdSchema, 'params'), controller.createRequestInvoice);
  router.get('/provider/requests/:requestId/invoice', validate(requestIdSchema, 'params'), controller.getProviderRequestInvoice);

  return router;
}
