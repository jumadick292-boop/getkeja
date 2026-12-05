import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.middleware.js';
import type {
  ApplicationQuery,
  ListingQuery,
  PropertyQuery,
  TenancyQuery,
} from './rental-admin.service.js';
import * as service from './rental-admin.service.js';

function param(req: AuthenticatedRequest, name: string): string {
  return String(req.params[name]);
}

export async function overview(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.overview() }); } catch (error) { next(error); }
}

export async function properties(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.properties(req.query as unknown as PropertyQuery) }); } catch (error) { next(error); }
}

export async function propertyDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.propertyDetail(param(req, 'id')) }); } catch (error) { next(error); }
}

export async function listings(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.listings(req.query as unknown as ListingQuery) }); } catch (error) { next(error); }
}

export async function listingDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.listingDetail(param(req, 'id')) }); } catch (error) { next(error); }
}

export async function applications(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.applications(req.query as unknown as ApplicationQuery) }); } catch (error) { next(error); }
}

export async function applicationDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.applicationDetail(param(req, 'id')) }); } catch (error) { next(error); }
}

export async function tenancies(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.tenancies(req.query as unknown as TenancyQuery) }); } catch (error) { next(error); }
}

export async function tenancyDetail(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try { res.json({ success: true, data: await service.tenancyDetail(param(req, 'id')) }); } catch (error) { next(error); }
}
