// Agent operations repository (Task 14.10). Read-only, scoped by letting_agent assignments.
import { pool } from '../../db/pool.js';

export interface Summary {
  authorizedProperties: number;
  listingsTotal: number;
  listingsPublished: number;
  listingsDraft: number;
  enquiriesNew: number;
  viewingsPending: number;
  applicationsAwaiting: number;
}

// Property IDs the user is an active letting_agent for.
export async function assignedPropertyIds(userId: string): Promise<string[]> {
  const r = await pool.query<{ property_id: string }>(
    `SELECT property_id FROM property_assignments
     WHERE user_id=$1 AND assignment_type='letting_agent' AND status='active'`,
    [userId],
  );
  return r.rows.map(x => x.property_id);
}

export async function getSummary(userId: string, propertyIds: string[]): Promise<Summary> {
  if (propertyIds.length === 0) {
    return { authorizedProperties: 0, listingsTotal: 0, listingsPublished: 0, listingsDraft: 0, enquiriesNew: 0, viewingsPending: 0, applicationsAwaiting: 0 };
  }
  void userId;
  const r = await pool.query<Summary>(
    `SELECT
       (SELECT COUNT(*)::int FROM properties WHERE id = ANY($1::uuid[])) AS "authorizedProperties",
       (SELECT COUNT(*)::int FROM property_listings WHERE property_id = ANY($1::uuid[])) AS "listingsTotal",
       (SELECT COUNT(*)::int FROM property_listings WHERE property_id = ANY($1::uuid[]) AND status='published') AS "listingsPublished",
       (SELECT COUNT(*)::int FROM property_listings WHERE property_id = ANY($1::uuid[]) AND status IN ('draft','paused')) AS "listingsDraft",
       (SELECT COUNT(*)::int FROM property_enquiries WHERE property_id = ANY($1::uuid[]) AND status='new') AS "enquiriesNew",
       (SELECT COUNT(*)::int FROM site_visits WHERE property_id = ANY($1::uuid[]) AND status NOT IN ('completed','cancelled','no_show')) AS "viewingsPending",
       (SELECT COUNT(*)::int FROM rental_applications WHERE property_id = ANY($1::uuid[]) AND status IN ('submitted','under_review','pending_documents')) AS "applicationsAwaiting"`,
    [propertyIds],
  );
  return r.rows[0]!;
}

export interface ListingRow { id: string; propertyId: string; title: string; status: string; rentAmount: string | null; }
export async function listListings(propertyIds: string[]): Promise<ListingRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<ListingRow>(
    `SELECT id, property_id AS "propertyId", title, status, rent_amount::text AS "rentAmount"
     FROM property_listings WHERE property_id = ANY($1::uuid[]) ORDER BY created_at DESC`,
    [propertyIds],
  );
  return r.rows;
}

export interface EnquiryRow { id: string; propertyId: string; status: string; createdAt: string; }
export async function listEnquiries(propertyIds: string[]): Promise<EnquiryRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<EnquiryRow>(
    `SELECT id, property_id AS "propertyId", status, created_at AS "createdAt"
     FROM property_enquiries WHERE property_id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT 100`,
    [propertyIds],
  );
  return r.rows;
}

export interface ViewingRow { id: string; propertyId: string; status: string; scheduledAt: string | null; }
export async function listViewings(propertyIds: string[]): Promise<ViewingRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<ViewingRow>(
    `SELECT id, property_id AS "propertyId", status, scheduled_at AS "scheduledAt"
     FROM site_visits WHERE property_id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT 100`,
    [propertyIds],
  );
  return r.rows;
}

export interface AssignedViewingRow {
  id: string;
  propertyId: string;
  unitId: string | null;
  visitorName: string | null;
  visitorPhone: string | null;
  visitorEmail: string | null;
  scheduledAt: string | null;
  durationMinutes: number | null;
  status: string;
  outcome: string | null;
  hostNotes: string | null;
  assignedToUserId: string | null;
  createdAt: string | null;
}
export async function listAssignedViewings(userId: string): Promise<AssignedViewingRow[]> {
  const r = await pool.query<AssignedViewingRow>(
    `SELECT id, property_id AS "propertyId", unit_id AS "unitId",
            visitor_name AS "visitorName", visitor_phone AS "visitorPhone",
            visitor_email AS "visitorEmail", scheduled_at AS "scheduledAt",
            duration_minutes AS "durationMinutes", status,
            outcome, host_notes AS "hostNotes",
            assigned_to_user_id AS "assignedToUserId",
            created_at AS "createdAt"
     FROM site_visits
     WHERE assigned_to_user_id = $1
     ORDER BY created_at DESC LIMIT 100`,
    [userId],
  );
  return r.rows;
}

export interface AssignedEnquiryRow {
  id: string;
  propertyId: string;
  unitId: string | null;
  listingId: string | null;
  prospectiveRenterName: string;
  prospectiveRenterPhone: string;
  prospectiveRenterEmail: string | null;
  enquirySource: string;
  message: string | null;
  status: string;
  assignedToUserId: string | null;
  followUpDate: string | null;
  internalNotes: string | null;
  createdAt: string | null;
}
export async function listAssignedEnquiries(userId: string): Promise<AssignedEnquiryRow[]> {
  const r = await pool.query<AssignedEnquiryRow>(
    `SELECT id, property_id AS "propertyId", unit_id AS "unitId", listing_id AS "listingId",
            prospective_renter_name AS "prospectiveRenterName",
            prospective_renter_phone AS "prospectiveRenterPhone",
            prospective_renter_email AS "prospectiveRenterEmail",
            enquiry_source AS "enquirySource", message, status,
            assigned_to_user_id AS "assignedToUserId",
            follow_up_date AS "followUpDate",
            internal_notes AS "internalNotes",
            created_at AS "createdAt"
     FROM property_enquiries
     WHERE assigned_to_user_id = $1
     ORDER BY created_at DESC LIMIT 100`,
    [userId],
  );
  return r.rows;
}

export interface ApplicationRow { id: string; propertyId: string; status: string; createdAt: string; }
export async function listApplications(propertyIds: string[]): Promise<ApplicationRow[]> {
  if (!propertyIds.length) return [];
  const r = await pool.query<ApplicationRow>(
    `SELECT id, property_id AS "propertyId", status, created_at AS "createdAt"
     FROM rental_applications WHERE property_id = ANY($1::uuid[]) ORDER BY created_at DESC LIMIT 100`,
    [propertyIds],
  );
  return r.rows;
}

export interface AgentProfile { id: string; profileCategory: string; verificationStatus: string; completionPercentage: number; }
export async function getProfile(userId: string): Promise<AgentProfile | null> {
  const r = await pool.query<AgentProfile>(
    `SELECT id, profile_category AS "profileCategory", verification_status AS "verificationStatus", completion_percentage AS "completionPercentage"
     FROM specialized_profiles
     WHERE user_id=$1 AND profile_category IN ('real_estate_agent','agency','property_manager')
     ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  return r.rows[0] ?? null;
}

export interface SiteVisitForAgent {
  id: string;
  propertyId: string;
  unitId: string | null;
  visitorName: string | null;
  visitorPhone: string | null;
  visitorEmail: string | null;
  scheduledAt: string | null;
  status: string;
  assignedToUserId: string | null;
}
export async function findSiteVisitByIdForAgent(visitId: string): Promise<SiteVisitForAgent | null> {
  const r = await pool.query<SiteVisitForAgent>(
    `SELECT id, property_id AS "propertyId", unit_id AS "unitId",
            visitor_name AS "visitorName", visitor_phone AS "visitorPhone",
            visitor_email AS "visitorEmail", scheduled_at AS "scheduledAt",
            status, assigned_to_user_id AS "assignedToUserId"
     FROM site_visits WHERE id = $1`,
    [visitId],
  );
  return r.rows[0] ?? null;
}

export interface EnquiryForAgent {
  id: string;
  propertyId: string;
  unitId: string | null;
  prospectiveRenterName: string;
  prospectiveRenterPhone: string;
  status: string;
  assignedToUserId: string | null;
}
export async function findEnquiryByIdForAgent(enquiryId: string): Promise<EnquiryForAgent | null> {
  const r = await pool.query<EnquiryForAgent>(
    `SELECT id, property_id AS "propertyId", unit_id AS "unitId",
            prospective_renter_name AS "prospectiveRenterName",
            prospective_renter_phone AS "prospectiveRenterPhone",
            status, assigned_to_user_id AS "assignedToUserId"
     FROM property_enquiries WHERE id = $1`,
    [enquiryId],
  );
  return r.rows[0] ?? null;
}

export async function updateEnquiryForAgent(
  enquiryId: string,
  data: {
    status?: string | null;
    message?: string | null;
    followUpDate?: Date | null;
    internalNotes?: string | null;
  },
  userId: string,
) {
  const fields: string[] = [];
  const values: unknown[] = [];
  let index = 1;
  if (data.status !== undefined) { fields.push(`status = $${index++}`); values.push(data.status); }
  if (data.message !== undefined) { fields.push(`message = $${index++}`); values.push(data.message); }
  if (data.followUpDate !== undefined) { fields.push(`follow_up_date = $${index++}`); values.push(data.followUpDate); }
  if (data.internalNotes !== undefined) { fields.push(`internal_notes = $${index++}`); values.push(data.internalNotes); }
  if (fields.length === 0) return null;
  fields.push(`updated_by = $${index++}`, `updated_at = NOW()`);
  values.push(userId, enquiryId);
  const r = await pool.query(
    `UPDATE property_enquiries SET ${fields.join(', ')} WHERE id = $${index} RETURNING id`,
    values,
  );
  return r.rows[0];
}