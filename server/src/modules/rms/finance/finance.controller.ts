// Finance controllers (Task 14.2).
import type { Response, Request } from 'express';
import type { AuthUser } from '../../auth/auth.types.js';
import { ForbiddenError } from '../../../shared/errors.js';
import * as service from './finance.service.js';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

function assertAuth(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}

function param(req: AuthenticatedRequest, name: string): string {
  const v = req.params[name];
  return (Array.isArray(v) ? v[0] : v) as string;
}

export async function invoiceSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.invoiceSummary(userId, param(req, 'invoiceId')) });
}

export async function invoiceAllocations(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.invoiceAllocations(userId, param(req, 'invoiceId')) });
}

export async function reconcile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.reconcile(userId, param(req, 'invoiceId')) });
}

export async function unapplied(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { tenantId?: string; propertyId?: string };
  res.json({ success: true, data: await service.unapplied(userId, { tenantId: q.tenantId, propertyId: q.propertyId }) });
}

export async function allocate(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as { paymentId: string; invoiceId: string; amount: number; idempotencyKey?: string; notes?: string | null };
  res.status(201).json({ success: true, data: await service.allocate(userId, body) });
}

export async function autoAllocate(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as { paymentId: string };
  res.json({ success: true, data: await service.autoAllocate(userId, body.paymentId) });
}

export async function reverse(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const reason = (req.body as { reason?: string })?.reason ?? '';
  res.json({ success: true, data: await service.reverse(userId, param(req, 'allocationId'), reason) });
}

export async function transactionDetail(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.transactionDetail(userId, param(req, 'paymentId')) });
}

export async function ledger(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { currency?: string; limit?: string; offset?: string };
  res.json({ success: true, data: await service.ledgerEntries(userId, {
    currency: q.currency, limit: q.limit ? Number(q.limit) : 50, offset: q.offset ? Number(q.offset) : 0,
  }) });
}

export async function ledgerLines(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.ledgerEntryLines(userId, param(req, 'entryId')) });
}

export async function propertyActivity(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.propertyActivity(userId, param(req, 'propertyId')) });
}