// Agent operations controller (Task 14.10).
import type { NextFunction, Request, Response } from 'express';
import * as service from './agent.service.js';

function uid(req: Request): string {
  const u = (req as unknown as { user?: { id: string } }).user;
  if (!u) throw new Error('unauthenticated');
  return u.id;
}

export async function getDashboard(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.dashboard(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listListings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.listings(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listEnquiries(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.enquiries(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listViewings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.viewings(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listAssignedViewings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.assignedViewings(uid(req)) }); }
  catch (e) { next(e); }
}
export async function listAssignedEnquiries(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.assignedEnquiries(uid(req)) }); }
  catch (e) { next(e); }
}
export async function confirmViewing(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { hostNotes } = req.body as { hostNotes?: string | null };
    res.json({ success: true, data: await service.confirmViewing(uid(req), getParam(req, 'visitId'), hostNotes ?? null) });
  } catch (e) { next(e); }
}
export async function completeViewing(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { outcome, hostNotes } = req.body as { outcome?: string | null; hostNotes?: string | null };
    res.json({ success: true, data: await service.completeViewing(uid(req), getParam(req, 'visitId'), outcome ?? null, hostNotes ?? null) });
  } catch (e) { next(e); }
}
export async function markNoShow(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { reason } = req.body as { reason?: string | null };
    res.json({ success: true, data: await service.markNoShow(uid(req), getParam(req, 'visitId'), reason ?? null) });
  } catch (e) { next(e); }
}
export async function recordEnquiryFollowUp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { status, message, followUpDate, internalNotes } = req.body as {
      status?: string | null; message?: string | null; followUpDate?: string | null; internalNotes?: string | null;
    };
    res.json({ success: true, data: await service.recordEnquiryFollowUp(uid(req), getParam(req, 'enquiryId'), { status, message, followUpDate, internalNotes }) });
  } catch (e) { next(e); }
}
export async function listApplications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try { res.json({ success: true, data: await service.applications(uid(req)) }); }
  catch (e) { next(e); }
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