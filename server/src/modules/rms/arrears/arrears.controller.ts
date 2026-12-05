// Arrears & debt management controllers (Task 14.4).
import type { Response, Request } from 'express';
import type { AuthUser } from '../../auth/auth.types.js';
import { ForbiddenError } from '../../../shared/errors.js';
import * as service from './arrears.service.js';

interface AuthenticatedRequest extends Request { user?: AuthUser; }
function uid(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}
function param(req: AuthenticatedRequest, name: string): string {
  const v = req.params[name];
  return (Array.isArray(v) ? v[0] : v) as string;
}
function q(req: AuthenticatedRequest) { return req.query as Record<string, string | undefined>; }

export async function summary(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.dashboard(uid(req), { propertyId: q(req).propertyId }) });
}
export async function listInvoices(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.listInvoices(uid(req), {
    propertyId: query.propertyId, tenancyId: query.tenancyId,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function detail(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.detail(uid(req), param(req, 'invoiceId')) });
}
export async function propertySummary(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.propertySummary(uid(req), param(req, 'propertyId')) });
}
export async function tenancySummary(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.tenancySummary(uid(req), param(req, 'tenancyId')) });
}
export async function mine(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.mine(uid(req)) });
}
export async function ageing(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.ageingReport(uid(req), { propertyId: q(req).propertyId }) });
}

export async function createPromise(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as Parameters<typeof service.createPromise>[1];
  res.status(201).json({ success: true, data: await service.createPromise(uid(req), b) });
}
export async function respondPromise(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { action: 'accept' | 'cancel' };
  res.json({ success: true, data: await service.respondPromise(uid(req), param(req, 'promiseId'), b.action) });
}
export async function listPromises(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.listPromises(uid(req), {
    propertyId: query.propertyId, invoiceId: query.invoiceId,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}

export async function submitDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as Parameters<typeof service.submitDispute>[1];
  res.status(201).json({ success: true, data: await service.submitDispute(uid(req), b) });
}
export async function listDisputes(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.listDisputes(uid(req), {
    propertyId: query.propertyId, status: query.status,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function getDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.getDispute(uid(req), param(req, 'disputeId')) });
}
export async function reviewDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as Parameters<typeof service.reviewDispute>[2];
  res.json({ success: true, data: await service.reviewDispute(uid(req), param(req, 'disputeId'), b) });
}
export async function withdrawDispute(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.withdrawDispute(uid(req), param(req, 'disputeId')) });
}

export async function generateReminders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = (req.body ?? {}) as { propertyId?: string };
  res.json({ success: true, data: await service.generateReminders(uid(req), { propertyId: b.propertyId }) });
}
export async function listReminders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.listReminders(uid(req), {
    invoiceId: query.invoiceId, limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function activity(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.activity(uid(req), {
    propertyId: query.propertyId, invoiceId: query.invoiceId,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}