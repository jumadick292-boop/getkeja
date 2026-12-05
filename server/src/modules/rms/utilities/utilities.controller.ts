// Utilities configuration controllers (Task 14.7.1).
import type { Response, Request } from 'express';
import type { AuthUser } from '../../auth/auth.types.js';
import { ForbiddenError } from '../../../shared/errors.js';
import * as service from './utilities.service.js';
import * as reg from './utilities.registry.service.js';
import * as rd from './utilities.readings.service.js';
import * as billing from './utilities.billing.service.js';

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

export async function listTypes(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.listTypes() });
}
export async function list(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await service.listConfigurations(uid(req), {
    propertyId: query.propertyId, unitId: query.unitId, utilityType: query.utilityType, status: query.status,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function listByProperty(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.listPropertyConfigurations(uid(req), param(req, 'propertyId')) });
}
export async function detail(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.getConfiguration(uid(req), param(req, 'id')) });
}
export async function create(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await service.createConfiguration(uid(req), req.body as Parameters<typeof service.createConfiguration>[1]) });
}
export async function update(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.updateConfiguration(uid(req), param(req, 'id'), req.body as Parameters<typeof service.updateConfiguration>[2]) });
}
export async function deactivate(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await service.deactivateConfiguration(uid(req), param(req, 'id')) });
}

// ---- Task 14.7.2 providers ----
export async function listProviders(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await reg.listProviders(uid(req), { utilityType: query.utilityType, status: query.status, limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0) }) });
}
export async function getProvider(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.getProvider(uid(req), param(req, 'id')) });
}
export async function createProvider(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await reg.createProvider(uid(req), req.body as Parameters<typeof reg.createProvider>[1]) });
}
export async function updateProvider(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.updateProvider(uid(req), param(req, 'id'), req.body as Parameters<typeof reg.updateProvider>[2]) });
}
export async function setProviderStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { status: string };
  res.json({ success: true, data: await reg.setProviderStatus(uid(req), param(req, 'id'), b.status) });
}

// ---- accounts ----
export async function listAccounts(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await reg.listAccounts(uid(req), { propertyId: query.propertyId, providerId: query.providerId, limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0) }) });
}
export async function getAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.getAccount(uid(req), param(req, 'id')) });
}
export async function revealAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.revealAccountReference(uid(req), param(req, 'id')) });
}
export async function createAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await reg.createAccount(uid(req), req.body as Parameters<typeof reg.createAccount>[1]) });
}
export async function updateAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.updateAccount(uid(req), param(req, 'id'), req.body as Parameters<typeof reg.updateAccount>[2]) });
}
export async function deactivateAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.deactivateAccount(uid(req), param(req, 'id')) });
}

// ---- tariffs ----
export async function listTariffs(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await reg.listTariffs(uid(req), { providerId: query.providerId, utilityType: query.utilityType, limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0) }) });
}
export async function getTariff(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.getTariff(uid(req), param(req, 'id')) });
}
export async function createTariff(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await reg.createTariff(uid(req), req.body as Parameters<typeof reg.createTariff>[1]) });
}
export async function setTariffStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { status: string };
  res.json({ success: true, data: await reg.setTariffStatus(uid(req), param(req, 'id'), b.status) });
}

// ---- meters ----
export async function listMeters(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await reg.listMeters(uid(req), { propertyId: query.propertyId, unitId: query.unitId, utilityType: query.utilityType, status: query.status, limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0) }) });
}
export async function getMeter(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.getMeter(uid(req), param(req, 'id')) });
}
export async function createMeter(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await reg.createMeter(uid(req), req.body as Parameters<typeof reg.createMeter>[1]) });
}
export async function updateMeter(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.updateMeter(uid(req), param(req, 'id'), req.body as Parameters<typeof reg.updateMeter>[2]) });
}
export async function meterLifecycle(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { action: string; replacementMeterId?: string };
  res.json({ success: true, data: await reg.meterLifecycle(uid(req), param(req, 'id'), b.action, b.replacementMeterId) });
}

// ---- groups ----
export async function listGroups(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await reg.listGroups(uid(req), { propertyId: query.propertyId, limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0) }) });
}
export async function getGroup(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.getGroup(uid(req), param(req, 'id')) });
}
export async function createGroup(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await reg.createGroup(uid(req), req.body as Parameters<typeof reg.createGroup>[1]) });
}
export async function setGroupStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { status: string };
  res.json({ success: true, data: await reg.setGroupStatus(uid(req), param(req, 'id'), b.status) });
}
export async function setGroupAllocation(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.updateGroupAllocation(
    uid(req),
    param(req, 'id'),
    req.body as Parameters<typeof reg.updateGroupAllocation>[2],
  ) });
}
export async function addGroupUnit(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { unitId: string; allocationWeight?: number };
  res.status(201).json({ success: true, data: await reg.addGroupUnit(uid(req), param(req, 'id'), b.unitId, b.allocationWeight) });
}
export async function removeGroupUnit(req: AuthenticatedRequest, res: Response): Promise<void> {
  await reg.removeGroupUnit(uid(req), param(req, 'id'), param(req, 'unitId'));
  res.json({ success: true, data: { removed: true } });
}
export async function listUnits(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await reg.listUnits(uid(req), param(req, 'propertyId')) });
}
// ---- Task 14.7.3 readings / consumption / anomalies ----
export async function submitReading(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await rd.submitReading(uid(req), req.body as Parameters<typeof rd.submitReading>[1]) });
}
export async function listReadings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await rd.listReadings(uid(req), {
    meterId: query.meterId, propertyId: query.propertyId, unitId: query.unitId, status: query.status,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function getReading(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await rd.getReading(uid(req), param(req, 'id')) });
}
export async function verifyReading(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await rd.verifyReading(uid(req), param(req, 'id')) });
}
export async function rejectReading(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { reason: string };
  res.json({ success: true, data: await rd.rejectReading(uid(req), param(req, 'id'), b.reason) });
}
export async function correctReading(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({ success: true, data: await rd.correctReading(uid(req), param(req, 'id'), req.body as Parameters<typeof rd.correctReading>[2]) });
}
export async function meterConsumption(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await rd.getMeterConsumption(uid(req), param(req, 'meterId')) });
}
export async function listAnomalies(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await rd.listAnomalies(uid(req), {
    propertyId: query.propertyId, meterId: query.meterId, reviewStatus: query.reviewStatus,
    limit: Number(query.limit ?? 50), offset: Number(query.offset ?? 0),
  }) });
}
export async function resolveAnomaly(req: AuthenticatedRequest, res: Response): Promise<void> {
  const b = req.body as { reviewStatus: string; reason?: string | null };
  res.json({ success: true, data: await rd.resolveAnomaly(uid(req), param(req, 'id'), b.reviewStatus, b.reason ?? null) });
}
export async function billReading(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await billing.billVerifiedReading(uid(req), param(req, 'id')) });
}
export async function getSupplierBillAllocation(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.json({ success: true, data: await billing.getSupplierBillAllocation(uid(req), param(req, 'id')) });
}
export async function linkSupplierBillAllocation(req: AuthenticatedRequest, res: Response): Promise<void> {
  res.status(201).json({
    success: true,
    data: await billing.linkSupplierBillAllocation(
      uid(req),
      param(req, 'id'),
      req.body as Parameters<typeof billing.linkSupplierBillAllocation>[2],
    ),
  });
}
export async function reverseSupplierBillAllocation(req: AuthenticatedRequest, res: Response): Promise<void> {
  const body = req.body as { reason: string };
  res.json({
    success: true,
    data: await billing.reverseSupplierBillAllocation(uid(req), param(req, 'id'), body.reason),
  });
}
export async function listBillingRuns(req: AuthenticatedRequest, res: Response): Promise<void> {
  const query = q(req);
  res.json({ success: true, data: await billing.listBillingRuns(
    uid(req),
    query.propertyId!,
    Number(query.limit ?? 50),
    Number(query.offset ?? 0),
  ) });
}
