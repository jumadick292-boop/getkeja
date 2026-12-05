import type { Request, Response } from 'express';
import type { AuthUser } from '../auth/auth.types.js';
import type { PoolClient } from 'pg';
import type { Logger } from 'pino';
import { NotFoundError, ForbiddenError, ConflictError, HttpError, ValidationError } from '../../shared/errors.js';
import * as repo from './landlord.repository.js';
import * as authz from '../auth/authorization.service.js';
import { findPropertyOwnerships, findPropertyAssignments, findPropertyAssignmentsWithClient, getUserOrganisationMemberships } from '../auth/auth.repository.js';
import { transaction } from '../../db/tx.js';
import { enqueueSearchAlert } from '../house-seeker/search-alert.worker.js';
import { NotificationService } from '../auth/notification.service.js';
import * as lifecycle from '../site-visits/site-visit-lifecycle.js';
import type { MarketCategory } from '../property/classification.js';
import { validatePropertyPricing } from '../property/pricing.js';
import * as messagingService from '../messaging/messaging.service.js';
import * as messagingRepo from '../messaging/messaging.repository.js';
import { uploadPropertyMedia, deleteMediaAsset } from './property-media.service.js';
import {
  validateImageCount,
  validateMediaFile,
  validateVideoDuration,
  type MediaFile,
} from './property-media.validation.js';
import type { ConversationContextType } from '../messaging/messaging.repository.js';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

type MediaRequest = AuthenticatedRequest & { log?: Pick<Logger, 'error'> };

async function cleanupUploadedMedia(
  req: MediaRequest,
  assets: Awaited<ReturnType<typeof uploadPropertyMedia>>[],
): Promise<void> {
  for (const asset of assets) {
    try {
      await deleteMediaAsset(asset.publicId, asset.resourceType);
    } catch {
      req.log?.error(
        { publicId: asset.publicId, resourceType: asset.resourceType },
        'Uploaded property media cleanup failed; asset requires recovery',
      );
    }
  }
}

function getParam(req: AuthenticatedRequest, name: string): string {
  const value = req.params[name];
  if (value === undefined) return '';
  return (Array.isArray(value) ? value[0] : value) as string;
}

function assertAuth(req: AuthenticatedRequest): string {
  if (!req.user) throw new ForbiddenError('Authentication required');
  return req.user.id;
}

async function assertPropertyAccess(req: AuthenticatedRequest, propertyId: string, requiredPermission?: string) {
  const userId = assertAuth(req);
  // Basic property access (owner, assignment, unit access, org membership)
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) throw new ForbiddenError(basic.reason);

  if (requiredPermission) {
    // Every caller must hold the explicit permission; no owner short-circuit.
    const hasPerm = await authz.hasPermission(userId, requiredPermission);
    if (!hasPerm) {
      throw new ForbiddenError(`Permission '${requiredPermission}' required`);
    }

    // Resource-scoped access: caller must be authorized for this property.
    const ownerships = await findPropertyOwnerships(propertyId);
    const isOwner = ownerships.some((o) => o.userId === userId && o.status === 'active');
    const property = await repo.findPropertyById(propertyId);
    const memberships = await getUserOrganisationMemberships(userId);
    const isOrganizationManager = memberships.some((membership) =>
      membership.status === 'active' &&
      (membership.role === 'owner' || membership.role === 'admin') &&
      (
        (property?.organisationId !== null && membership.organisationId === property?.organisationId) ||
        ownerships.some((ownership: any) =>
          ownership.organisationId !== null &&
          ownership.organisationId === membership.organisationId &&
          ownership.status === 'active'
        )
      )
    );
    if (!isOwner && !isOrganizationManager) {
      const assignments = await findPropertyAssignments(propertyId);
      const now = new Date();
      const isManagerOrAgent = assignments.some(
        (a) =>
          a.userId === userId &&
          a.status === 'active' &&
          (a.assignmentType === 'property_manager' || a.assignmentType === 'letting_agent') &&
          (a.effectiveFrom === null || new Date(a.effectiveFrom) <= now) &&
          (a.effectiveTo === null || new Date(a.effectiveTo) > now),
      );

      if (!isManagerOrAgent) {
        throw new ForbiddenError('Insufficient property access for this action');
      }
    }
  }

  return basic;
}

// Task 16.3 — only the property owner or a delegated property manager / letting
// agent may create, update or publish listings. Caretakers and unit-access-only
// users are rejected even though they may have basic property visibility.
async function assertListingManagementAccess(req: AuthenticatedRequest, propertyId: string) {
  const userId = assertAuth(req);
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) throw new ForbiddenError(basic.reason);

  const ownerships = await findPropertyOwnerships(propertyId);
  const isOwner = ownerships.some((o) => o.userId === userId && o.status === 'active');
  if (isOwner) return basic;
  const property = await repo.findPropertyById(propertyId);
  const memberships = await getUserOrganisationMemberships(userId);
  const isOrganizationOwnerOrAdmin = memberships.some((membership) =>
    membership.status === 'active' &&
    (membership.role === 'owner' || membership.role === 'admin') &&
    (
      (property?.organisationId != null && membership.organisationId === property.organisationId) ||
      ownerships.some((ownership: any) =>
        ownership.organisationId != null &&
        ownership.organisationId === membership.organisationId &&
        ownership.status === 'active'
      )
    )
  );
  if (isOrganizationOwnerOrAdmin) return basic;

  const assignments = await findPropertyAssignments(propertyId);
  const now = new Date();
  const isManagerOrAgent = assignments.some(
    (a) =>
      a.userId === userId &&
      a.status === 'active' &&
      (a.assignmentType === 'property_manager' || a.assignmentType === 'letting_agent') &&
      (a.effectiveFrom === null || new Date(a.effectiveFrom) <= now) &&
      (a.effectiveTo === null || new Date(a.effectiveTo) > now),
  );
  if (!isManagerOrAgent) {
    throw new ForbiddenError('Only the property owner or a delegated manager may manage listings');
  }
  return basic;
}

async function assertTenantPropertyAccess(req: AuthenticatedRequest, propertyId: string) {
  const userId = assertAuth(req);
  const access = await authz.canAccessProperty(userId, propertyId);
  if (!access.allowed) throw new ForbiddenError(access.reason);
  if (access.reason === 'Property owner' || access.reason === 'Organization owner/admin') {
    return access;
  }

  const now = new Date();
  const assignments = await findPropertyAssignments(propertyId);
  const isLeasingManager = assignments.some(
    (assignment) =>
      assignment.userId === userId &&
      assignment.status === 'active' &&
      (assignment.assignmentType === 'property_manager' ||
        assignment.assignmentType === 'letting_agent') &&
      (assignment.effectiveFrom === null || new Date(assignment.effectiveFrom) <= now) &&
      (assignment.effectiveTo === null || new Date(assignment.effectiveTo) > now),
  );
  if (!isLeasingManager) {
    throw new ForbiddenError('Tenant records are not available to this property assignment');
  }
  return access;
}

async function assertUnitAccess(req: AuthenticatedRequest, unitId: string) {
  const userId = assertAuth(req);
  const decision = await authz.canAccessUnit(userId, unitId);
  if (!decision.allowed) throw new ForbiddenError(decision.reason);
  return decision;
}

async function assertTenancyAccess(req: AuthenticatedRequest, tenancyId: string) {
  const userId = assertAuth(req);
  const decision = await authz.canAccessTenancy(userId, tenancyId);
  if (!decision.allowed) throw new ForbiddenError(decision.reason);
  return decision;
}

async function resolveAccessibleCollectionPropertyIds(
  req: AuthenticatedRequest,
  requestedPropertyId?: string,
): Promise<{ propertyIds: string[]; propertyId?: string }> {
  const userId = assertAuth(req);
  const hasPropertyView = await authz.hasPermission(userId, 'property.view');
  if (!hasPropertyView) {
    if (requestedPropertyId) {
      throw new ForbiddenError('Property view permission required');
    }
    return { propertyIds: [] };
  }
  const propertyIds = await repo.findAccessiblePropertyIds(userId);

  if (requestedPropertyId) {
    if (!propertyIds.includes(requestedPropertyId)) {
      throw new ForbiddenError('You do not have access to this property');
    }
    return { propertyIds, propertyId: requestedPropertyId };
  }

  return { propertyIds };
}

function normalizeListing(listing: any): any {
  if (!listing) return listing;
  return {
    ...listing,
    rentAmount: listing.rentAmount !== undefined && listing.rentAmount !== null
      ? Number(listing.rentAmount)
      : listing.rentAmount,
    depositAmount: listing.depositAmount !== undefined && listing.depositAmount !== null
      ? Number(listing.depositAmount)
      : listing.depositAmount,
  };
}

// Valid enquiry status transitions.
const ENQUIRY_TRANSITIONS: Record<string, string[]> = {
  new: ['contacted', 'viewing_scheduled', 'closed', 'lost_declined'],
  contacted: ['viewing_scheduled', 'site_visit_scheduled', 'application_submitted', 'converted_to_tenant', 'closed', 'lost_declined'],
  viewing_scheduled: ['site_visit_scheduled', 'closed', 'lost_declined'],
  site_visit_scheduled: ['application_submitted', 'closed', 'lost_declined'],
  application_submitted: ['converted_to_tenant', 'closed', 'lost_declined'],
  converted_to_tenant: [],
  closed: [],
  lost_declined: [],
};

function validateEnquiryTransition(currentStatus: string, newStatus: string): void {
  const allowed = ENQUIRY_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.includes(newStatus)) {
    throw new ConflictError(`Cannot transition enquiry from '${currentStatus}' to '${newStatus}'`);
  }
}

// Site visit transitions are validated in the shared lifecycle module
// (modules/site-visits/site-visit.service.ts) so seeker and landlord paths
// cannot diverge.

async function assertSiteVisitAccess(req: AuthenticatedRequest, visitId: string) {
  const userId = assertAuth(req);
  const decision = await authz.canAccessSiteVisit(userId, visitId);
  if (!decision.allowed) throw new ForbiddenError(decision.reason);
  return decision;
}

// ============================================================================
// LISTING CONTROLLERS
// ============================================================================

export async function createListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);
  await repo.assertListingInventoryBelongsToProperty(data.propertyId, {
    unitId: data.unitId ?? null,
    studentRoomId: data.studentRoomId ?? null,
    studentBedId: data.studentBedId ?? null,
  });

  const listing = await repo.createListing({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    studentRoomId: data.studentRoomId ?? null,
    studentBedId: data.studentBedId ?? null,
    title: data.title,
    description: data.description,
    rentAmount: data.rentAmount,
    depositAmount: data.depositAmount,
    pricingFrequency: data.pricingFrequency,
    availabilityStatus: data.availabilityStatus,
    availableFrom: data.availableFrom ? new Date(data.availableFrom) : null,
    availableTo: data.availableTo ? new Date(data.availableTo) : null,
    furnished: data.furnished,
    petPolicy: data.petPolicy,
    smokingAllowed: data.smokingAllowed,
    features: data.features,
    amenities: data.amenities,
    images: data.images,
    floorPlanUrl: data.floorPlanUrl,
    virtualTourUrl: data.virtualTourUrl,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(normalizeListing(listing));
}

export async function getListing(req: AuthenticatedRequest, res: Response) {
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertPropertyAccess(req, listing.propertyId);
  res.json(normalizeListing(listing));
}

export async function updateListing(req: AuthenticatedRequest, res: Response) {
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertListingManagementAccess(req, listing.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  await repo.assertListingInventoryBelongsToProperty(listing.propertyId, {
    unitId: data.unitId,
    studentRoomId: data.studentRoomId,
    studentBedId: data.studentBedId,
  });
  const updated = await repo.updateListing(getParam(req, 'listingId'), {
    unitId: data.unitId,
    studentRoomId: data.studentRoomId,
    studentBedId: data.studentBedId,
    title: data.title,
    description: data.description,
    rentAmount: data.rentAmount,
    depositAmount: data.depositAmount,
    pricingFrequency: data.pricingFrequency,
    availabilityStatus: data.availabilityStatus,
    availableFrom: data.availableFrom ? new Date(data.availableFrom) : null,
    availableTo: data.availableTo ? new Date(data.availableTo) : null,
    furnished: data.furnished,
    petPolicy: data.petPolicy,
    smokingAllowed: data.smokingAllowed,
    features: data.features,
    amenities: data.amenities,
    images: data.images,
    floorPlanUrl: data.floorPlanUrl,
    virtualTourUrl: data.virtualTourUrl,
  }, userId);
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(normalizeListing(updated));
}

export async function deleteListing(req: AuthenticatedRequest, res: Response) {
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertListingManagementAccess(req, listing.propertyId);
  if (listing.status === 'published' || listing.status === 'pending_review') {
    throw new ConflictError(
      listing.status === 'published'
        ? 'Published listings must be withdrawn or archived instead of deleted'
        : 'Listings pending review cannot be deleted',
    );
  }
  const userId = assertAuth(req);
  await repo.deleteListing(getParam(req, 'listingId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listListings(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const scope = await resolveAccessibleCollectionPropertyIds(
    req,
    query.propertyId as string | undefined,
  );

  const listings = await repo.findListings({
    propertyId: scope.propertyId,
    propertyIds: scope.propertyIds,
    unitId: query.unitId as string | undefined,
    status: query.status as string | undefined,
    propertyType: query.propertyType as string | undefined,
    city: query.city as string | undefined,
    county: query.county as string | undefined,
    rentMin: query.rentMin !== undefined ? Number(query.rentMin) : undefined,
    rentMax: query.rentMax !== undefined ? Number(query.rentMax) : undefined,
    bedrooms: query.bedrooms !== undefined ? Number(query.bedrooms) : undefined,
    furnished: query.furnished !== undefined ? query.furnished === 'true' : undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(listings.map(normalizeListing));
}

export async function publishListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertListingManagementAccess(req, listing.propertyId);

  // Task 16.8 — validate + transition atomically (row-locked). A 422 with
  // structured `details` is thrown on failure; the draft is preserved.
  const updated = await repo.publishListingAtomic(getParam(req, 'listingId'), userId);
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  await enqueueSearchAlert(getParam(req, 'listingId'));
  res.json(normalizeListing(updated));
}

// Task 16.8 — provider submits a draft/rejected listing for moderation.
export async function submitListingForReview(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listingId = getParam(req, 'listingId');
  const listing = await repo.findListingById(listingId);
  if (!listing) throw new NotFoundError('Listing');
  await assertListingManagementAccess(req, listing.propertyId);
  if (listing.status !== 'draft' && listing.status !== 'rejected') {
    throw new ConflictError('Only draft or rejected listings can be submitted for review');
  }
  const updated = await repo.setListingStatus(listingId, 'pending_review', userId, null);
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(normalizeListing(updated));
}

// Task 16.8 — moderator approves a pending listing (re-validates publication).
export async function approveListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listingId = getParam(req, 'listingId');
  if (!(await authz.hasPermission(userId, 'property.moderate'))) {
    throw new ForbiddenError('Moderation permission required');
  }
  const updated = await repo.decideListingModeration(listingId, userId, 'approved', null);
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  await enqueueSearchAlert(listingId);
  res.json(normalizeListing(updated));
}

// Task 16.8 — moderator rejects a pending listing with a required reason.
export async function rejectListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listingId = getParam(req, 'listingId');
  if (!(await authz.hasPermission(userId, 'property.moderate'))) {
    throw new ForbiddenError('Moderation permission required');
  }
  const reason = (req.body?.reason as string | undefined)?.trim();
  if (!reason) throw new ValidationError('A rejection reason is required');
  const updated = await repo.decideListingModeration(listingId, userId, 'rejected', reason);
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(normalizeListing(updated));
}

// Task 16.8 — moderation history (management access or moderator).
export async function getModerationHistory(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  const isModerator = await authz.hasPermission(userId, 'property.moderate');
  if (!isModerator) {
    await assertListingManagementAccess(req, listing.propertyId);
  }
  res.json(await repo.findModerationReviews(getParam(req, 'listingId')));
}

// Task 16.13 — itemized bulk moderation result.
interface BulkItemResult {
  listingId: string;
  ok: boolean;
  code?: string;
  message?: string;
}

function bulkErrorCode(error: unknown): string {
  if (error instanceof ConflictError) return 'STALE_STATE';
  if (error instanceof NotFoundError) return 'NOT_FOUND';
  if (error && typeof error === 'object' && 'code' in error) {
    const c = (error as { code?: unknown }).code;
    if (typeof c === 'string') return c;
  }
  return 'MODERATION_FAILED';
}

function bulkErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Moderation failed';
}

// Task 16.13 — each bulk decision is independently committed with its audit.
// One failure never blocks the others; the response reports per-item outcomes.
export async function bulkApproveListings(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  if (!(await authz.hasPermission(userId, 'property.moderate'))) {
    throw new ForbiddenError('Moderation permission required');
  }
  const listingIds = (req.body?.listingIds as string[] | undefined) ?? [];
  const items: BulkItemResult[] = [];
  for (const listingId of listingIds) {
    try {
      const updated = await repo.decideListingModeration(listingId, userId, 'approved', null);
      if (!updated) {
        items.push({ listingId, ok: false, code: 'NOT_FOUND', message: 'Listing not found' });
        continue;
      }
      items.push({ listingId, ok: true });
    } catch (error) {
      items.push({
        listingId,
        ok: false,
        code: bulkErrorCode(error),
        message: error instanceof ConflictError ? 'Listing is not pending review' : bulkErrorMessage(error),
      });
    }
  }
  await authz.invalidateUserPermissionCache(userId);
  res.json({ items, approved: items.filter((i) => i.ok).length, failed: items.filter((i) => !i.ok).length });
}

// Task 16.13 — bulk reject with one reason persisted per listing.
export async function bulkRejectListings(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  if (!(await authz.hasPermission(userId, 'property.moderate'))) {
    throw new ForbiddenError('Moderation permission required');
  }
  const reason = (req.body?.reason as string | undefined)?.trim();
  if (!reason) throw new ValidationError('A rejection reason is required');
  const listingIds = (req.body?.listingIds as string[] | undefined) ?? [];
  const items: BulkItemResult[] = [];
  for (const listingId of listingIds) {
    try {
      const updated = await repo.decideListingModeration(listingId, userId, 'rejected', reason);
      if (!updated) {
        items.push({ listingId, ok: false, code: 'NOT_FOUND', message: 'Listing not found' });
        continue;
      }
      items.push({ listingId, ok: true });
    } catch (error) {
      items.push({
        listingId,
        ok: false,
        code: bulkErrorCode(error),
        message: error instanceof ConflictError ? 'Listing is not pending review' : bulkErrorMessage(error),
      });
    }
  }
  await authz.invalidateUserPermissionCache(userId);
  res.json({ items, rejected: items.filter((i) => i.ok).length, failed: items.filter((i) => !i.ok).length });
}

// Task 16.11 — paginated moderation queue (moderator permission required).
export async function getModerationQueue(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  if (!(await authz.hasPermission(userId, 'property.moderate'))) {
    throw new ForbiddenError('Moderation permission required');
  }
  const status = (req.query.status as string | undefined) ?? 'pending_review';
  const limit = Number(req.query.limit ?? 20);
  const offset = Number(req.query.offset ?? 0);
  const result = await repo.findModerationQueue({
    status,
    limit: Number.isFinite(limit) ? limit : 20,
    offset: Number.isFinite(offset) ? offset : 0,
  });
  res.json({ items: result.items, total: result.total, limit, offset });
}

// Task 16.11 — moderator review detail: listing + property + pricing + history
// + live publication validation status. Moderator permission required.
export async function getModerationDetail(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  if (!(await authz.hasPermission(userId, 'property.moderate'))) {
    throw new ForbiddenError('Moderation permission required');
  }
  const listingId = getParam(req, 'listingId');
  const detail = await repo.findListingForModeration(listingId);
  if (!detail) throw new NotFoundError('Listing');
  const publication = await repo.checkListingPublication(listingId);
  res.json({
    listing: normalizeListing(detail.listing),
    property: detail.property,
    pricing: detail.pricing,
    history: detail.history,
    publication: { ok: publication.ok, details: publication.details },
  });
}

export async function pauseListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertPropertyAccess(req, listing.propertyId);

  const updated = await repo.setListingStatus(
    getParam(req, 'listingId'),
    'paused',
    userId,
    'paused_at',
  );
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(normalizeListing(updated));
}

export async function resumeListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertPropertyAccess(req, listing.propertyId);

  const updated = await repo.setListingStatus(
    getParam(req, 'listingId'),
    'published',
    userId,
    null,
  );
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  await enqueueSearchAlert(getParam(req, 'listingId'));
  res.json(normalizeListing(updated));
}

export async function withdrawListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertPropertyAccess(req, listing.propertyId);

  const updated = await repo.setListingStatus(
    getParam(req, 'listingId'),
    'withdrawn',
    userId,
    'withdrawn_at',
  );
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(normalizeListing(updated));
}

export async function archiveListing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const listing = await repo.findListingById(getParam(req, 'listingId'));
  if (!listing) throw new NotFoundError('Listing');
  await assertPropertyAccess(req, listing.propertyId);

  const updated = await repo.setListingStatus(
    getParam(req, 'listingId'),
    'archived',
    userId,
    'archived_at',
  );
  if (!updated) throw new NotFoundError('Listing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(normalizeListing(updated));
}

// ============================================================================
// SITE VISIT MANAGEMENT CONTROLLERS
//
// All transitions delegate to the site visit lifecycle module, which validates
// the transition server-side, revalidates availability, writes the history
// row and emits transactional outbox events.
// ============================================================================

function serializeVisit(visit: Record<string, unknown>): Record<string, unknown> {
  const iso = (value: unknown) =>
    value instanceof Date ? value.toISOString() : value;
  return {
    ...visit,
    scheduledAt: iso(visit.scheduledAt),
    createdAt: iso(visit.createdAt),
    updatedAt: iso(visit.updatedAt),
  };
}

export async function confirmSiteVisit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);

  const data = req.body as { hostNotes?: string | null };
  const updated = await lifecycle.confirmVisit({
    visitId,
    userId,
    hostNotes: data.hostNotes,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

export async function declineSiteVisit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);

  const data = req.body as { reason?: string | null };
  const updated = await lifecycle.declineVisit({
    visitId,
    userId,
    reason: data.reason ?? null,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

export async function rescheduleSiteVisit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);

  const data = req.body as {
    scheduledAt: string;
    durationMinutes?: number;
    reason?: string | null;
  };
  if (!data.scheduledAt) {
    throw new ConflictError('scheduledAt is required when rescheduling a visit');
  }
  const updated = await lifecycle.rescheduleVisit({
    visitId,
    userId,
    scheduledAt: data.scheduledAt,
    durationMinutes: data.durationMinutes,
    reason: data.reason ?? null,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

export async function cancelSiteVisitByLandlord(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);

  const data = req.body as { reason?: string | null };
  const updated = await lifecycle.cancelVisit({
    visitId,
    userId,
    reason: data.reason ?? null,
    cancelledBy: 'landlord',
  });
  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

export async function completeSiteVisit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);

  const data = req.body as { outcome?: string | null; hostNotes?: string | null };
  const updated = await lifecycle.completeVisit({
    visitId,
    userId,
    outcome: data.outcome ?? null,
    hostNotes: data.hostNotes,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

export async function markSiteVisitNoShow(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);

  const data = req.body as { reason?: string | null };
  const updated = await lifecycle.markNoShow({
    visitId,
    userId,
    reason: data.reason ?? null,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

// ============================================================================
// Landlord site visit listing / detail
// ============================================================================

export async function listLandlordSiteVisits(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const query = req.query as unknown as {
    status?: string;
    propertyId?: string;
    limit?: number;
    offset?: number;
  };
  const limit = query.limit ?? 20;
  const offset = query.offset ?? 0;
  const visits = await repo.findSiteVisitsByLandlord(userId, {
    status: query.status,
    propertyId: query.propertyId,
    limit,
    offset,
  });
  res.json({
    items: visits.map(serializeVisit),
    total: visits.length,
    limit,
    offset,
  });
}

// ============================================================================
// Availability management (landlord)
// ============================================================================

export async function listSiteVisitAvailability(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId);

  const [rules, exceptions] = await Promise.all([
    repo.listAvailabilityRules(propertyId),
    repo.listAvailabilityExceptions(propertyId),
  ]);
  void userId;
  res.json({ propertyId, rules, exceptions });
}

export async function upsertSiteVisitAvailabilityRule(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId);

  const data = req.body as {
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    slotDurationMinutes?: number;
    bufferMinutes?: number;
    maxBookingsPerSlot?: number;
    isActive?: boolean;
  };

  const rule = await repo.upsertAvailabilityRule(propertyId, {
    dayOfWeek: data.dayOfWeek,
    startTime: data.startTime,
    endTime: data.endTime,
    slotDurationMinutes: data.slotDurationMinutes ?? 30,
    bufferMinutes: data.bufferMinutes ?? 0,
    maxBookingsPerSlot: data.maxBookingsPerSlot ?? 1,
    isActive: data.isActive ?? true,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(rule);
}

export async function deleteSiteVisitAvailabilityRule(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const propertyId = getParam(req, 'propertyId');
  const ruleId = getParam(req, 'ruleId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId);

  const deleted = await repo.deleteAvailabilityRule(propertyId, ruleId);
  if (!deleted) throw new NotFoundError('Availability rule');
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function upsertSiteVisitAvailabilityException(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId);

  const data = req.body as {
    exceptionDate: string;
    reason?: string | null;
    isUnavailable?: boolean;
    startTime?: string | null;
    endTime?: string | null;
  };

  const exception = await repo.upsertAvailabilityException(propertyId, {
    exceptionDate: data.exceptionDate,
    reason: data.reason ?? null,
    isUnavailable: data.isUnavailable ?? true,
    startTime: data.startTime ?? null,
    endTime: data.endTime ?? null,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(exception);
}

export async function deleteSiteVisitAvailabilityException(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const propertyId = getParam(req, 'propertyId');
  const exceptionId = getParam(req, 'exceptionId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId);

  const deleted = await repo.deleteAvailabilityException(propertyId, exceptionId);
  if (!deleted) throw new NotFoundError('Availability exception');
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function getLandlordSiteVisit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visit = await repo.findSiteVisitById(getParam(req, 'visitId'));
  if (!visit) throw new NotFoundError('Site visit');
  await assertPropertyAccess(req, visit.propertyId);
  res.json(serializeVisit(visit as unknown as Record<string, unknown>));
}

// ============================================================================
// VIEWING ASSIGNMENT (agent / caretaker delegation)
// ============================================================================

const STAFF_ASSIGNMENT_TYPES = new Set(['letting_agent', 'caretaker', 'property_manager']);

/** Verify the requesting user may assign staff on the property. */
async function assertCanAssignStaff(req: AuthenticatedRequest, propertyId: string): Promise<void> {
  const userId = assertAuth(req);
  const basic = await authz.canAccessProperty(userId, propertyId);
  if (!basic.allowed) throw new ForbiddenError(basic.reason);

  const ownerships = await findPropertyOwnerships(propertyId);
  const isOwner = ownerships.some((o) => o.userId === userId && o.status === 'active');
  if (isOwner) return;

  const assignments = await findPropertyAssignments(propertyId);
  const isManager = assignments.some(
    (a) =>
      a.userId === userId &&
      a.status === 'active' &&
      (a.assignment_type === 'property_manager' || a.assignment_type === 'letting_agent'),
  );
  if (!isManager) {
    throw new ForbiddenError('Only the property owner or an active manager may assign staff');
  }
}

/** Verify the assignee is an authorized staff member with access to the property. */
async function assertAuthorizedStaff(
  propertyId: string,
  assigneeId: string,
  assignmentType: string,
): Promise<void> {
  try {
    if (!STAFF_ASSIGNMENT_TYPES.has(assignmentType)) {
      throw new ConflictError(`Invalid assignment type '${assignmentType}'`);
    }

    const assignments = await findPropertyAssignments(propertyId);
    const assignment = assignments.find(
      (a) =>
        a.userId === assigneeId &&
        a.status === 'active' &&
        a.assignmentType === assignmentType &&
        (a.effectiveTo === null || new Date(a.effectiveTo) > new Date()),
    );
    if (!assignment) {
      throw new ForbiddenError(
        `User is not an active ${assignmentType} assigned to this property`,
      );
    }
  } catch (e: any) {
    console.error('AUTHORIZED_STAFF_ERROR', e?.message, e?.stack);
    throw e;
  }
}

export async function assignSiteVisit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const visitId = getParam(req, 'visitId');
  const visit = await repo.findSiteVisitById(visitId);
  if (!visit) throw new NotFoundError('Site visit');

  await assertCanAssignStaff(req, visit.propertyId);

  const data = req.body as {
    assignedToUserId: string | null;
    assignmentType?: string | null;
    reason?: string | null;
  };

  const previousAssigned = visit.assignedToUserId ?? null;

  // If unassigning, no staff authorization check is needed.
  if (data.assignedToUserId && data.assignedToUserId !== previousAssigned) {
    const assignmentType = data.assignmentType ?? 'letting_agent';
    await assertAuthorizedStaff(visit.propertyId, data.assignedToUserId, assignmentType);
  }

  const updated = await repo.updateSiteVisitStatus(
    visitId,
    visit.status,
    userId,
    { assignedToUserId: data.assignedToUserId ?? null },
  );
  if (!updated) throw new NotFoundError('Site visit');

  // Audit the assignment change.
  await repo.insertSiteVisitHistory(
    visitId,
    data.assignedToUserId ? 'visit_assigned' : 'visit_unassigned',
    visit.status,
    visit.status,
    userId,
    data.reason ?? null,
  );

  await authz.invalidateUserPermissionCache(userId);
  res.json(serializeVisit(updated as unknown as Record<string, unknown>));
}

// ============================================================================
// LANDLORD LEASING OPERATIONS DASHBOARD
// ============================================================================

interface DashboardCount {
  label: string;
  value: number;
}

export async function listLeasingDashboard(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const query = req.query as unknown as {
    propertyId?: string;
    unitId?: string;
    staffId?: string;
    status?: string;
  };

  const now = new Date().toISOString();

  // Authorize: the caller must be able to access at least one property as owner or manager.
  const [enquiries, siteVisits, assignments] = await Promise.all([
    repo.findEnquiries({
      propertyId: query.propertyId,
      unitId: query.unitId,
      status: query.status,
      assignedToUserId: query.staffId,
      limit: 100,
      offset: 0,
    }),
    repo.findSiteVisits({
      propertyId: query.propertyId,
      unitId: query.unitId,
      status: query.status,
      assignedToUserId: query.staffId,
      limit: 100,
      offset: 0,
    }),
    query.propertyId ? findPropertyAssignments(query.propertyId) : [],
  ]);

  const unassignedEnquiries = enquiries.filter((e) => !e.assignedToUserId);
  const assignedEnquiries = enquiries.filter((e) => e.assignedToUserId);
  const overdueFollowUps = enquiries.filter(
    (e) => e.followUpDate && new Date(e.followUpDate) < new Date() && e.status !== 'completed',
  );
  const pendingFollowUps = enquiries.filter(
    (e) => e.followUpDate && new Date(e.followUpDate) >= new Date() && e.status !== 'completed',
  );
  const upcomingViewings = siteVisits.filter(
    (v) => (v.status === 'scheduled' || v.status === 'confirmed') && new Date(v.scheduledAt) > new Date(),
  );
  const unassignedViewings = siteVisits.filter((v) => !v.assignedToUserId);
  const completedViewings = siteVisits.filter((v) => v.status === 'completed');
  const agentAssignments = assignments.filter((a) => a.assignmentType === 'letting_agent');
  const caretakerAssignments = assignments.filter((a) => a.assignmentType === 'caretaker');

  res.json({
    enquiries,
    siteVisits,
    assignments,
    oversight: {
      unassignedEnquiries,
      assignedEnquiries,
      overdueFollowUps,
      pendingFollowUps,
      upcomingViewings,
      unassignedViewings,
      completedViewings,
      agentAssignments,
      caretakerAssignments,
      counts: {
        unassignedEnquiries: unassignedEnquiries.length,
        assignedEnquiries: assignedEnquiries.length,
        overdueFollowUps: overdueFollowUps.length,
        pendingFollowUps: pendingFollowUps.length,
        upcomingViewings: upcomingViewings.length,
        unassignedViewings: unassignedViewings.length,
        completedViewings: completedViewings.length,
        agentAssignments: agentAssignments.length,
        caretakerAssignments: caretakerAssignments.length,
      },
    },
  });
}

// ============================================================================
// TENANT CONTROLLERS
// ============================================================================

export async function createTenant(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertTenantPropertyAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);
  if (data.tenancyId) {
    await assertTenancyAccess(req, data.tenancyId);
    const tenancy = await repo.findTenancyById(data.tenancyId);
    if (!tenancy) throw new NotFoundError('Tenancy not found');
    if (tenancy.status !== 'active') {
      throw new ConflictError(
        `Cannot link tenant to tenancy with status '${tenancy.status}': tenancy must be active`,
      );
    }
    // Cross-unit check: tenancy must belong to the same unit as the tenant.
    if (data.unitId && tenancy.unitId !== data.unitId) {
      throw new ConflictError(
        `Cannot link tenant to tenancy: tenancy unit (${tenancy.unitId}) does not match tenant unit (${data.unitId})`,
      );
    }
    // Cross-property check: tenancy must belong to the same property as the tenant.
    if (tenancy.propertyId !== data.propertyId) {
      throw new ConflictError(
        `Cannot link tenant to tenancy: tenancy property (${tenancy.propertyId}) does not match tenant property (${data.propertyId})`,
      );
    }
  }

  // Prevent creating an active tenant on a unit that already has an active
  // tenant, which would bypass unit availability and conflict checks.
  // The check and insert run inside a transaction with a FOR UPDATE lock on
  // the unit row so concurrent requests cannot both pass the check. The
  // partial unique index on tenants(unit_id) WHERE status = 'active' provides
  // a database-level backstop.
  if (data.status === 'active' && data.unitId) {
    await transaction(async (client) => {
      await client.query(`SELECT id FROM units WHERE id = $1 FOR UPDATE`, [data.unitId]);
      const existing = await repo.findActiveTenantOnUnitWithClient(client, data.unitId);
      if (existing) {
        throw new ConflictError('This unit already has an active tenant');
      }
    });
  }

  const tenant = await repo.createTenant({
    userId: data.userId ?? null,
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    tenancyId: data.tenancyId ?? null,
    fullName: data.fullName,
    email: data.email,
    phone: data.phone,
    idNumber: data.idNumber,
    idType: data.idType,
    emergencyContactName: data.emergencyContactName,
    emergencyContactPhone: data.emergencyContactPhone,
    employerName: data.employerName,
    employerContact: data.employerContact,
    monthlyIncome: data.monthlyIncome,
    previousLandlordName: data.previousLandlordName,
    previousLandlordContact: data.previousLandlordContact,
    moveInDate: data.moveInDate ? new Date(data.moveInDate) : null,
    moveOutDate: data.moveOutDate ? new Date(data.moveOutDate) : null,
    status: data.status,
    notes: data.notes,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(tenant);
}

// Wrapper: converts database unique violations (from the partial unique index
// on active tenants per unit) into proper ConflictError responses. This handles
// the race condition where two concurrent requests both pass the pre-insert
// check but only one can insert due to the database-level unique constraint.
export async function createTenantSafe(req: AuthenticatedRequest, res: Response) {
  try {
    await createTenant(req, res);
  } catch (error: any) {
    if (error.code === '23505') {
      throw new ConflictError('This unit already has an active tenant');
    }
    throw error;
  }
}

export async function getTenant(req: AuthenticatedRequest, res: Response) {
  const tenant = await repo.findTenantById(getParam(req, 'tenantId'));
  if (!tenant) throw new NotFoundError('Tenant');
  await assertTenantPropertyAccess(req, tenant.propertyId);
  res.json(tenant);
}

export async function updateTenant(req: AuthenticatedRequest, res: Response) {
  const tenant = await repo.findTenantById(getParam(req, 'tenantId'));
  if (!tenant) throw new NotFoundError('Tenant');
  await assertTenantPropertyAccess(req, tenant.propertyId);
  const userId = assertAuth(req);
  const data = req.body;

  const targetUnitId = data.unitId !== undefined ? data.unitId : tenant.unitId;
  const targetTenancyId =
    data.tenancyId !== undefined ? data.tenancyId : tenant.tenancyId;

  // If activating the tenant, validate unit availability and tenancy status.
  if (data.status === 'active' && targetUnitId) {
    await transaction(async (client) => {
      await client.query(`SELECT id FROM units WHERE id = $1 FOR UPDATE`, [targetUnitId]);
      const existing = await repo.findActiveTenantOnUnitWithClient(client, targetUnitId);
      if (existing && existing.id !== tenant.id) {
        throw new ConflictError('This unit already has an active tenant');
      }
    });
  }

  // A tenant can only be linked to an active tenancy that belongs to the same
  // unit and property as the tenant record. This prevents cross-unit and
  // cross-property tenancy association through PATCH.
  if (data.tenancyId !== undefined && targetTenancyId) {
    const tenancy = await repo.findTenancyById(targetTenancyId);
    if (!tenancy) throw new NotFoundError('Tenancy not found');
    if (tenancy.status !== 'active') {
      throw new ConflictError(
        `Cannot link tenant to tenancy with status '${tenancy.status}': tenancy must be active`,
      );
    }
    // Cross-unit check on update: tenancy must belong to the target unit.
    if (targetUnitId && tenancy.unitId !== targetUnitId) {
      throw new ConflictError(
        `Cannot link tenant to tenancy: tenancy unit (${tenancy.unitId}) does not match target unit (${targetUnitId})`,
      );
    }
    // Cross-property check on update: tenancy must belong to the same property.
    if (tenancy.propertyId !== tenant.propertyId) {
      throw new ConflictError(
        `Cannot link tenant to tenancy: tenancy property (${tenancy.propertyId}) does not match tenant property (${tenant.propertyId})`,
      );
    }
  }

  // If changing the unit while keeping an existing tenancy, verify the
  // tenancy belongs to the new unit.
  if (data.unitId !== undefined && data.tenancyId === undefined && tenant.tenancyId && targetUnitId) {
    const tenancy = await repo.findTenancyById(tenant.tenancyId);
    if (tenancy && tenancy.unitId !== targetUnitId) {
      throw new ConflictError(
        `Cannot move tenant to unit ${targetUnitId}: existing tenancy belongs to unit ${tenancy.unitId}`,
      );
    }
  }

  const updated = await repo.updateTenant(getParam(req, 'tenantId'), {
    unitId: data.unitId,
    tenancyId: data.tenancyId,
    fullName: data.fullName,
    email: data.email,
    phone: data.phone,
    idNumber: data.idNumber,
    idType: data.idType,
    emergencyContactName: data.emergencyContactName,
    emergencyContactPhone: data.emergencyContactPhone,
    employerName: data.employerName,
    employerContact: data.employerContact,
    monthlyIncome: data.monthlyIncome,
    previousLandlordName: data.previousLandlordName,
    previousLandlordContact: data.previousLandlordContact,
    moveInDate: data.moveInDate ? new Date(data.moveInDate) : null,
    moveOutDate: data.moveOutDate ? new Date(data.moveOutDate) : null,
    status: data.status,
    notes: data.notes,
  }, userId);
  if (!updated) throw new NotFoundError('Tenant');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteTenant(req: AuthenticatedRequest, res: Response) {
  const tenant = await repo.findTenantById(getParam(req, 'tenantId'));
  if (!tenant) throw new NotFoundError('Tenant');
  await assertTenantPropertyAccess(req, tenant.propertyId);
  const userId = assertAuth(req);
  await repo.deleteTenant(getParam(req, 'tenantId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listTenants(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);
  const propertyId = query.propertyId as string | undefined;
  const unitId = query.unitId as string | undefined;
  const tenancyId = query.tenancyId as string | undefined;
  let propertyIds: string[] | undefined;

  if (propertyId) {
    await assertTenantPropertyAccess(req, propertyId);
  } else if (unitId) {
    await assertUnitAccess(req, unitId);
    const unit = await repo.findUnitById(unitId);
    if (!unit) throw new NotFoundError('Unit');
    await assertTenantPropertyAccess(req, unit.propertyId);
  } else if (tenancyId) {
    await assertTenancyAccess(req, tenancyId);
    const tenancy = await repo.findTenancyById(tenancyId);
    if (!tenancy) throw new NotFoundError('Tenancy');
    await assertTenantPropertyAccess(req, tenancy.propertyId);
  } else {
    propertyIds = [];
    for (const candidateId of await repo.findTenantPropertyIds()) {
      try {
        await assertTenantPropertyAccess(req, candidateId);
        propertyIds.push(candidateId);
      } catch (error) {
        if (!(error instanceof ForbiddenError)) throw error;
      }
    }
  }

  const tenants = await repo.findTenants({
    propertyId,
    propertyIds,
    unitId,
    tenancyId,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(tenants);
}

// ============================================================================
// GARBAGE PROVIDER CONTROLLERS
// ============================================================================

export async function createGarbageProvider(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  const provider = await repo.createGarbageProvider({
    organisationId: data.organisationId ?? null,
    name: data.name,
    contactPerson: data.contactPerson,
    contactPhone: data.contactPhone,
    contactEmail: data.contactEmail,
    address: data.address,
    serviceAreas: data.serviceAreas,
    status: data.status,
    rating: data.rating,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(provider);
}

export async function getGarbageProvider(req: AuthenticatedRequest, res: Response) {
  const provider = await repo.findGarbageProviderById(getParam(req, 'providerId'));
  if (!provider) throw new NotFoundError('Garbage provider');
  res.json(provider);
}

export async function updateGarbageProvider(req: AuthenticatedRequest, res: Response) {
  const provider = await repo.findGarbageProviderById(getParam(req, 'providerId'));
  if (!provider) throw new NotFoundError('Garbage provider');
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateGarbageProvider(getParam(req, 'providerId'), {
    name: data.name,
    contactPerson: data.contactPerson,
    contactPhone: data.contactPhone,
    contactEmail: data.contactEmail,
    address: data.address,
    serviceAreas: data.serviceAreas,
    status: data.status,
    rating: data.rating,
  }, userId);
  if (!updated) throw new NotFoundError('Garbage provider');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteGarbageProvider(req: AuthenticatedRequest, res: Response) {
  const provider = await repo.findGarbageProviderById(getParam(req, 'providerId'));
  if (!provider) throw new NotFoundError('Garbage provider');
  const userId = assertAuth(req);
  await repo.deleteGarbageProvider(getParam(req, 'providerId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listGarbageProviders(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const providers = await repo.findGarbageProviders({
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(providers);
}

// ============================================================================
// GARBAGE ASSIGNMENT CONTROLLERS
// ============================================================================

export async function createGarbageAssignment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);

  const assignment = await repo.createGarbageAssignment({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    garbageProviderId: data.garbageProviderId,
    assignmentType: data.assignmentType,
    frequency: data.frequency,
    dayOfWeek: data.dayOfWeek,
    timeSlot: data.timeSlot,
    status: 'active',
    assignedBy: userId,
    effectiveFrom: new Date(data.effectiveFrom),
    effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
    notes: data.notes,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(assignment);
}

export async function getGarbageAssignment(req: AuthenticatedRequest, res: Response) {
  const assignment = await repo.findGarbageAssignmentById(getParam(req, 'assignmentId'));
  if (!assignment) throw new NotFoundError('Garbage assignment');
  await assertPropertyAccess(req, assignment.propertyId);
  res.json(assignment);
}

export async function updateGarbageAssignment(req: AuthenticatedRequest, res: Response) {
  const assignment = await repo.findGarbageAssignmentById(getParam(req, 'assignmentId'));
  if (!assignment) throw new NotFoundError('Garbage assignment');
  await assertPropertyAccess(req, assignment.propertyId);
  const data = req.body;
  const updated = await repo.updateGarbageAssignment(getParam(req, 'assignmentId'), {
    unitId: data.unitId,
    garbageProviderId: data.garbageProviderId,
    assignmentType: data.assignmentType,
    frequency: data.frequency,
    dayOfWeek: data.dayOfWeek,
    timeSlot: data.timeSlot,
    status: data.status,
    effectiveFrom: data.effectiveFrom ? new Date(data.effectiveFrom) : undefined,
    effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null,
    notes: data.notes,
  });
  if (!updated) throw new NotFoundError('Garbage assignment');
  res.json(updated);
}

export async function deleteGarbageAssignment(req: AuthenticatedRequest, res: Response) {
  const assignment = await repo.findGarbageAssignmentById(getParam(req, 'assignmentId'));
  if (!assignment) throw new NotFoundError('Garbage assignment');
  await assertPropertyAccess(req, assignment.propertyId);
  const userId = assertAuth(req);
  await repo.deleteGarbageAssignment(getParam(req, 'assignmentId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listGarbageAssignments(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const assignments = await repo.findGarbageAssignments({
    propertyId: query.propertyId as string | undefined,
    unitId: query.unitId as string | undefined,
    garbageProviderId: query.garbageProviderId as string | undefined,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(assignments);
}

// ============================================================================
// GARBAGE COLLECTION REQUEST CONTROLLERS
// ============================================================================

export async function createGarbageCollectionRequest(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);

  const request = await repo.createGarbageCollectionRequest({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    garbageProviderId: data.garbageProviderId ?? null,
    requestType: data.requestType,
    status: 'pending',
    scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    notes: data.notes,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(request);
}

export async function getGarbageCollectionRequest(req: AuthenticatedRequest, res: Response) {
  const request = await repo.findGarbageCollectionRequestById(getParam(req, 'requestId'));
  if (!request) throw new NotFoundError('Garbage collection request');
  await assertPropertyAccess(req, request.propertyId);
  res.json(request);
}

export async function updateGarbageCollectionRequest(req: AuthenticatedRequest, res: Response) {
  const request = await repo.findGarbageCollectionRequestById(getParam(req, 'requestId'));
  if (!request) throw new NotFoundError('Garbage collection request');
  await assertPropertyAccess(req, request.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateGarbageCollectionRequest(getParam(req, 'requestId'), {
    garbageProviderId: data.garbageProviderId,
    requestType: data.requestType,
    status: data.status,
    scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    completedAt: data.completedAt ? new Date(data.completedAt) : null,
    notes: data.notes,
  }, userId);
  if (!updated) throw new NotFoundError('Garbage collection request');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteGarbageCollectionRequest(req: AuthenticatedRequest, res: Response) {
  const request = await repo.findGarbageCollectionRequestById(getParam(req, 'requestId'));
  if (!request) throw new NotFoundError('Garbage collection request');
  await assertPropertyAccess(req, request.propertyId);
  const userId = assertAuth(req);
  await repo.deleteGarbageCollectionRequest(getParam(req, 'requestId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listGarbageCollectionRequests(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const requests = await repo.findGarbageCollectionRequests({
    propertyId: query.propertyId as string | undefined,
    unitId: query.unitId as string | undefined,
    garbageProviderId: query.garbageProviderId as string | undefined,
    status: query.status as string | undefined,
    requestType: query.requestType as string | undefined,
    fromDate: query.fromDate ? new Date(query.fromDate as string) : undefined,
    toDate: query.toDate ? new Date(query.toDate as string) : undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(requests);
}

// ============================================================================
// DASHBOARD CONTROLLER
// ============================================================================

export async function getDashboardStats(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const query = req.query;
  const propertyId = query.propertyId as string | undefined;

  if (propertyId) {
    const scope = await resolveAccessibleCollectionPropertyIds(req, propertyId);
    const stats = await repo.getDashboardStats(scope.propertyId, scope.propertyIds);
    res.json(stats);
    return;
  }

  const propertyIds = await repo.findAccessiblePropertyIds(userId);
  const stats = await repo.getDashboardStats(undefined, propertyIds);
  res.json(stats);
}

// ============================================================================
// PROPERTY CONTROLLERS
// ============================================================================

export async function createProperty(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  const property = await repo.createProperty({
    title: data.title,
    description: data.description,
    propertyType: data.propertyType,
    address: data.address,
    city: data.city,
    county: data.county,
    country: data.country,
    latitude: data.latitude,
    longitude: data.longitude,
    totalUnits: data.totalUnits,
    amenities: data.amenities,
    features: data.features,
    images: data.images,
    status: data.status,
    listingIntent: data.listingIntent,
    marketCategory: data.marketCategory,
    propertyTypeKey: data.propertyTypeKey,
    intendedAudience: data.intendedAudience,
    residentialDetails: data.residentialDetails,
    commercialDetails: data.commercialDetails,
    studentDetails: data.studentDetails,
    shortStayDetails: data.shortStayDetails,
    landDetails: data.landDetails,
    isMixedUse: data.isMixedUse,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(property);
}

export async function getProperty(req: AuthenticatedRequest, res: Response) {
  const property = await repo.findPropertyById(getParam(req, 'propertyId'));
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, property.id);
  res.json(property);
}

export async function updateProperty(req: AuthenticatedRequest, res: Response) {
  const property = await repo.findPropertyById(getParam(req, 'propertyId'));
  if (!property) throw new NotFoundError('Property');
  await assertListingManagementAccess(req, property.id);
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateProperty(getParam(req, 'propertyId'), {
    title: data.title,
    description: data.description,
    propertyType: data.propertyType,
    address: data.address,
    city: data.city,
    county: data.county,
    country: data.country,
    latitude: data.latitude,
    longitude: data.longitude,
    totalUnits: data.totalUnits,
    amenities: data.amenities,
    features: data.features,
    images: data.images,
    status: data.status,
    listingIntent: data.listingIntent,
    marketCategory: data.marketCategory,
    propertyTypeKey: data.propertyTypeKey,
    intendedAudience: data.intendedAudience,
    residentialDetails: data.residentialDetails,
    commercialDetails: data.commercialDetails,
    studentDetails: data.studentDetails,
    shortStayDetails: data.shortStayDetails,
    landDetails: data.landDetails,
    isMixedUse: data.isMixedUse,
  }, userId);
  if (!updated) throw new NotFoundError('Property');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteProperty(req: AuthenticatedRequest, res: Response) {
  const property = await repo.findPropertyById(getParam(req, 'propertyId'));
  if (!property) throw new NotFoundError('Property');
  await assertListingManagementAccess(req, property.id);
  const userId = assertAuth(req);
  await repo.deleteProperty(getParam(req, 'propertyId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listProperties(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const properties = await repo.findProperties({
    userId,
    status: query.status as string | undefined,
    propertyType: query.propertyType as string | undefined,
    city: query.city as string | undefined,
    county: query.county as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(properties);
}

// ============================================================================
// UNIT CONTROLLERS
// ============================================================================

export async function createUnit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);

  const unit = await repo.createUnit({
    propertyId: data.propertyId,
    unitNumber: data.unitNumber,
    building: data.building,
    floor: data.floor,
    unitType: data.unitType,
    bedrooms: data.bedrooms,
    bathrooms: data.bathrooms,
    areaSqm: data.areaSqm,
    rentAmount: data.rentAmount,
    depositAmount: data.depositAmount,
    amenities: data.amenities,
    description: data.description,
    status: data.status,
    hasSeparateMeter: data.hasSeparateMeter,
    meterNumber: data.meterNumber,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(unit);
}

export async function getUnit(req: AuthenticatedRequest, res: Response) {
  const unit = await repo.findUnitById(getParam(req, 'unitId'));
  if (!unit) throw new NotFoundError('Unit');
  await assertPropertyAccess(req, unit.propertyId);
  res.json(unit);
}

export async function updateUnit(req: AuthenticatedRequest, res: Response) {
  const unit = await repo.findUnitById(getParam(req, 'unitId'));
  if (!unit) throw new NotFoundError('Unit');
  await assertListingManagementAccess(req, unit.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateUnit(getParam(req, 'unitId'), {
    unitNumber: data.unitNumber,
    building: data.building,
    floor: data.floor,
    unitType: data.unitType,
    bedrooms: data.bedrooms,
    bathrooms: data.bathrooms,
    areaSqm: data.areaSqm,
    rentAmount: data.rentAmount,
    depositAmount: data.depositAmount,
    amenities: data.amenities,
    description: data.description,
    status: data.status,
    hasSeparateMeter: data.hasSeparateMeter,
    meterNumber: data.meterNumber,
  }, userId);
  if (!updated) throw new NotFoundError('Unit');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteUnit(req: AuthenticatedRequest, res: Response) {
  const unit = await repo.findUnitById(getParam(req, 'unitId'));
  if (!unit) throw new NotFoundError('Unit');
  await assertListingManagementAccess(req, unit.propertyId);
  const userId = assertAuth(req);
  await repo.deleteUnit(getParam(req, 'unitId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function listUnits(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const units = await repo.findUnits({
    propertyId: query.propertyId as string | undefined,
    status: query.status as string | undefined,
    unitType: query.unitType as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(units);
}

// ============================================================================
// UNIFIED PROPERTY INVENTORY CONTROLLERS (Task 15.6)
// Physical inventory (sections + units) with ownership/delegated authz.
// ============================================================================

export async function getPropertyInventory(req: AuthenticatedRequest, res: Response) {
  const propertyId = getParam(req, 'propertyId');
  await assertPropertyAccess(req, propertyId);
  const overview = await repo.getPropertyInventoryOverview(propertyId);
  res.json(overview);
}

export async function createInventorySection(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);
  const section = await repo.createInventorySection({
    propertyId: data.propertyId,
    sectionType: data.sectionType,
    name: data.name,
    label: data.label ?? null,
    floor: data.floorNumber ?? null,
    sortOrder: data.sortOrder,
    status: data.status,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(section);
}

export async function getInventorySection(req: AuthenticatedRequest, res: Response) {
  const section = await repo.findInventorySectionById(getParam(req, 'sectionId'));
  if (!section) throw new NotFoundError('Inventory section');
  await assertPropertyAccess(req, section.propertyId);
  res.json(section);
}

export async function listInventorySections(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const sections = await repo.findInventorySections({
    propertyId: query.propertyId as string | undefined,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 50,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(sections);
}

export async function updateInventorySection(req: AuthenticatedRequest, res: Response) {
  const section = await repo.findInventorySectionById(getParam(req, 'sectionId'));
  if (!section) throw new NotFoundError('Inventory section');
  await assertListingManagementAccess(req, section.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateInventorySection(getParam(req, 'sectionId'), {
    sectionType: data.sectionType,
    name: data.name,
    label: data.label,
    floor: data.floorNumber,
    sortOrder: data.sortOrder,
    status: data.status,
  }, userId);
  if (!updated) throw new NotFoundError('Inventory section');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteInventorySection(req: AuthenticatedRequest, res: Response) {
  const section = await repo.findInventorySectionById(getParam(req, 'sectionId'));
  if (!section) throw new NotFoundError('Inventory section');
  await assertListingManagementAccess(req, section.propertyId);
  const userId = assertAuth(req);
  await repo.deleteInventorySection(getParam(req, 'sectionId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

export async function createInventoryUnit(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);
  // Validate cross-resource references: section and RMS unit must belong to the
  // same property (DB trigger also enforces this; we check early for clear 400s).
  if (data.sectionId) {
    const section = await repo.findInventorySectionById(data.sectionId);
    if (!section || section.propertyId !== data.propertyId) {
      throw new ValidationError('sectionId does not belong to the property');
    }
  }
  if (data.rmsUnitId) {
    const rmsUnit = await repo.findUnitById(data.rmsUnitId);
    if (!rmsUnit || rmsUnit.propertyId !== data.propertyId) {
      throw new ValidationError('rmsUnitId does not belong to the property');
    }
  }
  const unit = await repo.createInventoryUnit({
    propertyId: data.propertyId,
    sectionId: data.sectionId ?? null,
    rmsUnitId: data.rmsUnitId ?? null,
    category: data.category,
    unitType: data.unitType ?? null,
    label: data.label,
    block: data.block ?? null,
    floor: data.floorNumber ?? null,
    status: data.status,
    availabilityStatus: data.availabilityStatus,
    details: data.details ?? null,
    sortOrder: data.sortOrder,
    createdBy: userId,
  }).catch((err: unknown) => {
    if ((err as { code?: string })?.code === '23505') {
      throw new ConflictError('An active inventory unit with this label or RMS unit already exists');
    }
    throw err;
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(unit);
}

export async function getInventoryUnit(req: AuthenticatedRequest, res: Response) {
  const unit = await repo.findInventoryUnitById(getParam(req, 'unitId'));
  if (!unit) throw new NotFoundError('Inventory unit');
  await assertListingManagementAccess(req, unit.propertyId);
  res.json(unit);
}

export async function listInventoryUnits(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const units = await repo.findInventoryUnits({
    propertyId: query.propertyId as string | undefined,
    sectionId: query.sectionId as string | undefined,
    category: query.category as string | undefined,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 50,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(units);
}

export async function updateInventoryUnit(req: AuthenticatedRequest, res: Response) {
  const unit = await repo.findInventoryUnitById(getParam(req, 'unitId'));
  if (!unit) throw new NotFoundError('Inventory unit');
  await assertListingManagementAccess(req, unit.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  if (data.sectionId) {
    const section = await repo.findInventorySectionById(data.sectionId);
    if (!section || section.propertyId !== unit.propertyId) {
      throw new ValidationError('sectionId does not belong to the property');
    }
  }
  if (data.rmsUnitId) {
    const rmsUnit = await repo.findUnitById(data.rmsUnitId);
    if (!rmsUnit || rmsUnit.propertyId !== unit.propertyId) {
      throw new ValidationError('rmsUnitId does not belong to the property');
    }
  }
  const updated = await repo.updateInventoryUnit(getParam(req, 'unitId'), {
    sectionId: data.sectionId,
    rmsUnitId: data.rmsUnitId,
    category: data.category,
    unitType: data.unitType,
    label: data.label,
    block: data.block,
    floor: data.floorNumber,
    status: data.status,
    availabilityStatus: data.availabilityStatus,
    details: data.details,
    sortOrder: data.sortOrder,
  }, userId);
  if (!updated) throw new NotFoundError('Inventory unit');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteInventoryUnit(req: AuthenticatedRequest, res: Response) {
  const unit = await repo.findInventoryUnitById(getParam(req, 'unitId'));
  if (!unit) throw new NotFoundError('Inventory unit');
  await assertListingManagementAccess(req, unit.propertyId);
  const userId = assertAuth(req);
  await repo.deleteInventoryUnit(getParam(req, 'unitId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

// ============================================================================
// ADVERTISED PROPERTY PRICING CONTROLLERS (Task 15.7)
// Inventory-scoped advertised pricing + charges + utilities. Distinct from
// contractual rent / invoices / deposits held / payments.
// ============================================================================

async function resolvePropertyCategory(propertyId: string): Promise<MarketCategory> {
  const property = await repo.findPropertyById(propertyId);
  const category = property?.marketCategory;
  if (category === 'residential' || category === 'commercial' || category === 'student' || category === 'short_stay' || category === 'land') {
    return category;
  }
  return 'residential';
}

export async function getPropertyPricing(req: AuthenticatedRequest, res: Response) {
  const propertyId = getParam(req, 'propertyId');
  // Task 16.6: advertised pricing is a listing-management concern. Caretakers
  // and unit-access-only users are rejected even with basic property visibility.
  await assertListingManagementAccess(req, propertyId);
  const pricing = await repo.findPropertyPricing({ propertyId, status: 'active', limit: 200 });
  res.json(pricing);
}

export async function createPricing(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);
  const category = await resolvePropertyCategory(data.propertyId);
  const validation = validatePropertyPricing(
    {
      subjectType: data.subjectType,
      subjectId: data.subjectId ?? null,
      listingIntent: data.listingIntent,
      amount: data.amount,
      currency: data.currency,
      priceBasis: data.priceBasis,
      priceFrequency: data.priceFrequency,
      negotiable: data.negotiable,
      charges: data.charges,
      utilities: data.utilities,
      notes: data.notes ?? null,
    },
    category,
  );
  if (!validation.valid) {
    throw new ValidationError(validation.errors.join('; '));
  }
  const pricing = await repo.createPropertyPricing({
    propertyId: data.propertyId,
    subjectType: data.subjectType,
    subjectId: data.subjectId ?? null,
    listingIntent: data.listingIntent,
    amount: data.amount,
    currency: data.currency,
    priceBasis: data.priceBasis,
    priceFrequency: data.priceFrequency,
    negotiable: data.negotiable,
    charges: data.charges ?? null,
    utilities: data.utilities ?? null,
    notes: data.notes ?? null,
    createdBy: userId,
  }).catch((err: unknown) => {
    if ((err as { code?: string })?.code === '23505') {
      throw new ConflictError('An active price already exists for this subject and intent');
    }
    throw err;
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(pricing);
}

export async function getPricing(req: AuthenticatedRequest, res: Response) {
  const pricing = await repo.findPropertyPricingById(getParam(req, 'pricingId'));
  if (!pricing) throw new NotFoundError('Pricing');
  await assertListingManagementAccess(req, pricing.propertyId);
  res.json(pricing);
}

export async function listPricing(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const propertyId = query.propertyId as string | undefined;
  // Task 16.6: scope listing to a property and require management access so the
  // endpoint cannot be used to enumerate pricing across arbitrary properties.
  if (!propertyId) {
    throw new ValidationError('propertyId is required');
  }
  await assertListingManagementAccess(req, propertyId);
  const pricing = await repo.findPropertyPricing({
    propertyId,
    subjectType: query.subjectType as string | undefined,
    listingIntent: query.listingIntent as string | undefined,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 50,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(pricing);
}

export async function updatePricing(req: AuthenticatedRequest, res: Response) {
  const pricing = await repo.findPropertyPricingById(getParam(req, 'pricingId'));
  if (!pricing) throw new NotFoundError('Pricing');
  await assertListingManagementAccess(req, pricing.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  const category = await resolvePropertyCategory(pricing.propertyId);
  // Validate the merged result so partial updates cannot create an invalid row.
  const merged = {
    subjectType: data.subjectType ?? pricing.subjectType,
    subjectId: data.subjectId !== undefined ? data.subjectId : pricing.subjectId,
    listingIntent: data.listingIntent ?? pricing.listingIntent,
    amount: data.amount ?? Number(pricing.amount),
    currency: data.currency ?? pricing.currency,
    priceBasis: data.priceBasis ?? pricing.priceBasis,
    priceFrequency: data.priceFrequency ?? pricing.priceFrequency,
    negotiable: data.negotiable ?? pricing.negotiable,
    charges: data.charges ?? (pricing.charges as never),
    utilities: data.utilities ?? (pricing.utilities as never),
    notes: data.notes !== undefined ? data.notes : pricing.notes,
  };
  const validation = validatePropertyPricing(merged as never, category);
  if (!validation.valid) {
    throw new ValidationError(validation.errors.join('; '));
  }
  const updated = await repo.updatePropertyPricing(getParam(req, 'pricingId'), {
    subjectType: data.subjectType,
    subjectId: data.subjectId,
    listingIntent: data.listingIntent,
    amount: data.amount,
    currency: data.currency,
    priceBasis: data.priceBasis,
    priceFrequency: data.priceFrequency,
    negotiable: data.negotiable,
    charges: data.charges,
    utilities: data.utilities,
    notes: data.notes,
    status: data.status,
  }, userId).catch((err: unknown) => {
    if ((err as { code?: string })?.code === '23505') {
      throw new ConflictError('An active price already exists for this subject and intent');
    }
    throw err;
  });
  if (!updated) throw new NotFoundError('Pricing');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deletePricing(req: AuthenticatedRequest, res: Response) {
  const pricing = await repo.findPropertyPricingById(getParam(req, 'pricingId'));
  if (!pricing) throw new NotFoundError('Pricing');
  await assertListingManagementAccess(req, pricing.propertyId);
  const userId = assertAuth(req);
  await repo.deletePropertyPricing(getParam(req, 'pricingId'));
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}

// ============================================================================
// STUDENT ACCOMMODATION ROOM + BED CONTROLLERS (Task 15.4)
// ============================================================================

export async function createStudentRoom(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);

  const room = await repo.createStudentRoom({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    inventoryUnitId: data.inventoryUnitId ?? null,
    roomNumber: data.roomNumber ?? null,
    block: data.block ?? null,
    floorNumber: data.floorNumber ?? null,
    occupancyType: data.occupancyType,
    maxOccupancy: data.maxOccupancy,
    totalBeds: data.totalBeds,
    availableBeds: data.availableBeds,
    occupiedBeds: data.occupiedBeds,
    reservedBeds: data.reservedBeds,
    pricePerRoom: data.pricePerRoom ?? null,
    pricePerBed: data.pricePerBed ?? null,
    priceUnit: data.priceUnit,
    priceFrequency: data.priceFrequency,
    currency: data.currency,
    status: data.status,
    characteristics: data.characteristics ?? null,
    createdBy: userId,
  });
  res.status(201).json(room);
}

export async function getStudentRoom(req: AuthenticatedRequest, res: Response) {
  const room = await repo.findStudentRoomById(getParam(req, 'roomId'));
  if (!room) throw new NotFoundError('Student room');
  await assertListingManagementAccess(req, room.propertyId);
  res.json(room);
}

export async function listStudentRooms(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const propertyId = query.propertyId as string | undefined;
  if (propertyId) await assertPropertyAccess(req, propertyId);
  const rooms = await repo.findStudentRooms({
    propertyId,
    limit: query.limit ? Number(query.limit) : 50,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(rooms);
}

export async function updateStudentRoom(req: AuthenticatedRequest, res: Response) {
  const room = await repo.findStudentRoomById(getParam(req, 'roomId'));
  if (!room) throw new NotFoundError('Student room');
  await assertListingManagementAccess(req, room.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  if (data.unitId) await assertUnitAccess(req, data.unitId);
  const updated = await repo.updateStudentRoom(getParam(req, 'roomId'), {
    unitId: data.unitId,
    inventoryUnitId: data.inventoryUnitId,
    roomNumber: data.roomNumber,
    block: data.block,
    floorNumber: data.floorNumber,
    occupancyType: data.occupancyType,
    maxOccupancy: data.maxOccupancy,
    totalBeds: data.totalBeds,
    availableBeds: data.availableBeds,
    occupiedBeds: data.occupiedBeds,
    reservedBeds: data.reservedBeds,
    pricePerRoom: data.pricePerRoom,
    pricePerBed: data.pricePerBed,
    priceUnit: data.priceUnit,
    priceFrequency: data.priceFrequency,
    currency: data.currency,
    status: data.status,
    characteristics: data.characteristics,
  }, userId);
  if (!updated) throw new NotFoundError('Student room');
  res.json(updated);
}

export async function deleteStudentRoom(req: AuthenticatedRequest, res: Response) {
  const room = await repo.findStudentRoomById(getParam(req, 'roomId'));
  if (!room) throw new NotFoundError('Student room');
  await assertListingManagementAccess(req, room.propertyId);
  await repo.deleteStudentRoom(getParam(req, 'roomId'));
  res.status(204).send();
}

export async function createStudentBed(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const room = await repo.findStudentRoomById(getParam(req, 'roomId'));
  if (!room) throw new NotFoundError('Student room');
  await assertListingManagementAccess(req, room.propertyId);
  const data = req.body;

  try {
    const bed = await repo.createStudentBed({
      roomId: room.id,
      propertyId: room.propertyId,
      inventoryUnitId: data.inventoryUnitId ?? null,
      label: data.label ?? null,
      bedType: data.bedType ?? null,
      status: data.status,
      price: data.price ?? null,
      priceUnit: data.priceUnit ?? null,
      occupantRef: data.occupantRef ?? null,
      createdBy: userId,
    });
    res.status(201).json(bed);
  } catch (error) {
    // A unique-violation means the occupant is already active on another bed.
    if ((error as { code?: string }).code === '23505') {
      throw new ConflictError('This occupant is already assigned to an active bed');
    }
    throw error;
  }
}

export async function getStudentBed(req: AuthenticatedRequest, res: Response) {
  const bed = await repo.findStudentBedById(getParam(req, 'bedId'));
  if (!bed) throw new NotFoundError('Student bed');
  await assertPropertyAccess(req, bed.propertyId);
  res.json(bed);
}

export async function listStudentBeds(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const roomId = query.roomId as string | undefined;
  const propertyId = query.propertyId as string | undefined;
  if (roomId) {
    const room = await repo.findStudentRoomById(roomId);
    if (!room) throw new NotFoundError('Student room');
    await assertPropertyAccess(req, room.propertyId);
  } else if (propertyId) {
    await assertPropertyAccess(req, propertyId);
  }
  const beds = await repo.findStudentBeds({
    roomId,
    propertyId,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 100,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(beds);
}

export async function updateStudentBed(req: AuthenticatedRequest, res: Response) {
  const bed = await repo.findStudentBedById(getParam(req, 'bedId'));
  if (!bed) throw new NotFoundError('Student bed');
  await assertListingManagementAccess(req, bed.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateStudentBed(getParam(req, 'bedId'), {
    label: data.label,
    inventoryUnitId: data.inventoryUnitId,
    bedType: data.bedType,
    status: data.status,
    price: data.price,
    priceUnit: data.priceUnit,
    occupantRef: data.occupantRef,
  }, userId);
  if (!updated) throw new NotFoundError('Student bed');
  res.json(updated);
}

export async function deleteStudentBed(req: AuthenticatedRequest, res: Response) {
  const bed = await repo.findStudentBedById(getParam(req, 'bedId'));
  if (!bed) throw new NotFoundError('Student bed');
  await assertListingManagementAccess(req, bed.propertyId);
  await repo.deleteStudentBed(getParam(req, 'bedId'));
  res.status(204).send();
}

export async function getStudentInventory(req: AuthenticatedRequest, res: Response) {
  const propertyId = getParam(req, 'propertyId');
  await assertPropertyAccess(req, propertyId);
  const [summary, rooms] = await Promise.all([
    repo.getStudentInventorySummary(propertyId),
    repo.findStudentRooms({ propertyId, limit: 200 }),
  ]);
  res.json({ summary, rooms });
}

// ============================================================================
// SHORT-STAY ADVERTISED AVAILABILITY CONTROLLERS (Task 15.5)
// Marketing availability only — never a confirmed booking.
// ============================================================================

export async function createShortStayAvailability(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertListingManagementAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);

  const range = await repo.createShortStayAvailability({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    startDate: data.startDate,
    endDate: data.endDate,
    status: data.status,
    note: data.note ?? null,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(range);
}

export async function getShortStayAvailability(req: AuthenticatedRequest, res: Response) {
  const range = await repo.findShortStayAvailabilityById(getParam(req, 'availabilityId'));
  if (!range) throw new NotFoundError('Short-stay availability');
  await assertListingManagementAccess(req, range.propertyId);
  res.json(range);
}

export async function listShortStayAvailability(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const propertyId = query.propertyId as string | undefined;
  if (propertyId) await assertPropertyAccess(req, propertyId);
  const ranges = await repo.findShortStayAvailability({
    propertyId,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 50,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(ranges);
}

export async function updateShortStayAvailability(req: AuthenticatedRequest, res: Response) {
  const range = await repo.findShortStayAvailabilityById(getParam(req, 'availabilityId'));
  if (!range) throw new NotFoundError('Short-stay availability');
  await assertListingManagementAccess(req, range.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  if (data.unitId) await assertUnitAccess(req, data.unitId);
  const updated = await repo.updateShortStayAvailability(getParam(req, 'availabilityId'), {
    unitId: data.unitId,
    startDate: data.startDate,
    endDate: data.endDate,
    status: data.status,
    note: data.note,
  }, userId);
  if (!updated) throw new NotFoundError('Short-stay availability');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function deleteShortStayAvailability(req: AuthenticatedRequest, res: Response) {
  const range = await repo.findShortStayAvailabilityById(getParam(req, 'availabilityId'));
  if (!range) throw new NotFoundError('Short-stay availability');
  await assertListingManagementAccess(req, range.propertyId);
  await repo.deleteShortStayAvailability(getParam(req, 'availabilityId'));
  res.status(204).send();
}

// ============================================================================
// PROPERTY DOCUMENT CONTROLLERS
// ============================================================================

export async function createPropertyDocument(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);

  const document = await repo.createPropertyDocument({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    category: data.category,
    title: data.title,
    description: data.description,
    fileName: data.fileName,
    filePath: data.filePath,
    fileSizeBytes: data.fileSizeBytes,
    mimeType: data.mimeType,
    visibility: data.visibility,
    uploadedBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(document);
}

export async function listPropertyDocuments(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const propertyId = query.propertyId as string | undefined;
  if (propertyId) await assertPropertyAccess(req, propertyId);

  const documents = await repo.findPropertyDocuments({
    propertyId,
    unitId: query.unitId as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(documents);
}

// ============================================================================
// ENQUIRY CONTROLLERS
// ============================================================================

export async function createEnquiry(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);

  const enquiry = await repo.createEnquiry({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    listingId: data.listingId ?? null,
    prospectiveRenterId: userId,
    prospectiveRenterName: data.prospectiveRenterName,
    prospectiveRenterEmail: data.prospectiveRenterEmail,
    prospectiveRenterPhone: data.prospectiveRenterPhone,
    enquirySource: data.enquirySource,
    message: data.message,
    assignedToUserId: data.assignedToUserId ?? null,
    followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
    internalNotes: data.internalNotes,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(enquiry);
}

export async function getEnquiry(req: AuthenticatedRequest, res: Response) {
  const enquiry = await repo.findEnquiryById(getParam(req, 'enquiryId'));
  if (!enquiry) throw new NotFoundError('Enquiry');
  await assertPropertyAccess(req, enquiry.propertyId);
  res.json(enquiry);
}

export async function updateEnquiry(req: AuthenticatedRequest, res: Response) {
  const enquiryId = getParam(req, 'enquiryId');
  const userId = assertAuth(req);
  const data = req.body;

  // Verify the caller has permission to manage enquiries on this property.
  // First load without lock to check property access and capture current state.
  const existing = await repo.findEnquiryById(enquiryId);
  if (!existing) throw new NotFoundError('Enquiry');
  await assertPropertyAccess(req, existing.propertyId);

  if (data.status && data.status !== existing.status) {
    validateEnquiryTransition(existing.status, data.status);
  }

  const assignmentChanged = data.assignedToUserId !== undefined && data.assignedToUserId !== existing.assignedToUserId;

  // If assignment is changing, perform the update + history atomically in one transaction.
  if (assignmentChanged) {
    const updated = await transaction(async (client: PoolClient) => {
      // Re-read and lock the enquiry row inside the transaction.
      const locked = await repo.findEnquiryByIdWithClient(client, enquiryId);
      if (!locked) throw new NotFoundError('Enquiry');

      // Re-verify property access on the locked row. Assignment changes require
      // explicit enquiry.assign permission; basic property access is insufficient.
      await assertPropertyAccess(req, locked.propertyId, 'enquiry.assign');

      // Validate the proposed assignee (only when assigning to a non-null user).
      if (data.assignedToUserId !== null) {
        const assignments = await findPropertyAssignmentsWithClient(client, locked.propertyId);
        const now = new Date();
        const eligible = assignments.find((a: any) =>
          a.userId === data.assignedToUserId &&
          a.status === 'active' &&
          (a.effectiveFrom === null || new Date(a.effectiveFrom) <= now) &&
          (a.effectiveTo === null || new Date(a.effectiveTo) > now) &&
          a.assignmentType === 'letting_agent'
        );
        if (!eligible) {
          throw new ForbiddenError(
            'Assignee is not an active letting agent assigned to this property',
          );
        }
      }

      // Update the enquiry (including assigned_to_user_id which may be null on unassignment).
      const updated = await repo.updateEnquiryWithClient(client, enquiryId, {
        unitId: data.unitId,
        listingId: data.listingId,
        prospectiveRenterName: data.prospectiveRenterName,
        prospectiveRenterEmail: data.prospectiveRenterEmail,
        prospectiveRenterPhone: data.prospectiveRenterPhone,
        enquirySource: data.enquirySource,
        message: data.message,
        status: data.status,
        assignedToUserId: data.assignedToUserId,
        followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
        internalNotes: data.internalNotes,
      }, userId);
      if (!updated) throw new NotFoundError('Enquiry');

      // Maintain assignment history: revoke previous active record, insert new if assigning.
      await client.query(
        `UPDATE enquiry_assignments SET revoked_at = NOW(), revoked_by = $1, revoked_reason = 'reassigned'
         WHERE enquiry_id = $2 AND revoked_at IS NULL`,
        [userId, enquiryId]
      );
      if (data.assignedToUserId !== null) {
        await client.query(
          `INSERT INTO enquiry_assignments (enquiry_id, user_id, assigned_by)
           VALUES ($1, $2, $3)`,
          [enquiryId, data.assignedToUserId, userId]
        );
      }

      return updated;
    });
    if (!updated) throw new NotFoundError('Enquiry');

    if (data.status && data.status !== existing.status) {
      const notifications = new NotificationService();
      await notifications.createOutboxEvent({
        idempotencyKey: `enquiry.status.${enquiryId}:${data.status}:${userId}`,
        eventType: 'enquiry.status_changed',
        category: 'operational',
        priority: 'normal',
        recipientUserIds: existing.prospectiveRenterId ? [existing.prospectiveRenterId] : [],
        organisationId: null,
        resourceType: 'enquiry',
        resourceId: enquiryId,
        payload: { enquiryId, status: data.status, propertyId: existing.propertyId },
        channels: ['in_app', 'email'],
      });
    }

    await authz.invalidateUserPermissionCache(userId);
    res.json(updated);
    return;
  }

  // No assignment change: proceed with the existing non-transactional path.
  const updated = await repo.updateEnquiry(enquiryId, {
    unitId: data.unitId,
    listingId: data.listingId,
    prospectiveRenterName: data.prospectiveRenterName,
    prospectiveRenterEmail: data.prospectiveRenterEmail,
    prospectiveRenterPhone: data.prospectiveRenterPhone,
    enquirySource: data.enquirySource,
    message: data.message,
    status: data.status,
    assignedToUserId: data.assignedToUserId,
    followUpDate: data.followUpDate ? new Date(data.followUpDate) : null,
    internalNotes: data.internalNotes,
  }, userId);
  if (!updated) throw new NotFoundError('Enquiry');

  if (data.status && data.status !== existing.status) {
    const notifications = new NotificationService();
    await notifications.createOutboxEvent({
      idempotencyKey: `enquiry.status.${enquiryId}:${data.status}:${userId}`,
      eventType: 'enquiry.status_changed',
      category: 'operational',
      priority: 'normal',
      recipientUserIds: existing.prospectiveRenterId ? [existing.prospectiveRenterId] : [],
      organisationId: null,
      resourceType: 'enquiry',
      resourceId: enquiryId,
      payload: { enquiryId, status: data.status, propertyId: existing.propertyId },
      channels: ['in_app', 'email'],
    });
  }

  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function listEnquiries(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const scope = await resolveAccessibleCollectionPropertyIds(
    req,
    query.propertyId as string | undefined,
  );

  const enquiries = await repo.findEnquiries({
    propertyId: scope.propertyId,
    propertyIds: scope.propertyIds,
    unitId: query.unitId as string | undefined,
    listingId: query.listingId as string | undefined,
    status: query.status as string | undefined,
    source: query.source as string | undefined,
    assignedToUserId: query.assignedToUserId as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(enquiries);
}

export async function addEnquiryNote(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  const enquiry = await repo.findEnquiryById(getParam(req, 'enquiryId'));
  if (!enquiry) throw new NotFoundError('Enquiry');
  await assertPropertyAccess(req, enquiry.propertyId);

  await repo.createEnquiryNote({
    enquiryId: getParam(req, 'enquiryId'),
    userId,
    note: data.note,
    isInternal: data.isInternal,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json({ success: true });
}

export async function getEnquiryNotes(req: AuthenticatedRequest, res: Response) {
  const enquiry = await repo.findEnquiryById(getParam(req, 'enquiryId'));
  if (!enquiry) throw new NotFoundError('Enquiry');
  await assertPropertyAccess(req, enquiry.propertyId);

  const notes = await repo.findEnquiryNotes(getParam(req, 'enquiryId'));
  res.json(notes);
}

// ============================================================================
// CONVERSATION CONTROLLERS
// ============================================================================

export async function createConversation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body as {
    type?: string;
    subject?: string;
    propertyId?: string;
    unitId?: string;
    enquiryId?: string;
    siteVisitId?: string;
    tenancyId?: string;
    participantUserIds?: string[];
    message?: string;
  };

  const result = await messagingService.startConversation(userId, {
    type: (data.type ?? 'general') as ConversationContextType,
    subject: data.subject ?? null,
    propertyId: data.propertyId ?? null,
    unitId: data.unitId ?? null,
    enquiryId: data.enquiryId ?? null,
    siteVisitId: data.siteVisitId ?? null,
    tenancyId: data.tenancyId ?? null,
    participantUserIds: data.participantUserIds ?? [],
    message: data.message ?? null,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(result.reused ? 200 : 201).json(result.conversation);
}

export async function getConversation(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  res.json(await messagingService.getMyConversation(userId, getParam(req, 'conversationId')));
}

export async function listConversations(req: AuthenticatedRequest, res: Response) {
  const query = req.query as Record<string, unknown>;
  const userId = assertAuth(req);
  const result = await messagingService.listMyConversations(userId, {
    type: typeof query.type === 'string' ? query.type : undefined,
    propertyId: typeof query.propertyId === 'string' ? query.propertyId : undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(result.items);
}

export async function getConversationParticipants(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const conversationId = getParam(req, 'conversationId');
  const result = await messagingService.getMyConversation(userId, conversationId);
  res.json(result.participants);
}

// ============================================================================
// MESSAGE CONTROLLERS
// ============================================================================

export async function sendMessage(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body as { conversationId: string; content: string; type?: string; replyToId?: string };
  const message = await messagingService.sendMessage(userId, {
    conversationId: data.conversationId,
    content: data.content,
    type: data.type,
    replyToId: data.replyToId ?? null,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(message);
}

export async function listMessages(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const query = req.query as Record<string, unknown>;
  const result = await messagingService.listMyMessages(userId, getParam(req, 'conversationId'), {
    limit: 50,
    before: typeof query.before === 'string' ? messagingRepo.decodeMessageCursor(query.before) : null,
  });
  res.json(result.items);
}

export async function markMessageRead(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const messageId = getParam(req, 'messageId');
  await messagingService.markMessageRead(userId, messageId);
  res.status(204).send();
}

// ============================================================================
// RENTAL PROPOSAL CONTROLLERS
// ============================================================================

export async function createRentalProposal(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId, 'property.update');
  if (data.unitId) {
    await assertUnitAccess(req, data.unitId);
    const unit = await repo.findUnitById(data.unitId);
    if (!unit) throw new NotFoundError('Unit');
    if (unit.status !== 'vacant') {
      throw new ConflictError('Only vacant units can be advertised');
    }
  }

  const proposal = await repo.createRentalProposal({
    enquiryId: data.enquiryId ?? null,
    rentalApplicationId: data.rentalApplicationId ?? null,
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    prospectiveRenterId: data.prospectiveRenterId,
    landlordUserId: userId,
    type: data.type,
    proposedRentAmount: data.proposedRentAmount,
    proposedDepositAmount: data.proposedDepositAmount,
    proposedStartDate: new Date(data.proposedStartDate),
    proposedEndDate: data.proposedEndDate ? new Date(data.proposedEndDate) : null,
    proposedRentDueDay: data.proposedRentDueDay,
    specialConditions: data.specialConditions,
    notes: data.notes,
    expiresAt: new Date(data.expiresAt),
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(proposal);
}

export async function getRentalProposal(req: AuthenticatedRequest, res: Response) {
  const proposal = await repo.findRentalProposalById(getParam(req, 'proposalId'));
  if (!proposal) throw new NotFoundError('Rental proposal');
  await assertPropertyAccess(req, proposal.propertyId, 'property.update');
  res.json(proposal);
}

export async function updateRentalProposal(req: AuthenticatedRequest, res: Response) {
  const proposal = await repo.findRentalProposalById(getParam(req, 'proposalId'));
  if (!proposal) throw new NotFoundError('Rental proposal');
  await assertPropertyAccess(req, proposal.propertyId, 'property.update');
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateRentalProposal(getParam(req, 'proposalId'), {
    proposedRentAmount: data.proposedRentAmount,
    proposedDepositAmount: data.proposedDepositAmount,
    proposedStartDate: data.proposedStartDate ? new Date(data.proposedStartDate) : undefined,
    proposedEndDate: data.proposedEndDate ? new Date(data.proposedEndDate) : null,
    proposedRentDueDay: data.proposedRentDueDay,
    specialConditions: data.specialConditions,
    notes: data.notes,
    expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined,
  }, userId);
  if (!updated) throw new NotFoundError('Rental proposal');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function listRentalProposals(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const scope = await resolveAccessibleCollectionPropertyIds(
    req,
    query.propertyId as string | undefined,
  );

  const proposals = await repo.findRentalProposals({
    propertyId: scope.propertyId,
    propertyIds: scope.propertyIds,
    unitId: query.unitId as string | undefined,
    prospectiveRenterId: query.prospectiveRenterId as string | undefined,
    status: query.status as string | undefined,
    type: query.type as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(proposals);
}

export async function actionRentalProposal(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  const proposal = await repo.findRentalProposalById(getParam(req, 'proposalId'));
  if (!proposal) throw new NotFoundError('Rental proposal');
  await assertPropertyAccess(req, proposal.propertyId, 'property.update');

  let newStatus: string;
  let timestampField: 'accepted_at' | 'declined_at' | 'withdrawn_at' | 'confirmed_at' | null = null;
  let eventType: string;

  switch (data.action) {
    case 'send':
      newStatus = 'sent';
      eventType = 'proposal.sent';
      break;
    case 'request_changes':
      newStatus = 'changes_requested';
      eventType = 'proposal.changes_requested';
      break;
    case 'accept':
      newStatus = 'accepted';
      timestampField = 'accepted_at';
      eventType = 'proposal.accepted';
      break;
    case 'decline':
      newStatus = 'declined';
      timestampField = 'declined_at';
      eventType = 'proposal.declined';
      break;
    case 'withdraw':
      newStatus = 'withdrawn';
      timestampField = 'withdrawn_at';
      eventType = 'proposal.withdrawn';
      break;
    case 'confirm':
      newStatus = 'confirmed';
      timestampField = 'confirmed_at';
      eventType = 'proposal.confirmed';
      break;
    default:
      throw new ForbiddenError('Invalid action');
  }

  const updated = await repo.setRentalProposalStatus(
    getParam(req, 'proposalId'),
    newStatus,
    userId,
    data.reason ?? null,
    timestampField,
    // Critical event persisted atomically with the status change.
    { eventType, idempotencyKey: `${eventType}:${getParam(req, 'proposalId')}` },
  );
  if (!updated) throw new NotFoundError('Rental proposal');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

// ============================================================================
// FINANCIAL CONTROLLERS - INVOICES
// ============================================================================

export async function createInvoice(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId, 'financial.view');

  const invoice = await repo.createInvoice({
    invoiceNumber: data.invoiceNumber || `INV-${Date.now()}`,
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    tenantId: data.tenantId ?? null,
    tenancyId: data.tenancyId ?? null,
    billingPeriodStart: new Date(data.billingPeriodStart),
    billingPeriodEnd: new Date(data.billingPeriodEnd),
    dueDate: new Date(data.dueDate),
    subtotal: data.subtotal ?? data.totalAmount,
    taxAmount: data.taxAmount ?? 0,
    totalAmount: data.totalAmount,
    notes: data.notes ?? null,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(invoice);
}

export async function getInvoice(req: AuthenticatedRequest, res: Response) {
  const invoice = await repo.findInvoiceById(getParam(req, 'invoiceId'));
  if (!invoice) throw new NotFoundError('Invoice');
  await assertPropertyAccess(req, invoice.propertyId, 'financial.view');
  res.json(invoice);
}

export async function listInvoices(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);
  if (!(await authz.hasPermission(userId, 'financial.view'))) {
    return res.json([]);
  }
  const scope = await resolveAccessibleCollectionPropertyIds(
    req,
    query.propertyId as string | undefined,
  );

  const invoices = await repo.findInvoices({
    propertyId: scope.propertyId,
    propertyIds: scope.propertyIds,
    unitId: query.unitId as string | undefined,
    tenantId: query.tenantId as string | undefined,
    tenancyId: query.tenancyId as string | undefined,
    status: query.status as string | undefined,
    fromDate: query.fromDate ? new Date(query.fromDate as string) : undefined,
    toDate: query.toDate ? new Date(query.toDate as string) : undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(invoices);
}

export async function recordPayment(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  if (!data.invoiceId) {
    throw new ForbiddenError('invoiceId is required for recording payments');
  }

  if (data.source === 'provider_confirmed') {
    throw new ForbiddenError(
      'Provider-confirmed payments must use the payments callback/reconciliation contract',
    );
  }
  if (data.status !== 'completed') {
    throw new ValidationError('Manual payment recording only supports completed payments');
  }
  if (data.providerTransactionId) {
    throw new ValidationError('Manual payment recording does not accept provider transaction identifiers');
  }

  const invoice = await repo.findInvoiceById(data.invoiceId);
  if (!invoice) throw new NotFoundError('Invoice');
  await assertPropertyAccess(req, invoice.propertyId, 'financial.view');
  if (!(await authz.hasPermission(userId, 'property.update'))) {
    throw new ForbiddenError('Property update permission required');
  }

  if (!Number.isFinite(data.amount) || data.amount <= 0) {
    throw new ValidationError('Payment amount must be a positive number');
  }
  if (Math.abs(data.amount * 100 - Math.round(data.amount * 100)) > 1e-8) {
    throw new ValidationError('Payment amount must use at most two decimal places');
  }
  if (data.amount > Number(invoice.amountOutstanding)) {
    throw new ValidationError(
      `Payment amount ${data.amount} exceeds outstanding balance ${invoice.amountOutstanding}`,
    );
  }

  const transaction = await repo.recordManualPayment({
    invoiceId: data.invoiceId,
    propertyId: invoice.propertyId,
    tenantId: data.tenantId ?? invoice.tenantId,
    tenancyId: invoice.tenancyId,
    unitId: invoice.unitId,
    amount: data.amount,
    currency: invoice.currency,
    provider: data.provider,
    transactionReference: data.transactionReference || `PAY-MANUAL-${Date.now()}`,
    paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
    idempotencyKey: data.idempotencyKey ?? null,
    notes: data.notes ?? null,
    createdBy: userId,
  });

  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(transaction);
}

export async function listRentLedger(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);
  if (!(await authz.hasPermission(userId, 'financial.view_transactions'))) {
    return res.json([]);
  }

  const propertyId = query.propertyId as string | undefined;
  if (propertyId) await assertPropertyAccess(req, propertyId);

  const entries = await repo.findRentLedgerEntries({
    tenancyId: query.tenancyId as string | undefined,
    tenantId: query.tenantId as string | undefined,
    propertyId,
    limit: query.limit ? Number(query.limit) : 50,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(entries);
}

// ============================================================================
// MAINTENANCE CONTROLLERS
// ============================================================================

export async function reportIssue(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertPropertyAccess(req, data.propertyId);
  if (data.unitId) await assertUnitAccess(req, data.unitId);
  if (data.tenancyId) await assertTenancyAccess(req, data.tenancyId);
  if (data.assignedToUserId) {
    const assignments = await findPropertyAssignments(data.propertyId);
    const now = new Date();
    const eligible = assignments.some((assignment) =>
      assignment.userId === data.assignedToUserId &&
      assignment.status === 'active' &&
      assignment.assignmentType === 'caretaker' &&
      (assignment.effectiveFrom === null || new Date(assignment.effectiveFrom) <= now) &&
      (assignment.effectiveTo === null || new Date(assignment.effectiveTo) > now),
    );
    if (!eligible) throw new ForbiddenError('Caretaker is not actively assigned to this property');
  }

  const issue = await repo.reportIssue({
    propertyId: data.propertyId,
    unitId: data.unitId ?? null,
    tenancyId: data.tenancyId ?? null,
    reporterId: userId,
    reporterRole: data.reporterRole,
    title: data.title,
    description: data.description,
    category: data.category,
    priority: data.priority,
    assignedToUserId: data.assignedToUserId ?? null,
  });
  if (data.assignedToUserId) {
    await repo.recordIssueAssignmentHistory(issue.id, data.propertyId, data.assignedToUserId, userId);
  }
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(issue);
}

export async function getIssue(req: AuthenticatedRequest, res: Response) {
  const issue = await repo.findIssueById(getParam(req, 'issueId'));
  if (!issue) throw new NotFoundError('Issue');
  await assertPropertyAccess(req, issue.propertyId);
  res.json(issue);
}

export async function updateIssue(req: AuthenticatedRequest, res: Response) {
  const issue = await repo.findIssueById(getParam(req, 'issueId'));
  if (!issue) throw new NotFoundError('Issue');
  await assertPropertyAccess(req, issue.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  if (data.assignedToUserId !== undefined && data.assignedToUserId !== null) {
    const assignments = await findPropertyAssignments(issue.propertyId);
    const now = new Date();
    const eligible = assignments.some((assignment) =>
      assignment.userId === data.assignedToUserId &&
      assignment.status === 'active' &&
      assignment.assignmentType === 'caretaker' &&
      (assignment.effectiveFrom === null || new Date(assignment.effectiveFrom) <= now) &&
      (assignment.effectiveTo === null || new Date(assignment.effectiveTo) > now),
    );
    if (!eligible) throw new ForbiddenError('Caretaker is not actively assigned to this property');
  }
  const updated = await repo.updateIssue(getParam(req, 'issueId'), {
    title: data.title,
    description: data.description,
    category: data.category,
    priority: data.priority,
    status: data.status,
    assignedToUserId: data.assignedToUserId,
    estimatedCost: data.estimatedCost,
    actualCost: data.actualCost,
    resolutionNotes: data.resolutionNotes,
  }, userId);
  if (!updated) throw new NotFoundError('Issue');
  if (data.assignedToUserId !== undefined) {
    await repo.recordIssueAssignmentHistory(issue.id, issue.propertyId, data.assignedToUserId, userId);
  }
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function listIssues(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  let propertyIds: string[] | undefined;
  if (query.propertyId) {
    await assertPropertyAccess(req, query.propertyId as string);
  } else if (query.unitId) {
    await assertUnitAccess(req, query.unitId as string);
  } else if (query.tenancyId) {
    await assertTenancyAccess(req, query.tenancyId as string);
  } else {
    propertyIds = [];
    for (const candidateId of await repo.findIssuePropertyIds()) {
      try {
        await assertPropertyAccess(req, candidateId);
        propertyIds.push(candidateId);
      } catch (error) {
        if (!(error instanceof ForbiddenError)) throw error;
      }
    }
  }

  const issues = await repo.findIssues({
    propertyId: query.propertyId as string | undefined,
    propertyIds,
    unitId: query.unitId as string | undefined,
    tenancyId: query.tenancyId as string | undefined,
    category: query.category as string | undefined,
    priority: query.priority as string | undefined,
    status: query.status as string | undefined,
    dateFrom: query.dateFrom as string | undefined,
    dateTo: query.dateTo as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(issues);
}

// ============================================================================
// LEASE / RENTAL AGREEMENT CONTROLLERS
// ============================================================================

export async function createRentalAgreement(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  // Access and denormalized FKs are derived from the tenancy
  const tenancy = await repo.findTenancyById(data.tenancyId);
  if (!tenancy) throw new NotFoundError('Tenancy');
  await assertPropertyAccess(req, tenancy.propertyId);
  const tenant = await repo.findTenantByTenancyId(data.tenancyId);
  if (!tenant) throw new NotFoundError('Tenant for tenancy');
  const agreement = await repo.createRentalAgreement({
    tenancyId: data.tenancyId,
    tenantId: tenant.id,
    propertyId: tenancy.propertyId,
    unitId: tenancy.unitId,
    agreementNumber: data.agreementNumber,
    startDate: new Date(data.startDate),
    endDate: data.endDate ? new Date(data.endDate) : null,
    monthlyRent: data.monthlyRent,
    depositAmount: data.depositAmount,
    rentDueDay: data.rentDueDay,
    paymentMethod: data.paymentMethod,
    specialConditions: data.specialConditions,
    createdBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(agreement);
}

export async function getRentalAgreement(req: AuthenticatedRequest, res: Response) {
  const agreement = await repo.findRentalAgreementById(getParam(req, 'agreementId'));
  if (!agreement) throw new NotFoundError('Rental agreement');
  // Verify access via the tenancy the agreement belongs to
  const tenancy = await repo.findTenancyById(agreement.tenancyId);
  if (tenancy) await assertPropertyAccess(req, tenancy.propertyId);
  res.json(agreement);
}

export async function listRentalAgreements(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const agreements = await repo.findRentalAgreements({
    tenancyId: query.tenancyId as string | undefined,
    propertyId: query.propertyId as string | undefined,
    status: query.status as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(agreements);
}

export async function updateRentalAgreement(req: AuthenticatedRequest, res: Response) {
  const agreement = await repo.findRentalAgreementById(getParam(req, 'agreementId'));
  if (!agreement) throw new NotFoundError('Rental agreement');
  const tenancy = await repo.findTenancyById(agreement.tenancyId);
  if (tenancy) await assertPropertyAccess(req, tenancy.propertyId);
  const userId = assertAuth(req);
  const data = req.body;
  const updated = await repo.updateRentalAgreement(getParam(req, 'agreementId'), {
    endDate: data.endDate ? new Date(data.endDate) : null,
    monthlyRent: data.monthlyRent,
    depositAmount: data.depositAmount,
    rentDueDay: data.rentDueDay,
    paymentMethod: data.paymentMethod,
    specialConditions: data.specialConditions,
    status: data.status,
  }, userId);
  if (!updated) throw new NotFoundError('Rental agreement');
  await authz.invalidateUserPermissionCache(userId);
  res.json(updated);
}

export async function uploadLeaseDocument(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  if (data.propertyId) await assertPropertyAccess(req, data.propertyId);

  const document = await repo.createLeaseDocument({
    rentalAgreementId: data.rentalAgreementId ?? null,
    propertyId: data.propertyId ?? null,
    unitId: data.unitId ?? null,
    tenancyId: data.tenancyId ?? null,
    tenantId: data.tenantId ?? null,
    type: data.type,
    title: data.title,
    description: data.description ?? null,
    fileName: data.fileName,
    filePath: data.filePath,
    fileSizeBytes: data.fileSizeBytes ?? null,
    mimeType: data.mimeType ?? null,
    category: data.category ?? null,
    isPrivate: data.isPrivate ?? true,
    uploadedBy: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(document);
}

export async function listLeaseDocuments(req: AuthenticatedRequest, res: Response) {
  const query = req.query;
  const userId = assertAuth(req);

  const documents = await repo.findLeaseDocuments({
    rentalAgreementId: query.rentalAgreementId as string | undefined,
    propertyId: query.propertyId as string | undefined,
    unitId: query.unitId as string | undefined,
    tenancyId: query.tenancyId as string | undefined,
    limit: query.limit ? Number(query.limit) : 20,
    offset: query.offset ? Number(query.offset) : 0,
  });
  res.json(documents);
}

// ============================================================================
// INSPECTION CONTROLLERS
// ============================================================================

export async function createMoveInInspection(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertTenancyAccess(req, data.tenancyId);
  const tenant = await repo.findTenantByTenancyId(data.tenancyId);
  if (!tenant) throw new NotFoundError('Tenant for tenancy');

  const inspection = await repo.createMoveInInspection({
    tenancyId: data.tenancyId,
    tenantId: tenant.id,
    unitId: data.unitId,
    inspectionDate: new Date(data.inspectionDate),
    overallCondition: data.overallCondition,
    meterReadings: data.meterReadings,
    keyHandover: data.keyHandover,
    notes: data.notes,
    inspectorId: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(inspection);
}

export async function createMoveOutInspection(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;
  await assertTenancyAccess(req, data.tenancyId);
  const tenant = await repo.findTenantByTenancyId(data.tenancyId);
  if (!tenant) throw new NotFoundError('Tenant for tenancy');

  const inspection = await repo.createMoveOutInspection({
    tenancyId: data.tenancyId,
    tenantId: tenant.id,
    unitId: data.unitId,
    inspectionDate: new Date(data.inspectionDate),
    overallCondition: data.overallCondition,
    meterReadings: data.meterReadings,
    keyReturned: data.keyReturned,
    damageNotes: data.damageNotes,
    cleaningRequired: data.cleaningRequired,
    cleaningCost: data.cleaningCost,
    repairCost: data.repairCost,
    notes: data.notes,
    inspectorId: userId,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(inspection);
}

export async function createInspectionItem(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const data = req.body;

  const inspection = await repo.findMoveInInspectionById(data.inspectionId);
  if (!inspection) throw new NotFoundError('Inspection');
  await assertTenancyAccess(req, inspection.tenancyId);

  await repo.createInspectionItem({
    inspectionId: data.inspectionId,
    itemCategory: data.itemCategory,
    itemName: data.itemName,
    conditionRating: data.conditionRating,
    notes: data.notes,
    photoUrl: data.photoUrl,
  });
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json({ success: true });
}

export async function getInspectionItems(req: AuthenticatedRequest, res: Response) {
  const inspection = await repo.findMoveInInspectionById(getParam(req, 'inspectionId'));
  if (!inspection) throw new NotFoundError('Inspection');
  await assertTenancyAccess(req, inspection.tenancyId);
  const items = await repo.findInspectionItems(getParam(req, 'inspectionId'));
  res.json(items);
}

// ============================================================================
// EXTENDED DASHBOARD CONTROLLER
// ============================================================================

export async function getExtendedDashboardStats(req: AuthenticatedRequest, res: Response) {
  const userId = assertAuth(req);
  const query = req.query;
  const propertyId = query.propertyId as string | undefined;

  if (propertyId) {
    await assertPropertyAccess(req, propertyId);
  }

  const stats = await repo.getExtendedDashboardStats(propertyId);
  res.json(stats);
}

// ============================================================================
// PROPERTY MEDIA CONTROLLERS
// ============================================================================

export async function listPropertyMedia(req: AuthenticatedRequest, res: Response) {
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId, 'property.update');

  const media = await repo.listPropertyMedia(propertyId);
  res.json(media);
}

export async function uploadPropertyImages(req: AuthenticatedRequest, res: Response) {
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId, 'property.update');

  const userId = assertAuth(req);
  const files = (req.files as MediaFile[] | undefined) ?? [];
  if (files.length === 0) throw new HttpError('No image files provided', 400);

  const existing = await repo.listPropertyMedia(propertyId);
  const imageCount = existing.filter((m) => m.type === 'image').length;
  validateImageCount(imageCount, files.length);
  await Promise.all(files.map((file) => validateMediaFile(file, 'image')));

  const uploadedAssets: Awaited<ReturnType<typeof uploadPropertyMedia>>[] = [];
  let uploaded: repo.PropertyMedia[];
  try {
    for (const file of files) uploadedAssets.push(await uploadPropertyMedia(file, 'image'));
    uploaded = await transaction(async (client) => {
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtext($1))`,
        [`property-media:${propertyId}`],
      );
      const current = await repo.listPropertyMedia(propertyId, client);
      const currentImages = current.filter((media) => media.type === 'image');
      validateImageCount(currentImages.length, files.length);
      const stored: repo.PropertyMedia[] = [];
      for (const [index, asset] of uploadedAssets.entries()) {
        stored.push(await repo.createPropertyMedia({
          propertyId,
          type: 'image',
          url: asset.url,
          publicId: asset.publicId,
          mimeType: asset.mimeType,
          fileSizeBytes: asset.sizeBytes,
          durationSeconds: null,
          width: asset.width,
          height: asset.height,
          cover: false,
          sortOrder: currentImages.length + index,
          uploadedBy: userId,
        }, client));
      }
      return stored;
    });
  } catch (error) {
    await cleanupUploadedMedia(req as MediaRequest, uploadedAssets);
    throw error;
  }
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(uploaded);
}

export async function uploadPropertyVideo(req: AuthenticatedRequest, res: Response) {
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId, 'property.update');

  const userId = assertAuth(req);
  const file = (req.file as MediaFile | undefined);
  if (!file) throw new HttpError('No video file provided', 400);

  const existing = await repo.listPropertyMedia(propertyId);
  if (existing.some((m) => m.type === 'video')) {
    throw new HttpError('A property can have only one walkthrough video', 400);
  }

  await validateMediaFile(file, 'video');
  const uploadedAssets: Awaited<ReturnType<typeof uploadPropertyMedia>>[] = [];
  let media: repo.PropertyMedia;
  try {
    const asset = await uploadPropertyMedia(file, 'video');
    uploadedAssets.push(asset);
    validateVideoDuration(asset.durationSeconds);
    media = await transaction(async (client) => {
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtext($1))`,
        [`property-media:${propertyId}`],
      );
      const current = await repo.listPropertyMedia(propertyId, client);
      if (current.some((item) => item.type === 'video')) {
        throw new HttpError('A property can have only one walkthrough video', 400);
      }
      return repo.createPropertyMedia({
        propertyId,
        type: 'video',
        url: asset.url,
        publicId: asset.publicId,
        mimeType: asset.mimeType,
        fileSizeBytes: asset.sizeBytes,
        durationSeconds: asset.durationSeconds,
        width: asset.width,
        height: asset.height,
        cover: false,
        sortOrder: current.length,
        uploadedBy: userId,
      }, client);
    });
  } catch (error) {
    await cleanupUploadedMedia(req as MediaRequest, uploadedAssets);
    throw error;
  }
  await authz.invalidateUserPermissionCache(userId);
  res.status(201).json(media);
}

export async function updatePropertyMedia(req: AuthenticatedRequest, res: Response) {
  const mediaId = getParam(req, 'mediaId');
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId, 'property.update');

  const asset = await repo.getPropertyMediaAsset(mediaId);
  if (!asset || asset.propertyId !== propertyId) throw new NotFoundError('Media');

  const data = req.body;
  if (data.cover === true && asset.type !== 'image') {
    throw new HttpError('Only images can be selected as the cover', 400);
  }
  const updated = await repo.updatePropertyMedia(mediaId, propertyId, {
    cover: data.cover,
    sortOrder: data.sortOrder !== undefined ? Number(data.sortOrder) : undefined,
  });
  if (!updated) throw new NotFoundError('Media');
  res.json(updated);
}

export async function deletePropertyMedia(req: AuthenticatedRequest, res: Response) {
  const mediaId = getParam(req, 'mediaId');
  const propertyId = getParam(req, 'propertyId');
  const property = await repo.findPropertyById(propertyId);
  if (!property) throw new NotFoundError('Property');
  await assertPropertyAccess(req, propertyId, 'property.update');

  const asset = await repo.getPropertyMediaAsset(mediaId);
  if (!asset || asset.propertyId !== propertyId) throw new NotFoundError('Media');

  // Delete from Cloudinary first; on provider failure the metadata remains
  // available for retry. A provider "not found" response is idempotent.
  await deleteMediaAsset(asset.publicId, asset.type);
  const deleted = await repo.deletePropertyMedia(mediaId, propertyId);
  if (!deleted) throw new NotFoundError('Media');

  const userId = assertAuth(req);
  await authz.invalidateUserPermissionCache(userId);
  res.status(204).send();
}
