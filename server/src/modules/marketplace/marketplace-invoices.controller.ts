import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { ForbiddenError } from '../../shared/errors.js';
import * as service from './marketplace-invoices.service.js';

function uid(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}
function param(req: AuthenticatedRequest, name: string): string {
  return String(req.params[name]);
}

export async function listCustomerInvoices(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.listCustomerInvoices(uid(req)) });
}
export async function getCustomerInvoice(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.getCustomerInvoice(uid(req), param(req, 'invoiceId')) });
}
export async function payInvoice(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({ success: true, data: await service.payInvoice(uid(req), param(req, 'invoiceId'), req.body) });
}
export async function listRequestInvoices(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.listRequestInvoices(uid(req), param(req, 'requestId')) });
}
export async function createRequestInvoice(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({ success: true, data: await service.createRequestInvoice(uid(req), param(req, 'requestId')) });
}

export async function getProviderRequestInvoice(req: AuthenticatedRequest, res: Response) {
  const organizationId = typeof req.query.organizationId === 'string' ? req.query.organizationId : null;
  res.json({ success: true, data: await service.getProviderRequestInvoice(uid(req), param(req, 'requestId'), organizationId) });
}
