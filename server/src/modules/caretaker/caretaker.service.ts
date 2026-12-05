// Caretaker operations service (Task 14.10). Read-only; scoped by caretaker property assignments.
import { ForbiddenError } from '../../shared/errors.js';
import * as repo from './caretaker.repository.js';

export async function dashboard(userId: string) {
  return repo.getSummary(userId, await repo.assignedPropertyIds(userId));
}
export async function properties(userId: string) {
  return repo.listProperties(await repo.assignedPropertyIds(userId));
}
export async function maintenance(userId: string) {
  return repo.listMaintenance(userId, await repo.assignedPropertyIds(userId));
}

export async function maintenanceDetail(userId: string, requestId: string) {
  const propertyIds = await repo.assignedPropertyIds(userId);
  const request = await repo.findMaintenanceForCaretaker(requestId, userId, propertyIds);
  if (!request) throw new ForbiddenError('Maintenance request not found or not assigned');
  return request;
}

export async function updateMaintenance(
  userId: string,
  requestId: string,
  status: string,
  resolutionNotes: string | null,
) {
  const allowed = new Set(['acknowledged', 'in_progress', 'awaiting_parts_access', 'resolved']);
  if (!allowed.has(status)) throw new ForbiddenError('Invalid caretaker maintenance status');
  await maintenanceDetail(userId, requestId);
  const updated = await repo.updateMaintenanceForCaretaker(requestId, userId, status, resolutionNotes);
  if (!updated) throw new ForbiddenError('Maintenance request is not assigned to you');
  return updated;
}
export async function readings(userId: string) {
  return repo.listPendingReadings(await repo.assignedPropertyIds(userId));
}
export async function profile(userId: string) {
  const p = await repo.getProfile(userId);
  if (!p) throw new ForbiddenError('No caretaker profile is associated with this account');
  return p;
}

export async function assignedViewings(userId: string) {
  return repo.listAssignedViewings(userId);
}

export async function viewingDetailForCaretaker(caretakerId: string, visitId: string) {
  const visit = await repo.findViewingByIdForCaretaker(visitId);
  if (!visit) throw new ForbiddenError('Viewing not found');
  const isAssigned = visit.assignedToUserId === caretakerId;
  const propertyIds = await repo.assignedPropertyIds(caretakerId);
  const hasPropertyAccess = propertyIds.includes(visit.propertyId);
  if (isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('Property assignment is no longer active');
  }
  if (!isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('You are not assigned to this viewing');
  }
  return visit;
}

export async function recordViewingCoordination(
  caretakerId: string,
  visitId: string,
  data: { attended: boolean; coordinationOutcome: string | null; notes: string | null },
) {
  const visit = await repo.findViewingByIdForCaretaker(visitId);
  if (!visit) throw new ForbiddenError('Viewing not found');
  const isAssigned = visit.assignedToUserId === caretakerId;
  const propertyIds = await repo.assignedPropertyIds(caretakerId);
  const hasPropertyAccess = propertyIds.includes(visit.propertyId);
  if (isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('Property assignment is no longer active');
  }
  if (!isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('You are not assigned to this viewing');
  }
  return repo.recordViewingCoordination(visitId, caretakerId, data);
}