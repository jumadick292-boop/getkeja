import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import { ForbiddenError } from '../../shared/errors.js';
import * as service from './wallet.service.js';

function authUserId(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}

function param(req: AuthenticatedRequest, name: string): string {
  return String(req.params[name]);
}

export async function customerSummary(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.customerWallet(authUserId(req)) });
}
export async function customerTransactions(req: AuthenticatedRequest, res: Response) {
  const q = req.query as unknown as { limit: number; offset: number };
  res.json({ success: true, data: await service.customerTransactions(authUserId(req), q.limit, q.offset) });
}
export async function providerSummary(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.providerWallet(authUserId(req)) });
}
export async function providerTransactions(req: AuthenticatedRequest, res: Response) {
  const q = req.query as unknown as { limit: number; offset: number };
  res.json({ success: true, data: await service.providerTransactions(authUserId(req), q.limit, q.offset) });
}
export async function propertySummary(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.propertyOwnerWallet(authUserId(req), param(req, 'propertyId')) });
}
export async function propertyTransactions(req: AuthenticatedRequest, res: Response) {
  const q = req.query as unknown as { limit: number; offset: number };
  res.json({ success: true, data: await service.propertyOwnerTransactions(authUserId(req), param(req, 'propertyId'), q.limit, q.offset) });
}
export async function adminAccounts(req: AuthenticatedRequest, res: Response) {
  const q = req.query as unknown as { limit: number; offset: number };
  res.json({ success: true, data: await service.adminAccounts(q.limit, q.offset) });
}
export async function adminAccountDetail(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.adminAccountDetail(param(req, 'walletAccountId')) });
}
export async function adminAccountTransactions(req: AuthenticatedRequest, res: Response) {
  const q = req.query as unknown as { limit: number; offset: number };
  res.json({ success: true, data: await service.adminAccountTransactions(param(req, 'walletAccountId'), q.limit, q.offset) });
}

export async function initiateFunding(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({
    success: true,
    data: await service.initiateCustomerFunding(authUserId(req), req.body as {
      amount: number;
      provider: 'mpesa' | 'pesapal';
      phoneNumber?: string;
      idempotencyKey: string;
    }),
  });
}

export async function fundingStatus(req: AuthenticatedRequest, res: Response) {
  res.json({
    success: true,
    data: await service.customerFundingStatus(authUserId(req), param(req, 'fundingAttemptId')),
  });
}

export async function eligibleInvoices(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, data: await service.eligibleCustomerInvoices(authUserId(req)) });
}

export async function payInvoice(req: AuthenticatedRequest, res: Response) {
  res.status(201).json({
    success: true,
    data: await service.payInvoiceWithWallet(authUserId(req), req.body as {
      invoiceId: string;
      amount: number;
      idempotencyKey: string;
    }),
  });
}
