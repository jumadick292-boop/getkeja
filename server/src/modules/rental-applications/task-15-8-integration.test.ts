import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';
import { getManagerScope } from './rental-application.repository.js';

// Task 15.8 — Property-to-RMS integration.
//
// Proves the end-to-end operational path:
//   published listing -> enquiry/proposal -> acceptance -> approved application
//   -> idempotent tenancy conversion (RMS) -> tenant onboarding -> RMS visibility
// plus the guarantees that:
//   - advertised pricing never becomes contractual rent,
//   - no deposit is marked paid and no invoice is auto-created at conversion,
//   - a unit can never hold two active tenancies (DB + application guards),
//   - only owners / property_manager / letting_agent may approve (not caretakers),
//   - viewings are independent of tenancy creation,
//   - conversion is idempotent and audited.

const app = createApp({ nodeEnv: 'test' });
const ROUTE = '/api/v1/rental-applications';

let landlordToken = '';
let landlordUserId = '';
let seekerToken = '';
let seekerUserId = '';
let otherToken = '';
let otherUserId = '';
let caretakerToken = '';
let caretakerUserId = '';
let managerToken = '';
let managerUserId = '';
let agentToken = '';
let agentUserId = '';

let propertyId = '';
let unitId = '';
let listingId = '';
let studentRoomId = '';
let studentBedId = '';

async function registerAndLogin(role: string): Promise<{ id: string; token: string }> {
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: [role],
  });
  return { id: account.id, token: account.accessToken };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createProperty(): Promise<void> {
  const prop = await pool.query(
    `INSERT INTO properties (organisation_id, title, description, property_type, status, address, city, county, country, total_units, created_by, published_at)
     VALUES (NULL, 'RMS Tower', 'Integration test', 'apartment', 'published', '1 RMS Way', 'Nairobi', 'Nairobi', 'KE', 1, $1, NOW())
     RETURNING id`,
    [landlordUserId],
  );
  propertyId = prop.rows[0].id as string;
  await pool.query(
    `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, created_by)
     VALUES ($1, 'individual', $2, 100.00, 'active', $2)`,
    [propertyId, landlordUserId],
  );
  const unit = await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, bedrooms, bathrooms, rent_amount, deposit_amount, status, created_by)
     VALUES ($1, 'RMS-1', 'one_bedroom', 1, 1, 45000, 90000, 'vacant', $2)
     RETURNING id`,
    [propertyId, landlordUserId],
  );
  unitId = unit.rows[0].id as string;
  const listing = await pool.query(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, available_from, created_by, published_at)
     VALUES ($1, $2, 'Advertised 45k', 'Listing', 'published', 45000, 90000, '2026-12-01', $3, NOW())
     RETURNING id`,
    [propertyId, unitId, landlordUserId],
  );
  listingId = listing.rows[0].id as string;
}

async function createStudentBedListing(): Promise<string> {
  const inventory = await pool.query(
    `INSERT INTO property_inventory_units
       (property_id, rms_unit_id, category, label, status, created_by)
     VALUES ($1, $2, 'student', 'Room 1 Bed A', 'active', $3)
     RETURNING id`,
    [propertyId, unitId, landlordUserId],
  );
  const room = await pool.query(
    `INSERT INTO student_rooms
       (property_id, unit_id, inventory_unit_id, room_number, status, total_beds,
        available_beds, occupied_beds, reserved_beds, max_occupancy, created_by)
     VALUES ($1, $2, $3, 'Room 1', 'available', 1, 1, 0, 0, 1, $4)
     RETURNING id`,
    [propertyId, unitId, inventory.rows[0]!.id, landlordUserId],
  );
  studentRoomId = room.rows[0]!.id as string;
  const bed = await pool.query(
    `INSERT INTO student_beds
       (room_id, property_id, inventory_unit_id, label, status, created_by)
     VALUES ($1, $2, $3, 'Bed A', 'available', $4)
     RETURNING id`,
    [studentRoomId, propertyId, inventory.rows[0]!.id, landlordUserId],
  );
  studentBedId = bed.rows[0]!.id as string;
  const listing = await pool.query(
    `INSERT INTO property_listings
       (property_id, student_bed_id, title, description, status, rent_amount,
        deposit_amount, available_from, created_by, published_at)
     VALUES ($1, $2, 'Student Bed A', 'Student inventory listing', 'published',
        45000, 90000, '2026-12-01', $3, NOW())
     RETURNING id`,
    [propertyId, studentBedId, landlordUserId],
  );
  return listing.rows[0]!.id as string;
}

async function assignRole(userId: string, assignmentType: string): Promise<void> {
  await pool.query(
    `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, effective_from, assigned_by)
     VALUES ($1, $2, $3, 'active', NOW(), $4)`,
    [propertyId, assignmentType, userId, landlordUserId],
  );
}

async function cleanup(): Promise<void> {
  const userIds = [
    landlordUserId,
    seekerUserId,
    otherUserId,
    caretakerUserId,
    managerUserId,
    agentUserId,
  ].filter(Boolean);

  if (propertyId) {
    const applicationIds = await pool.query<{ id: string }>(
      `SELECT id FROM rental_applications WHERE property_id=$1`, [propertyId],
    );
    const proposalIds = await pool.query<{ id: string }>(
      `SELECT id FROM rental_proposals WHERE property_id=$1`, [propertyId],
    );
    const visitIds = await pool.query<{ id: string }>(
      `SELECT id FROM site_visits WHERE property_id=$1`, [propertyId],
    );
    const tenancyIds = await pool.query<{ id: string }>(
      `SELECT id FROM tenancies WHERE property_id=$1`, [propertyId],
    );
    const resourceIds = [
      propertyId,
      ...applicationIds.rows.map((row) => row.id),
      ...proposalIds.rows.map((row) => row.id),
      ...visitIds.rows.map((row) => row.id),
      ...tenancyIds.rows.map((row) => row.id),
    ];

    await pool.query('ALTER TABLE listing_moderation_reviews DISABLE TRIGGER trg_listing_moderation_immutable');
    try {
      if (userIds.length) {
        await pool.query(
          `DELETE FROM notification_delivery_attempts
            WHERE recipient_id IN (SELECT id FROM notification_recipients WHERE user_id = ANY($1::uuid[]))`,
          [userIds],
        );
        await pool.query(`DELETE FROM notification_recipients WHERE user_id = ANY($1::uuid[])`, [userIds]);
        await pool.query(`DELETE FROM notifications WHERE user_id = ANY($1::uuid[])`, [userIds]);
        await pool.query(
          `DELETE FROM notification_outbox
            WHERE recipient_user_ids && $1::uuid[] OR resource_id = ANY($2::uuid[])`,
          [userIds, resourceIds],
        );
      }
      await pool.query(`DELETE FROM rental_application_documents WHERE application_id = ANY($1::uuid[])`, [applicationIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM rental_application_notes WHERE application_id = ANY($1::uuid[])`, [applicationIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM rental_application_history WHERE application_id = ANY($1::uuid[])`, [applicationIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM rental_billing_schedules WHERE tenancy_id = ANY($1::uuid[])`, [tenancyIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM rental_proposal_status_history WHERE proposal_id = ANY($1::uuid[])`, [proposalIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM rental_proposal_versions WHERE proposal_id = ANY($1::uuid[])`, [proposalIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM rental_proposals WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM rental_applications WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM site_visit_history WHERE visit_id = ANY($1::uuid[])`, [visitIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM site_visits WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM rent_ledger_entries WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM payment_transactions WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE property_id=$1)`, [propertyId]);
      await pool.query(`DELETE FROM invoices WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM tenant_deposits WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM tenancy_participant_history WHERE tenancy_id = ANY($1::uuid[])`, [tenancyIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id = ANY($1::uuid[])`, [tenancyIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM tenants WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM unit_occupancy_history WHERE unit_id = $1`, [unitId]);
      await pool.query(`DELETE FROM tenancy_history WHERE tenancy_id = ANY($1::uuid[])`, [tenancyIds.rows.map((row) => row.id)]);
      await pool.query(`DELETE FROM tenancies WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM property_assignments WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM listing_moderation_reviews WHERE listing_id IN (SELECT id FROM property_listings WHERE property_id=$1)`, [propertyId]);
      await pool.query(`DELETE FROM property_listings WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM student_beds WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM student_rooms WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM property_inventory_units WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM units WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM property_ownerships WHERE property_id=$1`, [propertyId]);
      await pool.query(`DELETE FROM properties WHERE id=$1`, [propertyId]);
    } finally {
      await pool.query('ALTER TABLE listing_moderation_reviews ENABLE TRIGGER trg_listing_moderation_immutable');
    }
  }

  if (userIds.length) {
    await pool.query(`DELETE FROM refresh_tokens WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await pool.query(`DELETE FROM sessions WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await pool.query(`DELETE FROM mfa_methods WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await pool.query(`DELETE FROM user_login_identities WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await pool.query(`DELETE FROM role_assignments WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = ANY($1::uuid[])`, [userIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]);
  }

  landlordToken = '';
  landlordUserId = '';
  seekerToken = '';
  seekerUserId = '';
  otherToken = '';
  otherUserId = '';
  caretakerToken = '';
  caretakerUserId = '';
  managerToken = '';
  managerUserId = '';
  agentToken = '';
  agentUserId = '';
  propertyId = '';
  unitId = '';
  listingId = '';
  studentRoomId = '';
  studentBedId = '';
}

beforeEach(async () => {
  await cleanup();
  const landlord = await registerAndLogin('landlord');
  landlordUserId = landlord.id;
  landlordToken = landlord.token;
  const seeker = await registerAndLogin('house_seeker');
  seekerUserId = seeker.id;
  seekerToken = seeker.token;
  const other = await registerAndLogin('house_seeker');
  otherUserId = other.id;
  otherToken = other.token;
  const caretaker = await registerAndLogin('caretaker');
  caretakerUserId = caretaker.id;
  const manager = await registerAndLogin('property_manager');
  managerUserId = manager.id;
  managerToken = manager.token;
  const agent = await registerAndLogin('letting_agent');
  agentUserId = agent.id;
  agentToken = agent.token;
  await createProperty();
});

afterEach(async () => {
  await cleanup();
});

function submitBody(overrides: Record<string, unknown> = {}) {
  return {
    propertyId,
    unitId,
    listingId,
    preferredStartDate: '2026-12-01',
    preferredEndDate: '2027-12-01',
    proposedRentAmount: 45000,
    ...overrides,
  };
}

async function submitApplication(
  token: string,
  overrides: Record<string, unknown> = {},
): Promise<string> {
  const res = await request(app)
    .post(`${ROUTE}/applications`)
    .set(auth(token))
    .send(submitBody(overrides));
  expect(res.status).toBe(201);
  return res.body.id as string;
}

async function acceptProposalFor(
  applicationId: string,
  renterToken: string,
  renterUserId: string = seekerUserId,
): Promise<string> {
  const proposal = await request(app)
    .post('/api/v1/landlord/rental-proposals')
    .set(auth(landlordToken))
    .send({
      propertyId,
      unitId,
      prospectiveRenterId: renterUserId,
      rentalApplicationId: applicationId,
      type: 'new_tenancy',
      proposedRentAmount: 45000,
      proposedDepositAmount: 90000,
      proposedStartDate: '2026-12-01',
      expiresAt: '2026-12-31T23:59:59Z',
    });
  expect(proposal.status).toBe(201);
  const proposalId = proposal.body.id as string;
  await request(app)
    .post(`/api/v1/landlord/rental-proposals/${proposalId}/action`)
    .set(auth(landlordToken))
    .send({ action: 'send' });
  const accepted = await request(app)
    .post(`/api/v1/house-seeker/proposals/${proposalId}/respond`)
    .set(auth(renterToken))
    .send({ action: 'accept' });
  expect(accepted.status).toBe(200);
  return proposalId;
}

async function advanceToShortlist(applicationId: string): Promise<void> {
  const start = await request(app)
    .post(`${ROUTE}/applications/${applicationId}/transition`)
    .set(auth(landlordToken))
    .send({ action: 'start_review' });
  expect(start.status).toBe(200);
  const shortlist = await request(app)
    .post(`${ROUTE}/applications/${applicationId}/transition`)
    .set(auth(landlordToken))
    .send({ action: 'shortlist' });
  expect(shortlist.status).toBe(200);
}

async function approve(
  applicationId: string,
  actorToken: string,
  terms: Record<string, unknown> = {},
): Promise<request.Response> {
  // `approve` is only valid from under_review/shortlisted/negotiation/proposal_sent.
  // The owner (always a manager) advances the application to shortlisted first;
  // the actor under test then performs the approve itself.
  await advanceToShortlist(applicationId);
  return request(app)
    .post(`${ROUTE}/applications/${applicationId}/approve`)
    .set(auth(actorToken))
    .send({
      approvedRentAmount: 40000,
      approvedDepositAmount: 80000,
      approvedStartDate: '2026-12-01',
      approvedEndDate: '2027-12-01',
      ...terms,
    });
}

describe('Phase C/D — application to tenancy conversion', () => {
  it('retains the selected bed for the manager and converts that bed into its mapped RMS tenancy', async () => {
    const bedListingId = await createStudentBedListing();
    const id = await submitApplication(seekerToken, {
      listingId: bedListingId,
      unitId: null,
    });

    const managerView = await request(app)
      .get(`${ROUTE}/applications/${id}`)
      .set(auth(landlordToken));
    expect(managerView.status).toBe(200);
    expect(managerView.body.application.studentRoomId).toBe(studentRoomId);
    expect(managerView.body.application.studentBedId).toBe(studentBedId);
    const initialHistory = await pool.query(
      `SELECT metadata FROM rental_application_history
        WHERE application_id = $1 AND previous_status IS NULL`,
      [id],
    );
    expect(initialHistory.rows[0]!.metadata).toMatchObject({
      studentRoomId,
      studentBedId,
    });

    await acceptProposalFor(id, seekerToken);
    const approved = await approve(id, landlordToken);
    expect(approved.status).toBe(200);
    const tenancy = await pool.query(
      `SELECT unit_id, student_room_id, student_bed_id, rent_amount
         FROM tenancies WHERE id = $1`,
      [approved.body.onboarding.tenancyId],
    );
    expect(tenancy.rows[0]).toMatchObject({
      unit_id: unitId,
      student_room_id: studentRoomId,
      student_bed_id: studentBedId,
      rent_amount: '40000.00',
    });
    const inventory = await pool.query(
      `SELECT b.status AS bed_status, b.occupant_ref,
              r.status AS room_status, r.available_beds, r.occupied_beds,
              u.status AS unit_status
         FROM student_beds b
         JOIN student_rooms r ON r.id = b.room_id
         JOIN units u ON u.id = $2
        WHERE b.id = $1`,
      [studentBedId, unitId],
    );
    expect(inventory.rows[0]).toMatchObject({
      bed_status: 'occupied',
      occupant_ref: approved.body.onboarding.tenancyId,
      room_status: 'occupied',
      available_beds: 0,
      occupied_beds: 1,
      unit_status: 'occupied',
    });
    const schedule = await pool.query(
      `SELECT tenancy_id, unit_id, tenant_id, rent_amount
         FROM rental_billing_schedules
        WHERE tenancy_id = $1 AND status = 'active'`,
      [approved.body.onboarding.tenancyId],
    );
    expect(schedule.rows).toHaveLength(1);
    expect(schedule.rows[0]).toMatchObject({
      tenancy_id: approved.body.onboarding.tenancyId,
      unit_id: unitId,
      rent_amount: '40000.00',
    });
  });

  it('serializes competing approvals for the same selected bed', async () => {
    const bedListingId = await createStudentBedListing();
    const idA = await submitApplication(seekerToken, { listingId: bedListingId, unitId: null });
    const idB = await submitApplication(otherToken, { listingId: bedListingId, unitId: null });
    await acceptProposalFor(idA, seekerToken, seekerUserId);
    await acceptProposalFor(idB, otherToken, otherUserId);

    const results = await Promise.all([
      approve(idA, landlordToken),
      approve(idB, landlordToken),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    const occupied = await pool.query(
      `SELECT count(*)::int AS count FROM student_beds
        WHERE id = $1 AND status = 'occupied'`,
      [studentBedId],
    );
    const tenancies = await pool.query(
      `SELECT count(*)::int AS count FROM tenancies
        WHERE unit_id = $1 AND status = 'active'`,
      [unitId],
    );
    expect(occupied.rows[0]!.count).toBe(1);
    expect(tenancies.rows[0]!.count).toBe(1);
  });

  it('releases bed and RMS occupancy on tenancy termination', async () => {
    const bedListingId = await createStudentBedListing();
    const id = await submitApplication(seekerToken, { listingId: bedListingId, unitId: null });
    await acceptProposalFor(id, seekerToken);
    const approved = await approve(id, landlordToken);
    const tenancyId = approved.body.onboarding.tenancyId as string;

    await pool.query(
      `UPDATE tenancies SET status = 'terminated', terminated_at = NOW(),
         terminated_by = $2, termination_reason = 'Integration test'
       WHERE id = $1`,
      [tenancyId, landlordUserId],
    );
    const released = await pool.query(
      `SELECT b.status AS bed_status, b.occupant_ref, r.status AS room_status,
              r.available_beds, r.occupied_beds, u.status AS unit_status,
              piu.availability_status
         FROM student_beds b
         JOIN student_rooms r ON r.id = b.room_id
         JOIN property_inventory_units piu ON piu.id = b.inventory_unit_id
         JOIN units u ON u.id = $2
        WHERE b.id = $1`,
      [studentBedId, unitId],
    );
    expect(released.rows[0]).toMatchObject({
      bed_status: 'available',
      occupant_ref: null,
      room_status: 'available',
      available_beds: 1,
      occupied_beds: 0,
      unit_status: 'vacant',
      availability_status: 'available',
    });
  });

  it('rolls back approval, tenancy and inventory occupancy if rent schedule creation fails', async () => {
    const bedListingId = await createStudentBedListing();
    const id = await submitApplication(seekerToken, { listingId: bedListingId, unitId: null });
    await acceptProposalFor(id, seekerToken);
    await pool.query(`
      CREATE FUNCTION fail_student_schedule_test() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'intentional schedule failure'; END;
      $$ LANGUAGE plpgsql
    `);
    await pool.query(`
      CREATE TRIGGER fail_student_schedule_test
      BEFORE INSERT ON rental_billing_schedules
      FOR EACH ROW EXECUTE FUNCTION fail_student_schedule_test()
    `);
    try {
      const failed = await approve(id, landlordToken);
      expect(failed.status).toBe(500);
      const state = await pool.query(
        `SELECT a.status AS application_status, a.tenancy_id,
                b.status AS bed_status, b.occupant_ref,
                r.available_beds, r.occupied_beds, u.status AS unit_status
           FROM rental_applications a
           JOIN student_beds b ON b.id = a.student_bed_id
           JOIN student_rooms r ON r.id = b.room_id
           JOIN units u ON u.id = a.unit_id
          WHERE a.id = $1`,
        [id],
      );
      expect(state.rows[0]).toMatchObject({
        application_status: 'shortlisted',
        tenancy_id: null,
        bed_status: 'available',
        occupant_ref: null,
        available_beds: 1,
        occupied_beds: 0,
        unit_status: 'vacant',
      });
    } finally {
      await pool.query('DROP TRIGGER IF EXISTS fail_student_schedule_test ON rental_billing_schedules');
      await pool.query('DROP FUNCTION IF EXISTS fail_student_schedule_test()');
    }
  });

  it('submitting an application never creates a tenancy or tenant', async () => {
    const id = await submitApplication(seekerToken);
    const tenancies = await pool.query(`SELECT id FROM tenancies WHERE property_id = $1`, [propertyId]);
    const tenants = await pool.query(`SELECT id FROM tenants WHERE property_id = $1`, [propertyId]);
    expect(tenancies.rows.length).toBe(0);
    expect(tenants.rows.length).toBe(0);
    const detail = await request(app).get(`${ROUTE}/applications/${id}`).set(auth(seekerToken));
    expect(detail.body.application.tenancyId).toBeFalsy();
  });

  it('accepting a proposal alone does not create a tenancy', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const tenancies = await pool.query(`SELECT id FROM tenancies WHERE property_id = $1`, [propertyId]);
    expect(tenancies.rows.length).toBe(0);
  });

  it('approval without an accepted proposal is rejected and creates no tenancy', async () => {
    const id = await submitApplication(seekerToken);
    const res = await approve(id, landlordToken);
    expect(res.status).toBe(409);
    const tenancies = await pool.query(`SELECT id FROM tenancies WHERE property_id = $1`, [propertyId]);
    expect(tenancies.rows.length).toBe(0);
  });

  it('approval with an accepted proposal creates an active RMS tenancy + tenant', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    expect(res.status).toBe(200);
    expect(res.body.onboarding.tenancyId).toBeTruthy();

    const tenancy = await pool.query(
      `SELECT status, unit_id FROM tenancies WHERE id = $1`,
      [res.body.onboarding.tenancyId],
    );
    expect(tenancy.rows[0].status).toBe('active');
    expect(tenancy.rows[0].unit_id).toBe(unitId);

    const tenant = await pool.query(`SELECT user_id, tenancy_id FROM tenants WHERE tenancy_id = $1`, [
      res.body.onboarding.tenancyId,
    ]);
    expect(tenant.rows.length).toBe(1);
    expect(tenant.rows[0].user_id).toBe(seekerUserId);
  });

  it('links the application to the created tenancy', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const app = await pool.query(`SELECT tenancy_id FROM rental_applications WHERE id = $1`, [id]);
    expect(app.rows[0].tenancy_id).toBe(res.body.onboarding.tenancyId);
  });

  it('marks the unit occupied only at conversion', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const before = await pool.query(`SELECT status FROM units WHERE id = $1`, [unitId]);
    expect(before.rows[0].status).toBe('vacant');
    await approve(id, landlordToken);
    const after = await pool.query(`SELECT status FROM units WHERE id = $1`, [unitId]);
    expect(after.rows[0].status).toBe('occupied');
  });

  it('withdraws the published listing for the unit at conversion', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    await approve(id, landlordToken);
    const listing = await pool.query(`SELECT status FROM property_listings WHERE id = $1`, [listingId]);
    expect(listing.rows[0].status).toBe('withdrawn');
  });

  it('seeds the primary tenant participant for RMS access', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const p = await pool.query(
      `SELECT role, is_primary FROM tenancy_participants WHERE tenancy_id = $1 AND user_id = $2`,
      [res.body.onboarding.tenancyId, seekerUserId],
    );
    expect(p.rows.length).toBe(1);
    expect(p.rows[0].is_primary).toBe(true);
  });

  it('records a tenancy_history audit row on creation', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const hist = await pool.query(
      `SELECT action, new_status FROM tenancy_history WHERE tenancy_id = $1`,
      [res.body.onboarding.tenancyId],
    );
    expect(hist.rows.some((r) => r.action === 'created' && r.new_status === 'active')).toBe(true);
  });
});

describe('Phase H — advertised price vs contractual terms', () => {
  it('contractual rent comes from approved terms, not the advertised listing rent', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken, { approvedRentAmount: 40000 });
    const tenancy = await pool.query(`SELECT rent_amount FROM tenancies WHERE id = $1`, [
      res.body.onboarding.tenancyId,
    ]);
    expect(Number(tenancy.rows[0].rent_amount)).toBe(40000);
    const listing = await pool.query(`SELECT rent_amount FROM property_listings WHERE id = $1`, [listingId]);
    expect(Number(listing.rows[0].rent_amount)).toBe(45000);
  });

  it('does not mark the deposit paid at conversion', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const tenancy = await pool.query(`SELECT deposit_paid, deposit_amount FROM tenancies WHERE id = $1`, [
      res.body.onboarding.tenancyId,
    ]);
    expect(tenancy.rows[0].deposit_paid).toBe(false);
    expect(Number(tenancy.rows[0].deposit_amount)).toBe(80000);
    const obligation = await pool.query(
      `SELECT expected_amount, received_amount, outstanding_amount, status
         FROM tenant_deposits WHERE tenancy_id = $1`,
      [res.body.onboarding.tenancyId],
    );
    expect(obligation.rows).toHaveLength(1);
    expect(Number(obligation.rows[0].expected_amount)).toBe(80000);
    expect(Number(obligation.rows[0].received_amount)).toBe(0);
    expect(Number(obligation.rows[0].outstanding_amount)).toBe(80000);
    expect(obligation.rows[0].status).toBe('expected');
  });

  it('does not auto-create any invoice at conversion', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const invoices = await pool.query(`SELECT id FROM invoices WHERE tenancy_id = $1`, [
      res.body.onboarding.tenancyId,
    ]);
    expect(invoices.rows.length).toBe(0);
  });
});

describe('Phase D — idempotency and concurrency safety', () => {
  it('retrying onboarding returns the same tenancy (idempotent)', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const first = await approve(id, landlordToken);
    const retry = await request(app).post(`${ROUTE}/applications/${id}/onboard`).set(auth(landlordToken));
    expect(retry.status).toBe(200);
    expect(retry.body.onboarding.tenancyId).toBe(first.body.onboarding.tenancyId);
    expect(retry.body.onboarding.alreadyOnboarded).toBe(true);
    const count = await pool.query(`SELECT COUNT(*)::int AS c FROM tenancies WHERE unit_id = $1`, [unitId]);
    expect(count.rows[0].c).toBe(1);
  });

  it('the database rejects a second active tenancy on the same unit', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    await approve(id, landlordToken);
    await expect(
      pool.query(
        `INSERT INTO tenancies (property_id, unit_id, status, start_date, rent_amount, created_by)
         VALUES ($1, $2, 'active', '2026-12-01', 40000, $3)`,
        [propertyId, unitId, landlordUserId],
      ),
    ).rejects.toThrow();
  });

  it('a competing approved application on an occupied unit is rejected', async () => {
    // Both seekers apply while the unit is still vacant.
    const idA = await submitApplication(seekerToken);
    const idB = await submitApplication(otherToken);
    await acceptProposalFor(idA, seekerToken, seekerUserId);
    await acceptProposalFor(idB, otherToken, otherUserId);

    // A converts first and occupies the unit.
    const resA = await approve(idA, landlordToken);
    expect(resA.status).toBe(200);

    // B can no longer convert into the now-occupied unit.
    const resB = await approve(idB, landlordToken);
    expect(resB.status).toBe(409);
  });

  it('creates the billing schedule exactly once', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const schedules = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1 AND status = 'active'`,
      [res.body.onboarding.tenancyId],
    );
    expect(schedules.rows.length).toBe(1);
  });

  it('a non-approved (withdrawn) application cannot be onboarded', async () => {
    const id = await submitApplication(seekerToken);
    await pool.query(`UPDATE rental_applications SET status = 'withdrawn' WHERE id = $1`, [id]);
    const res = await request(app).post(`${ROUTE}/applications/${id}/onboard`).set(auth(landlordToken));
    expect(res.status).toBe(409);
    const tenancies = await pool.query(`SELECT id FROM tenancies WHERE property_id = $1`, [propertyId]);
    expect(tenancies.rows.length).toBe(0);
  });
});

describe('Phase E — RMS visibility after onboarding', () => {
  it('the created tenancy is discoverable from the tenant record as active', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const row = await pool.query(
      `SELECT t.status AS tenancy_status, tn.user_id
         FROM tenants tn
         JOIN tenancies t ON t.id = tn.tenancy_id
        WHERE tn.tenancy_id = $1`,
      [res.body.onboarding.tenancyId],
    );
    expect(row.rows.length).toBe(1);
    expect(row.rows[0].tenancy_status).toBe('active');
    expect(row.rows[0].user_id).toBe(seekerUserId);
  });
});

describe('Phase F — delegated role scoping', () => {
  it('a letting_agent assignment may approve and onboard', async () => {
    await assignRole(agentUserId, 'letting_agent');
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, agentToken);
    expect(res.status).toBe(200);
    expect(res.body.onboarding.tenancyId).toBeTruthy();
  });

  it('a property_manager assignment may approve and onboard', async () => {
    await assignRole(managerUserId, 'property_manager');
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, managerToken);
    expect(res.status).toBe(200);
    expect(res.body.onboarding.tenancyId).toBeTruthy();
  });

  it('a caretaker assignment does NOT grant application-approval authority', async () => {
    await assignRole(caretakerUserId, 'caretaker');
    const scope = await getManagerScope(pool, caretakerUserId, {
      propertyId,
      userId: seekerUserId,
    } as never);
    expect(scope.assignmentTypes).toContain('caretaker');
    expect(scope.isManager).toBe(false);
  });

  it('an unrelated house seeker may NOT approve an application', async () => {
    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, otherToken);
    expect(res.status).toBe(403);
  });
});

describe('Phase B/G — inventory mapping and viewings', () => {
  it('an inventory unit links to the same RMS unit used by the tenancy', async () => {
    const inv = await pool.query(
      `INSERT INTO property_inventory_units (property_id, category, label, rms_unit_id, status, created_by)
       VALUES ($1, 'residential', 'RMS-1', $2, 'active', $3)
       RETURNING id, rms_unit_id`,
      [propertyId, unitId, landlordUserId],
    );
    expect(inv.rows[0].rms_unit_id).toBe(unitId);

    const id = await submitApplication(seekerToken);
    await acceptProposalFor(id, seekerToken);
    const res = await approve(id, landlordToken);
    const tenancy = await pool.query(`SELECT unit_id FROM tenancies WHERE id = $1`, [
      res.body.onboarding.tenancyId,
    ]);
    expect(tenancy.rows[0].unit_id).toBe(inv.rows[0].rms_unit_id);
  });

  it('a viewing can be scheduled, assigned and completed independently of tenancy', async () => {
    const visit = await pool.query(
      `INSERT INTO site_visits (property_id, unit_id, user_id, visitor_name, visitor_phone, scheduled_at, status, hosted_by_user_id, created_by)
       VALUES ($1, $2, $3, 'Walk-in', '+254700000000', NOW() + interval '1 day', 'scheduled', $4, $4)
       RETURNING id`,
      [propertyId, unitId, seekerUserId, agentUserId],
    );
    const visitId = visit.rows[0].id as string;
    await pool.query(`UPDATE site_visits SET status = 'confirmed', hosted_by_user_id = $2 WHERE id = $1`, [
      visitId,
      agentUserId,
    ]);
    await pool.query(`UPDATE site_visits SET status = 'completed', outcome = 'application_submitted' WHERE id = $1`, [
      visitId,
    ]);
    const final = await pool.query(`SELECT status, outcome, hosted_by_user_id FROM site_visits WHERE id = $1`, [
      visitId,
    ]);
    expect(final.rows[0].status).toBe('completed');
    expect(final.rows[0].outcome).toBe('application_submitted');
    // No tenancy was created by the viewing.
    const tenancies = await pool.query(`SELECT id FROM tenancies WHERE property_id = $1`, [propertyId]);
    expect(tenancies.rows.length).toBe(0);
  });
});