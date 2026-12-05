// Property expenses controllers (Task 14.5).
import type { Response, Request } from 'express';
import type { AuthUser } from '../../auth/auth.types.js';
import { ForbiddenError } from '../../../shared/errors.js';
import * as service from './expenses.service.js';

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

export async function create(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await service.createExpense(uid(req), req.body as Parameters<typeof service.createExpense>[1]) });
}
export async function list(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.listExpenses(uid(req), {
    propertyId: query.propertyId, unitId: query.unitId, expenseCategoryId: query.expenseCategoryId,
    supplierId: query.supplierId, status: query.status, currency: query.currency, from: query.from, to: query.to,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function detail(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.getExpense(uid(req), param(req, 'id')) });
}
export async function update(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.updateExpense(uid(req), param(req, 'id'), req.body as Parameters<typeof service.updateExpense>[2]) });
}
export async function submit(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.submitExpense(uid(req), param(req, 'id')) });
}
export async function approve(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.approveExpense(uid(req), param(req, 'id')) });
}
export async function reject(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { reason: string };
  res.json({ success: true, data: await service.rejectExpense(uid(req), param(req, 'id'), b.reason) });
}
export async function cancel(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { reason: string };
  res.json({ success: true, data: await service.cancelExpense(uid(req), param(req, 'id'), b.reason) });
}
export async function pay(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await service.recordPayment(uid(req), param(req, 'id'), req.body as Parameters<typeof service.recordPayment>[2]) });
}
export async function reversePayment(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { reason: string };
  res.json({ success: true, data: await service.reversePayment(uid(req), param(req, 'id'), param(req, 'paymentId'), b.reason) });
}
export async function suppliers(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.listSuppliers(uid(req)) });
}
export async function createSupplier(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await service.createSupplier(uid(req), req.body as Parameters<typeof service.createSupplier>[1]) });
}
export async function schedules(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.listSchedules(uid(req), q(req).propertyId) });
}
export async function createSchedule(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await service.createSchedule(uid(req), req.body as Parameters<typeof service.createSchedule>[1]) });
}
export async function setScheduleStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { status: string };
  res.json({ success: true, data: await service.setScheduleStatus(uid(req), param(req, 'id'), b.status) });
}
export async function reports(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.reports(uid(req), { propertyId: query.propertyId, from: query.from, to: query.to }) });
}