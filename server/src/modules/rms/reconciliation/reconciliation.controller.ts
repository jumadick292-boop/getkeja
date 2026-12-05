// Reconciliation + receipts controllers (Task 14.3).
import type { Response, Request } from 'express';
import type { AuthUser } from '../../auth/auth.types.js';
import { ForbiddenError } from '../../../shared/errors.js';
import * as service from './reconciliation.service.js';

interface AuthenticatedRequest extends Request { user?: AuthUser; }

function assertAuth(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}
function param(req: AuthenticatedRequest, name: string): string {
  const v = req.params[name];
  return (Array.isArray(v) ? v[0] : v) as string;
}

export async function importEvidence(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as Parameters<typeof service.importEvidence>[1];
  res.status(201).json({ success: true, data: await service.importEvidence(userId, body) });
}

export async function runReconciliation(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = (req.body ?? {}) as { force?: boolean };
  res.json({ success: true, data: await service.runReconciliation(userId, param(req, 'batchId'), { force: body.force }) });
}

export async function listBatches(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { limit?: string; offset?: string };
  res.json({ success: true, data: await service.listBatches(userId, Number(q.limit ?? 50), Number(q.offset ?? 0)) });
}

export async function getBatch(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getBatch(userId, param(req, 'batchId')) });
}

export async function listMatches(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { limit?: string; offset?: string };
  res.json({ success: true, data: await service.listMatches(userId, param(req, 'batchId'), Number(q.limit ?? 50), Number(q.offset ?? 0)) });
}

export async function listUnmatched(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { limit?: string; offset?: string };
  res.json({ success: true, data: await service.listUnmatched(userId, param(req, 'batchId'), Number(q.limit ?? 50), Number(q.offset ?? 0)) });
}

export async function listExceptions(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { status?: string; batchId?: string; limit?: string; offset?: string };
  res.json({ success: true, data: await service.listExceptions(userId, {
    status: q.status, batchId: q.batchId, limit: Number(q.limit ?? 50), offset: Number(q.offset ?? 0),
  }) });
}

export async function getException(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getException(userId, param(req, 'exceptionId')) });
}

export async function assignException(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = (req.body ?? {}) as { note?: string | null };
  res.json({ success: true, data: await service.assignException(userId, param(req, 'exceptionId'), body.note ?? null) });
}

export async function resolveException(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as { resolution: string; reason: string };
  res.json({ success: true, data: await service.resolveException(userId, param(req, 'exceptionId'), body.resolution, body.reason) });
}

export async function rejectException(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as { reason: string };
  res.json({ success: true, data: await service.rejectException(userId, param(req, 'exceptionId'), body.reason) });
}

export async function listReceipts(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const q = req.query as { propertyId?: string; limit?: string; offset?: string };
  res.json({ success: true, data: await service.listReceipts(userId, {
    propertyId: q.propertyId, limit: Number(q.limit ?? 50), offset: Number(q.offset ?? 0),
  }) });
}

export async function getReceipt(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  res.json({ success: true, data: await service.getReceipt(userId, param(req, 'receiptId')) });
}

export async function correctReceipt(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as { reason: string };
  res.json({ success: true, data: await service.correctReceipt(userId, param(req, 'receiptId'), body.reason) });
}

export async function voidReceipt(req: AuthenticatedRequest, res: Response): Promise<void> {
  const userId = assertAuth(req);
  const body = req.body as { reason: string };
  await service.voidReceipt(userId, param(req, 'receiptId'), body.reason);
  res.json({ success: true, data: { voided: true } });
}