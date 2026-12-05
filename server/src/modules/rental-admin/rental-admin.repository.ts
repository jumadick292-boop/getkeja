import { pool } from '../../db/pool.js';
import { NotFoundError } from '../../shared/errors.js';

type PropertyQuery = {
  search?: string; status?: string; propertyType?: string; city?: string; county?: string; limit: number; offset: number;
};
type ListingQuery = {
  search?: string; status?: string; propertyId?: string; unitId?: string; city?: string; county?: string; limit: number; offset: number;
};
type ApplicationQuery = {
  search?: string; status?: string; propertyId?: string; unitId?: string; fromDate?: string; toDate?: string; limit: number; offset: number;
};
type TenancyQuery = {
  search?: string; status?: string; propertyId?: string; unitId?: string; limit: number; offset: number;
};

export async function overview() {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM properties) AS "totalProperties",
      (SELECT COUNT(*)::int FROM property_listings WHERE status = 'published') AS "publishedListings",
      (SELECT COUNT(*)::int FROM property_listings WHERE status IN ('paused','withdrawn','archived','rejected')) AS "unavailableListings",
      (SELECT COUNT(*)::int FROM units WHERE status = 'vacant') AS "vacantUnits",
      (SELECT COUNT(*)::int FROM units WHERE status = 'occupied') AS "occupiedUnits",
      (SELECT COUNT(*)::int FROM rental_applications WHERE status IN ('submitted','under_review','pending_documents','pending_payment')) AS "pendingApplications",
      (SELECT COUNT(*)::int FROM tenancies WHERE status = 'active') AS "activeTenancies"
  `);
  return result.rows[0];
}

export async function properties(query: PropertyQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`(p.title ILIKE $${index} OR p.address ILIKE $${index} OR p.city ILIKE $${index} OR p.county ILIKE $${index})`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`p.status = $${index++}`); values.push(query.status); }
  if (query.propertyType) { conditions.push(`p.property_type = $${index++}`); values.push(query.propertyType); }
  if (query.city) { conditions.push(`p.city ILIKE $${index++}`); values.push(`%${query.city}%`); }
  if (query.county) { conditions.push(`p.county ILIKE $${index++}`); values.push(`%${query.county}%`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM properties p ${where}`, values);
  values.push(query.limit, query.offset);
  const rows = await pool.query(`
    SELECT p.id, p.title, p.property_type AS "propertyType", p.status,
           p.address, p.city, p.county, p.country, p.organisation_id AS "organisationId",
           p.created_by AS "createdBy", p.created_at AS "createdAt",
           COUNT(DISTINCT u.id)::int AS "unitCount",
           COUNT(DISTINCT u.id) FILTER (WHERE u.status = 'vacant')::int AS "vacantUnits",
           COUNT(DISTINCT u.id) FILTER (WHERE u.status = 'occupied')::int AS "occupiedUnits",
           COUNT(DISTINCT pl.id)::int AS "listingCount"
      FROM properties p
      LEFT JOIN units u ON u.property_id = p.id
      LEFT JOIN property_listings pl ON pl.property_id = p.id
      ${where}
     GROUP BY p.id
     ORDER BY p.updated_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: rows.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function propertyDetail(id: string) {
  const property = await pool.query(`SELECT * FROM properties WHERE id = $1`, [id]);
  if (!property.rows[0]) throw new NotFoundError('Property');
  const [units, listings, tenancies] = await Promise.all([
    pool.query(`SELECT id, unit_number AS "unitNumber", status, unit_type AS "unitType", bedrooms, rent_amount AS "rentAmount" FROM units WHERE property_id = $1 ORDER BY unit_number`, [id]),
    pool.query(`SELECT id, title, status, unit_id AS "unitId", rent_amount AS "rentAmount", published_at AS "publishedAt", updated_at AS "updatedAt" FROM property_listings WHERE property_id = $1 ORDER BY updated_at DESC`, [id]),
    pool.query(`SELECT id, unit_id AS "unitId", status, start_date AS "startDate", end_date AS "endDate", rent_amount AS "rentAmount" FROM tenancies WHERE property_id = $1 ORDER BY start_date DESC`, [id]),
  ]);
  return { property: property.rows[0], units: units.rows, listings: listings.rows, tenancies: tenancies.rows };
}

export async function listings(query: ListingQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`(pl.title ILIKE $${index} OR p.title ILIKE $${index})`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`pl.status = $${index++}::listing_status`); values.push(query.status); }
  if (query.propertyId) { conditions.push(`pl.property_id = $${index++}`); values.push(query.propertyId); }
  if (query.unitId) { conditions.push(`pl.unit_id = $${index++}`); values.push(query.unitId); }
  if (query.city) { conditions.push(`p.city ILIKE $${index++}`); values.push(`%${query.city}%`); }
  if (query.county) { conditions.push(`p.county ILIKE $${index++}`); values.push(`%${query.county}%`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM property_listings pl JOIN properties p ON p.id = pl.property_id ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT pl.id, pl.property_id AS "propertyId", pl.unit_id AS "unitId", pl.title, pl.status,
           pl.rent_amount AS "rentAmount", pl.available_from AS "availableFrom", pl.available_to AS "availableTo",
           pl.published_at AS "publishedAt", pl.paused_at AS "pausedAt", pl.withdrawn_at AS "withdrawnAt", pl.archived_at AS "archivedAt",
           pl.created_at AS "createdAt", pl.updated_at AS "updatedAt",
           p.title AS "propertyTitle", p.city, p.county, p.organisation_id AS "organisationId",
           u.status AS "unitStatus"
      FROM property_listings pl
      JOIN properties p ON p.id = pl.property_id
      LEFT JOIN units u ON u.id = pl.unit_id
      ${where}
     ORDER BY pl.updated_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function listingDetail(id: string) {
  const listing = await pool.query(`
    SELECT pl.*, p.title AS "propertyTitle", p.city, p.county, p.organisation_id AS "organisationId", u.status AS "unitStatus"
      FROM property_listings pl
      JOIN properties p ON p.id = pl.property_id
      LEFT JOIN units u ON u.id = pl.unit_id
     WHERE pl.id = $1`, [id]);
  if (!listing.rows[0]) throw new NotFoundError('Listing');
  const [history, moderation] = await Promise.all([
    pool.query(`SELECT id, action, previous_status AS "previousStatus", new_status AS "newStatus", changed_by AS "changedBy", change_reason AS "changeReason", created_at AS "createdAt" FROM listing_status_history WHERE listing_id = $1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT id, reviewer_id AS "reviewerId", decision, reason, created_at AS "createdAt" FROM listing_moderation_reviews WHERE listing_id = $1 ORDER BY created_at DESC`, [id]),
  ]);
  return { listing: listing.rows[0], history: history.rows, moderation: moderation.rows };
}

export async function applications(query: ApplicationQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`(a.applicant_name ILIKE $${index} OR a.applicant_email ILIKE $${index} OR p.title ILIKE $${index})`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`a.status = $${index++}::application_status`); values.push(query.status); }
  if (query.propertyId) { conditions.push(`a.property_id = $${index++}`); values.push(query.propertyId); }
  if (query.unitId) { conditions.push(`a.unit_id = $${index++}`); values.push(query.unitId); }
  if (query.fromDate) { conditions.push(`a.created_at >= $${index++}`); values.push(query.fromDate); }
  if (query.toDate) { conditions.push(`a.created_at <= $${index++}`); values.push(query.toDate); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM rental_applications a JOIN properties p ON p.id = a.property_id ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT a.id, a.property_id AS "propertyId", a.unit_id AS "unitId",
           a.student_room_id AS "studentRoomId", a.student_bed_id AS "studentBedId",
           sr.room_number AS "studentRoomNumber", sb.label AS "studentBedLabel",
           a.user_id AS "userId",
           a.applicant_name AS "applicantName", a.applicant_email AS "applicantEmail",
           a.status, a.preferred_start_date AS "preferredStartDate", a.preferred_end_date AS "preferredEndDate",
           a.proposed_rent_amount AS "proposedRentAmount", a.tenancy_id AS "tenancyId",
           a.reviewed_by AS "reviewedBy", a.reviewed_at AS "reviewedAt", a.approved_by AS "approvedBy",
           a.approved_at AS "approvedAt", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
           p.title AS "propertyTitle", p.city, p.county, u.status AS "unitStatus"
      FROM rental_applications a
      JOIN properties p ON p.id = a.property_id
      LEFT JOIN units u ON u.id = a.unit_id
      LEFT JOIN student_rooms sr ON sr.id = a.student_room_id
      LEFT JOIN student_beds sb ON sb.id = a.student_bed_id
      ${where}
     ORDER BY a.created_at DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function applicationDetail(id: string) {
  const application = await pool.query(`
    SELECT a.*, p.title AS "propertyTitle", p.city, p.county, u.status AS "unitStatus",
           sr.room_number AS "studentRoomNumber", sb.label AS "studentBedLabel"
      FROM rental_applications a JOIN properties p ON p.id = a.property_id
      LEFT JOIN units u ON u.id = a.unit_id
      LEFT JOIN student_rooms sr ON sr.id = a.student_room_id
      LEFT JOIN student_beds sb ON sb.id = a.student_bed_id
     WHERE a.id = $1`, [id]);
  if (!application.rows[0]) throw new NotFoundError('Rental application');
  const [history, notes] = await Promise.all([
    pool.query(`SELECT id, action, previous_status AS "previousStatus", new_status AS "newStatus", changed_by AS "changedBy", change_reason AS "changeReason", metadata, created_at AS "createdAt" FROM rental_application_history WHERE application_id = $1 ORDER BY created_at ASC`, [id]),
    pool.query(`SELECT id, author_id AS "authorId", note, is_internal AS "isInternal", created_at AS "createdAt" FROM rental_application_notes WHERE application_id = $1 AND is_internal = FALSE ORDER BY created_at ASC`, [id]),
  ]);
  return { application: application.rows[0], history: history.rows, notes: notes.rows };
}

export async function tenancies(query: TenancyQuery) {
  const values: unknown[] = [];
  let index = 1;
  const conditions: string[] = [];
  if (query.search) {
    conditions.push(`(p.title ILIKE $${index} OR u.unit_number ILIKE $${index})`);
    values.push(`%${query.search}%`); index++;
  }
  if (query.status) { conditions.push(`t.status = $${index++}::tenancy_status`); values.push(query.status); }
  if (query.propertyId) { conditions.push(`t.property_id = $${index++}`); values.push(query.propertyId); }
  if (query.unitId) { conditions.push(`t.unit_id = $${index++}`); values.push(query.unitId); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await pool.query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM tenancies t JOIN properties p ON p.id = t.property_id JOIN units u ON u.id = t.unit_id ${where}`, values);
  values.push(query.limit, query.offset);
  const result = await pool.query(`
    SELECT t.id, t.property_id AS "propertyId", t.unit_id AS "unitId", t.status,
           t.start_date AS "startDate", t.end_date AS "endDate", t.rent_amount AS "rentAmount",
           t.managed_by_user_id AS "managedByUserId", t.managed_by_organisation_id AS "managedByOrganisationId",
           t.created_at AS "createdAt", t.updated_at AS "updatedAt",
           p.title AS "propertyTitle", p.city, p.county,
           u.unit_number AS "unitNumber", u.status AS "unitStatus"
      FROM tenancies t JOIN properties p ON p.id = t.property_id JOIN units u ON u.id = t.unit_id
      ${where}
     ORDER BY t.start_date DESC
     LIMIT $${index} OFFSET $${index + 1}`, [...values]);
  return { items: result.rows, total: Number(count.rows[0]?.count ?? 0), limit: query.limit, offset: query.offset };
}

export async function tenancyDetail(id: string) {
  const tenancy = await pool.query(`
    SELECT t.*, p.title AS "propertyTitle", p.city, p.county,
           u.unit_number AS "unitNumber", u.status AS "unitStatus"
      FROM tenancies t JOIN properties p ON p.id = t.property_id JOIN units u ON u.id = t.unit_id
     WHERE t.id = $1`, [id]);
  if (!tenancy.rows[0]) throw new NotFoundError('Tenancy');
  const [history, participants] = await Promise.all([
    pool.query(`SELECT id, action, previous_status AS "previousStatus", new_status AS "newStatus", changed_by AS "changedBy", change_reason AS "changeReason", created_at AS "createdAt" FROM tenancy_history WHERE tenancy_id = $1 ORDER BY created_at DESC`, [id]),
    pool.query(`SELECT id, user_id AS "userId", full_name AS "fullName", role, is_primary AS "isPrimary", status, joined_at AS "joinedAt", left_at AS "leftAt" FROM tenancy_participants WHERE tenancy_id = $1 ORDER BY is_primary DESC, joined_at ASC`, [id]),
  ]);
  return { tenancy: tenancy.rows[0], history: history.rows, participants: participants.rows };
}
