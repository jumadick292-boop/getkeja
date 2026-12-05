// Caretaker operations controller (Task 14.10).
import type { NextFunction, Request, Response } from 'express';
import * as service from './caretaker.service.js';

function uid(req: Request): string {
  const u = (req as unknown as { user?: { id: string } }).user;
  if (!u) throw new Error('unauthenticated');
  return u.id;
}

export async function getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.dashboard(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listProperties(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.properties(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listMaintenance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.maintenance(uid(req)) }); }
  catch (e) { next(e); }
}
export async function getMaintenanceDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.maintenanceDetail(uid(req), getParam(req, 'requestId')) }); }
  catch (e) { next(e); }
}
export async function updateMaintenance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = req.body as { status?: string; resolutionNotes?: string | null };
    res.json({ success: true, data: await service.updateMaintenance(
      uid(req),
      getParam(req, 'requestId'),
      body.status ?? '',
      body.resolutionNotes ?? null,
    ) });
  } catch (e) { next(e); }
}
export async function listReadings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.readings(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listAssignedViewings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.assignedViewings(uid(req)) }); }
  catch (e) { next(e); }
}
export async function getViewingDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ success: true, data: await service.viewingDetailForCaretaker(uid(req), getParam(req, 'visitId')) });
  } catch (e) { next(e); }
}
export async function recordViewingCoordination(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { attended, coordinationOutcome, notes } = req.body as {
      attended?: boolean; coordinationOutcome?: string | null; notes?: string | null;
    };
    res.json({ success: true, data: await service.recordViewingCoordination(uid(req), getParam(req, 'visitId'), {
      attended: attended ?? false,
      coordinationOutcome: coordinationOutcome ?? null,
      notes: notes ?? null,
    }) });
  } catch (e) { next(e); }
}
export async function getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.profile(uid(req)) }); }
  catch (e) { next(e); }
}

function getParam(req: Request, name: string): string {
  const v = req.params[name];
  if (!v) throw new Error(`Missing parameter: ${name}`);
  return Array.isArray(v) ? (v[0] ?? '') : v;
}