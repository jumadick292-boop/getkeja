// Statements controllers (Task 14.6).
import type { Response, Request } from 'express';
import type { AuthUser } from '../../auth/auth.types.js';
import { ForbiddenError } from '../../../shared/errors.js';
import * as service from './statements.service.js';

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

export async function dashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
  const propertyId = q(req).propertyId ?? null;
  res.json({ success: true, data: await service.dashboard(uid(req), propertyId) });
}
export async function preview(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as Parameters<typeof service.preview>[1];
  res.json({ success: true, data: await service.preview(uid(req), b) });
}
export async function generate(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as Parameters<typeof service.generate>[1];
  res.status(201).json({ success: true, data: await service.generate(uid(req), b) });
}
export async function history(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.history(uid(req), {
    propertyId: query.propertyId, status: query.status,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function detail(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.detail(uid(req), param(req, 'id')) });
}
export async function transactions(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  const full = await service.detail(uid(req), param(req, 'id'));
  const snap = full.snapshot as { transactions?: Array<Record<string, unknown>> };
  let rows = snap.transactions ?? [];
  if (query.type) rows = rows.filter((t) => t.category === query.type || t.sourceType === query.type);
  const limit = Number(query.limit ?? 100); const offset = Number(query.offset ?? 0);
  res.json({ success: true, data: rows.slice(offset, offset + limit), total: rows.length });
}
export async function reconciliation(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.reconciliation(uid(req), param(req, 'id')) });
}
export async function exportFile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const format = (q(req).format === 'csv' ? 'csv' : 'pdf') as 'pdf' | 'csv';
  const out = await service.exportStatement(uid(req), param(req, 'id'), format);
  res.setHeader('Content-Type', out.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
  if (out.format === 'pdf') res.send(Buffer.from(out.content, 'base64'));
  else res.send(out.content);
}