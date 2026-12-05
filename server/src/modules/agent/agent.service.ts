// Agent operations service (Task 14.10). Read-only; scoped by letting_agent property assignments.
import { ForbiddenError } from '../../shared/errors.js';
import * as repo from './agent.repository.js';
import {
  confirmVisit,
  completeVisit,
  markNoShow as markVisitNoShow,
} from '../site-visits/site-visit-lifecycle.js';

async function scope(userId: string): Promise<string[]> {
  return repo.assignedPropertyIds(userId);
}

export async function dashboard(userId: string) {
  const propertyIds = await scope(userId);
  return repo.getSummary(userId, propertyIds);
}

export async function listings(userId: string) {
  return repo.listListings(await scope(userId));
}

export async function enquiries(userId: string) {
  return repo.listEnquiries(await scope(userId));
}

export async function viewings(userId: string) {
  return repo.listViewings(await scope(userId));
}

export async function assignedViewings(userId: string) {
  return repo.listAssignedViewings(userId);
}

export async function assignedEnquiries(userId: string) {
  return repo.listAssignedEnquiries(userId);
}

export async function applications(userId: string) {
  return repo.listApplications(await scope(userId));
}

export async function profile(userId: string) {
  const p = await repo.getProfile(userId);
  if (!p) throw new ForbiddenError('No agent profile is associated with this account');
  return p;
}

export async function confirmViewing(agentId: string, visitId: string, hostNotes?: string | null) {
  const visit = await repo.findSiteVisitByIdForAgent(visitId);
  if (!visit) throw new ForbiddenError('Viewing not found or not accessible');
  const isAssigned = visit.assignedToUserId === agentId;
  const propertyIds = await scope(agentId);
  const hasPropertyAccess = propertyIds.includes(visit.propertyId);
  if (isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('Property assignment is no longer active');
  }
  if (!isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('You are not assigned to this viewing');
  }
  return confirmVisit({ visitId, userId: agentId, hostNotes });
}

export async function completeViewing(
  agentId: string,
  visitId: string,
  outcome: string | null,
  hostNotes: string | null,
) {
  const visit = await repo.findSiteVisitByIdForAgent(visitId);
  if (!visit) throw new ForbiddenError('Viewing not found or not accessible');
  const isAssigned = visit.assignedToUserId === agentId;
  const propertyIds = await scope(agentId);
  const hasPropertyAccess = propertyIds.includes(visit.propertyId);
  if (isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('Property assignment is no longer active');
  }
  if (!isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('You are not assigned to this viewing');
  }
  return completeVisit({ visitId, userId: agentId, outcome, hostNotes });
}

export async function markNoShow(agentId: string, visitId: string, reason: string | null) {
  const visit = await repo.findSiteVisitByIdForAgent(visitId);
  if (!visit) throw new ForbiddenError('Viewing not found or not accessible');
  const isAssigned = visit.assignedToUserId === agentId;
  const propertyIds = await scope(agentId);
  const hasPropertyAccess = propertyIds.includes(visit.propertyId);
  if (isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('Property assignment is no longer active');
  }
  if (!isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('You are not assigned to this viewing');
  }
  return markVisitNoShow({ visitId, userId: agentId, reason });
}

export async function recordEnquiryFollowUp(
  agentId: string,
  enquiryId: string,
  data: {
    status?: string | null;
    message?: string | null;
    followUpDate?: string | null;
    internalNotes?: string | null;
  },
) {
  const enquiry = await repo.findEnquiryByIdForAgent(enquiryId);
  if (!enquiry) throw new ForbiddenError('Enquiry not found or not accessible');
  const isAssigned = enquiry.assignedToUserId === agentId;
  const propertyIds = await scope(agentId);
  const hasPropertyAccess = propertyIds.includes(enquiry.propertyId);
  if (isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('Property assignment is no longer active');
  }
  if (!isAssigned && !hasPropertyAccess) {
    throw new ForbiddenError('You are not assigned to this enquiry');
  }
  return repo.updateEnquiryForAgent(enquiryId, {
    status: data.status ?? undefined,
    message: data.message ?? undefined,
    followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
    internalNotes: data.internalNotes ?? undefined,
  }, agentId);
}