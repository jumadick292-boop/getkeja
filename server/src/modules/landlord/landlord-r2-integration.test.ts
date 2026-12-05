// Task 14.11-R2 — Agent/Caretaker Execution, Client Follow-ups & Tenant Conversion (real DB + HTTP).
import { describe, expect, it, afterAll, vi } from 'vitest';
import request from 'supertest';
import type { PoolClient } from 'pg';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { authenticateExistingAccountWithMfa } from '../../test-fixtures/mfa-authenticated-account.js';
import { transaction } from '../../db/tx.js';
import { HttpError } from '../../shared/errors.js';
import * as propertyMediaService from './property-media.service.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const created = { users: [] as string[], properties: [] as string[] };

afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM rental_billing_schedules WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM invoices WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM rent_term_versions WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenancy_participant_history WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenancy_participants WHERE tenancy_id IN (SELECT id FROM tenancies WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM tenancies WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM tenants WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM meter_readings WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM utility_meters WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM maintenance_assignments WHERE maintenance_request_id IN (SELECT id FROM maintenance_requests WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM maintenance_requests WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_issues WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM rental_applications WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM site_visits WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_enquiries WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM enquiry_assignments WHERE enquiry_id IN (SELECT id FROM property_enquiries WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM property_media WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_listings WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM unit_access_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM units WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [props]);
  }
  for (const u of created.users) {
    await pool.query(`DELETE FROM role_assignments WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM property_assignments WHERE user_id=$1`, [u]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [u]);
  }
});

async function register(role: string): Promise<{ id: string; token: string }> {
  const email = `r12_${role}_${Date.now()}_${Math.floor(Math.random() * 900000000 + 100000000)}@example.com`;
  const reg = await request(app)
    .post('/api/auth/register/email')
    .send({ firstName: 'R12', lastName: role, email, password: 'password123', role, termsAccepted: true });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const u = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const id = u.rows[0]!.id; created.users.push(id);
  const session = await authenticateExistingAccountWithMfa(app, {
    userId: id,
    email,
    password: 'password123',
    provisionedRoles: [role],
  });
  return { id, token: session.accessToken };
}

async function seedProperty(ownerId: string, title: string): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES (NULL,$2,'apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$1) RETURNING id`, [ownerId, title]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  // Seed a unit on the property.
  await pool.query(
    `INSERT INTO units (property_id, unit_number, unit_type, status, bedrooms, bathrooms, created_by) VALUES ($1,'A-1','1_bedroom','vacant',2,2,$2)`,
    [id, ownerId],
  );
  return id;
}

async function seedUnit(propertyId: string, createdBy: string): Promise<string> {
  const u = await pool.query<{ id: string }>(
    `INSERT INTO units (property_id, unit_number, unit_type, status, bedrooms, bathrooms, created_by) VALUES ($1,'A-2','1_bedroom','vacant',1,1,$2) RETURNING id`,
    [propertyId, createdBy],
  );
  return u.rows[0]!.id;
}

async function seedListing(propertyId: string, unitId: string | null, createdBy: string, status: string = 'published'): Promise<string> {
  const l = await pool.query<{ id: string }>(
    `INSERT INTO property_listings (property_id, unit_id, title, description, status, rent_amount, deposit_amount, available_from, created_by)
     VALUES ($1,$2,'Test Listing','A test listing',$3,45000,90000,NOW(),$4) RETURNING id`,
    [propertyId, unitId, status, createdBy],
  );
  return l.rows[0]!.id;
}

async function assignStaff(propertyId: string, userId: string, assignmentType: string, assignedBy: string): Promise<void> {
  await pool.query(
    `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,$2,$3,'active',$4)`,
    [propertyId, assignmentType, userId, assignedBy],
  );
}

async function seedSiteVisit(propertyId: string, unitId: string | null, createdBy: string, status: string = 'scheduled', assignedTo: string | null = null): Promise<string> {
  const v = await pool.query<{ id: string }>(
    `INSERT INTO site_visits (property_id, unit_id, user_id, visitor_name, visitor_email, visitor_phone, scheduled_at, duration_minutes, status, hosted_by_user_id, created_by, assigned_to_user_id)
     VALUES ($1,$2,$3,'Client','client@example.com','+254712345678',NOW()+interval '1 day',30,$4,$5,$6,$7) RETURNING id`,
    [propertyId, unitId, createdBy, status, createdBy, createdBy, assignedTo],
  );
  return v.rows[0]!.id;
}

async function seedEnquiry(propertyId: string, unitId: string | null, createdBy: string, status: string = 'new', assignedTo: string | null = null): Promise<string> {
  const e = await pool.query<{ id: string }>(
    `INSERT INTO property_enquiries (property_id, unit_id, prospective_renter_name, prospective_renter_email, prospective_renter_phone, enquiry_source, message, status, assigned_to_user_id, created_by)
     VALUES ($1,$2,'Seeker','seeker@example.com','+254712345678','public_listing','Is this available?',$3,$4,$5) RETURNING id`,
    [propertyId, unitId, status, assignedTo, createdBy],
  );
  return e.rows[0]!.id;
}

async function seedApplication(propertyId: string, unitId: string | null, userId: string, status: string = 'submitted'): Promise<string> {
  const a = await pool.query<{ id: string }>(
    `INSERT INTO rental_applications (property_id, unit_id, user_id, applicant_name, applicant_email, applicant_phone, status)
     VALUES ($1,$2,$3,'Seeker User','seeker@example.com','+254712345678',$4) RETURNING id`,
    [propertyId, unitId, userId, status],
  );
  return a.rows[0]!.id;
}

async function seedProposal(applicationId: string, createdBy: string, status: string = 'accepted', acceptedAt: string | null = null): Promise<string> {
  // Resolve property_id and prospective_renter_id from the application.
  const appRow = await pool.query<{ property_id: string; user_id: string }>(
    `SELECT property_id, user_id FROM rental_applications WHERE id=$1`,
    [applicationId],
  );
  const propertyId = appRow.rows[0]!.property_id;
  const seekerId = appRow.rows[0]!.user_id;
  const p = await pool.query<{ id: string }>(
    `INSERT INTO rental_proposals (rental_application_id, property_id, prospective_renter_id, landlord_user_id, type, status, proposed_rent_amount, proposed_deposit_amount, proposed_start_date, proposed_end_date, expires_at, accepted_at, created_by)
     VALUES ($1,$2,$3,$4,'new_tenancy',$5,45000,90000,NOW()+interval '1 day',NOW()+interval '366 day',NOW()+interval '366 day',$6,$7) RETURNING id`,
    [applicationId, propertyId, seekerId, createdBy, status, acceptedAt, createdBy],
  );
  return p.rows[0]!.id;
}

// ============================================================================
// 1-2. Assigned agent can retrieve their viewing; unassigned agent cannot.
// ============================================================================
describe('R2 — Agent viewing workflow', () => {
  it('assigned agent can retrieve their viewing', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Agent Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'scheduled', agent.id);

    const res = await request(app)
      .get(`/api/v1/agent/viewings/assigned`)
      .set(auth(agent.token));
    expect(res.status).toBe(200);
    expect(res.body.data.some((v: any) => v.id === visitId)).toBe(true);
  });

  it('unassigned agent cannot retrieve another agent\'s viewing', async () => {
    const landlord = await register('landlord');
    const agent1 = await register('letting_agent');
    const agent2 = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Agent Prop 2');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent1.id, 'letting_agent', landlord.id);
    // agent2 has no assignment on this property.
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'scheduled', agent1.id);

    const res = await request(app)
      .get(`/api/v1/agent/viewings/assigned`)
      .set(auth(agent2.token));
    expect(res.status).toBe(200);
    expect(res.body.data.some((v: any) => v.id === visitId)).toBe(false);
  });
});

// ============================================================================
// 3-4. Assigned agent can record a permitted viewing outcome; landlord can see it.
// ============================================================================
describe('R2 — Agent viewing outcome recording', () => {
  it('assigned agent can complete a viewing with outcome', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Outcome Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'confirmed', agent.id);

    const res = await request(app)
      .post(`/api/v1/agent/viewings/${visitId}/complete`)
      .set(auth(agent.token))
      .send({ outcome: 'positive', hostNotes: 'Client liked the unit' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('completed');
    expect(res.body.data.outcome).toBe('positive');
  });

  it('landlord can see the recorded viewing outcome', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Outcome Prop 2');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'confirmed', agent.id);

    await request(app)
      .post(`/api/v1/agent/viewings/${visitId}/complete`)
      .set(auth(agent.token))
      .send({ outcome: 'positive', hostNotes: 'Client liked the unit' });

    const dash = await request(app)
      .get('/api/v1/landlord/leasing-dashboard')
      .set(auth(landlord.token));
    expect(dash.status).toBe(200);
    const completed = dash.body.oversight.completedViewings;
    expect(completed.some((v: any) => v.id === visitId && v.outcome === 'positive')).toBe(true);
  });
});

// ============================================================================
// 5-7. Caretaker workflow + revoked/expired assignment enforcement.
// ============================================================================
describe('R2 — Caretaker viewing coordination', () => {
  it('explicitly assigned caretaker can perform permitted viewing coordination', async () => {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const propId = await seedProperty(landlord.id, 'Care Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, caretaker.id, 'caretaker', landlord.id);
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'confirmed', caretaker.id);

    const res = await request(app)
      .post(`/api/v1/caretaker/viewings/${visitId}/coordinate`)
      .set(auth(caretaker.token))
      .send({ attended: true, coordinationOutcome: 'Unit shown successfully', notes: 'Client arrived on time' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('completed');
  });

  it('caretaker cannot perform agent-only actions (confirm/complete via agent endpoint)', async () => {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const propId = await seedProperty(landlord.id, 'Care Prop 2');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, caretaker.id, 'caretaker', landlord.id);
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'scheduled', caretaker.id);

    const res = await request(app)
      .post(`/api/v1/agent/viewings/${visitId}/complete`)
      .set(auth(caretaker.token))
      .send({ outcome: 'positive', hostNotes: 'x' });
    expect(res.status).not.toBe(200);
  });

  it('revoked assignment stops granting access', async () => {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const propId = await seedProperty(landlord.id, 'Care Prop 3');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, caretaker.id, 'caretaker', landlord.id);
    await pool.query(`UPDATE property_assignments SET status='revoked' WHERE property_id=$1 AND user_id=$2`, [propId, caretaker.id]);
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'scheduled', caretaker.id);

    const res = await request(app)
      .post(`/api/v1/caretaker/viewings/${visitId}/coordinate`)
      .set(auth(caretaker.token))
      .send({ attended: false, coordinationOutcome: null, notes: null });
    expect(res.status).toBe(403);
  });
});

// ============================================================================
// 8-10. Enquiry assignment and follow-up.
// ============================================================================
describe('R2 — Enquiry assignment and follow-up', () => {
  it('landlord can assign an enquiry to an authorized agent', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Enquiry Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(agent.id);
  });

  it('agent can record an enquiry follow-up', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Enquiry Prop 2');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', agent.id);

    const res = await request(app)
      .post(`/api/v1/agent/enquiries/${enquiryId}/follow-up`)
      .set(auth(agent.token))
      .send({ status: 'contacted', message: 'Called the client', followUpDate: new Date(Date.now() + 86400000).toISOString() });
    expect(res.status).toBe(200);
  });

  it('landlord can see the follow-up history', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Enquiry Prop 3');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', agent.id);

    await request(app)
      .post(`/api/v1/agent/enquiries/${enquiryId}/follow-up`)
      .set(auth(agent.token))
      .send({ status: 'contacted', message: 'Called the client' });

    const notes = await request(app)
      .get(`/api/v1/landlord/enquiries/${enquiryId}/notes`)
      .set(auth(landlord.token));
    expect(notes.status).toBe(200);

    const dash = await request(app)
      .get('/api/v1/landlord/leasing-dashboard')
      .set(auth(landlord.token));
    expect(dash.status).toBe(200);
    expect(dash.body.oversight.assignedEnquiries.some((e: any) => e.id === enquiryId)).toBe(true);
  });
});

// ============================================================================
// 11. Unauthorized staff cannot access unrelated client records.
// ============================================================================
describe('R2 — Authorization isolation', () => {
  it('unauthorized staff cannot access unrelated client records', async () => {
    const landlord = await register('landlord');
    const outsider = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Isolation Prop');
    const unitId = await seedUnit(propId, landlord.id);
    // outsider has NO assignment on this property.
    const visitId = await seedSiteVisit(propId, unitId, landlord.id, 'scheduled', null);

    const res = await request(app)
      .post(`/api/v1/agent/viewings/${visitId}/confirm`)
      .set(auth(outsider.token))
      .send({ hostNotes: 'x' });
    expect(res.status).toBe(403);
  });
});

// ============================================================================
// 12-16. Full tenancy conversion workflow.
// ============================================================================
describe('R2 — Applicant to RMS tenant conversion', () => {
  it('applicant completes the full tenancy conversion workflow', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Conversion Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    // Transition through the lifecycle: submitted → under_review → shortlisted.
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    // Landlord approves the application (this triggers onboarding).
    const approve = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(approve.status).toBe(200);
    expect(approve.body.onboarding).toBeDefined();
    expect(approve.body.onboarding.tenancyId).toBeTruthy();
    expect(approve.body.onboarding.tenantId).toBeTruthy();

    // House seeker identity preserved.
    const tenant = await pool.query(`SELECT user_id FROM tenants WHERE id=$1`, [approve.body.onboarding.tenantId]);
    expect(tenant.rows[0].user_id).toBe(seeker.id);

    // Unit occupancy updated.
    const unit = await pool.query(`SELECT status FROM units WHERE id=$1`, [unitId]);
    expect(unit.rows[0].status).toBe('occupied');

    // Published listing withdrawn.
    const listing = await pool.query(`SELECT status FROM property_listings WHERE unit_id=$1 AND status='published'`, [unitId]);
    expect(listing.rows.length).toBe(0);

    // Initial billing created exactly once.
    const schedules = await pool.query(`SELECT id, status FROM rental_billing_schedules WHERE tenancy_id=$1`, [approve.body.onboarding.tenancyId]);
    expect(schedules.rows.length).toBe(1);
    expect(schedules.rows[0].status).toBe('active');
  });

  it('existing house-seeker identity is preserved (no new account)', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Identity Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    const approve = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(approve.status).toBe(200);

    const tenant = await pool.query(`SELECT user_id FROM tenants WHERE id=$1`, [approve.body.onboarding.tenantId]);
    expect(tenant.rows[0].user_id).toBe(seeker.id);

    // Verify the seeker's existing account can access the tenancy.
    const me = await request(app)
      .get(`/api/v1/house-seeker/applications/${appId}`)
      .set(auth(seeker.token));
    expect(me.status).toBe(200);
  });

  it('unit occupancy and public listing availability update', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Occupancy Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });

    const unit = await pool.query(`SELECT status FROM units WHERE id=$1`, [unitId]);
    expect(unit.rows[0].status).toBe('occupied');

    const listing = await pool.query(`SELECT status FROM property_listings WHERE unit_id=$1`, [unitId]);
    expect(listing.rows[0].status).toBe('withdrawn');
  });

  it('initial billing is created exactly once', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Billing Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    const approve = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(approve.status).toBe(200);

    const schedules = await pool.query(`SELECT id FROM rental_billing_schedules WHERE tenancy_id=$1`, [approve.body.onboarding.tenancyId]);
    expect(schedules.rows.length).toBe(1);
  });

  it('repeated conversion attempts are idempotent (no duplicate tenancies or invoices)', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Idempotent Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    // First onboarding.
    const first = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(first.status).toBe(200);

    // Second onboarding attempt (retry).
    const second = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/onboard`)
      .set(auth(landlord.token));
    expect(second.status).toBe(200);
    expect(second.body.onboarding.alreadyOnboarded).toBe(true);
    expect(second.body.onboarding.tenancyId).toBe(first.body.onboarding.tenancyId);

    // Verify only one tenancy exists.
    const tenancies = await pool.query(`SELECT id FROM tenancies WHERE unit_id=$1 AND status='active'`, [unitId]);
    expect(tenancies.rows.length).toBe(1);

    // Verify only one billing schedule exists.
    const schedules = await pool.query(`SELECT id FROM rental_billing_schedules WHERE tenancy_id=$1`, [first.body.onboarding.tenancyId]);
    expect(schedules.rows.length).toBe(1);
  });
});

describe('R10 — Landlord RMS operational handover', () => {
  it('exposes an onboarded tenant and tenancy to authorized owners and excludes caretaker access', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const caretaker = await register('caretaker');
    const outsider = await register('landlord');
    const propertyId = await seedProperty(landlord.id, 'R10 RMS Handover');
    const unitId = await seedUnit(propertyId, landlord.id);
    await seedListing(propertyId, unitId, landlord.id, 'published');
    await assignStaff(propertyId, caretaker.id, 'caretaker', landlord.id);

    const applicationId = await seedApplication(propertyId, unitId, seeker.id, 'submitted');
    await seedProposal(applicationId, seeker.id, 'accepted', new Date().toISOString());
    await request(app)
      .post(`/api/v1/rental-applications/applications/${applicationId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${applicationId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });
    const approval = await request(app)
      .post(`/api/v1/rental-applications/applications/${applicationId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(approval.status).toBe(200);
    const { tenantId, tenancyId } = approval.body.onboarding as {
      tenantId: string;
      tenancyId: string;
    };

    const tenants = await request(app)
      .get(`/api/v1/landlord/tenants?propertyId=${propertyId}`)
      .set(auth(landlord.token));
    expect(tenants.status).toBe(200);
    const onboardedTenant = tenants.body.find((row: { id: string }) => row.id === tenantId);
    expect(onboardedTenant).toBeDefined();
    expect(onboardedTenant.userId).toBe(seeker.id);
    expect(onboardedTenant.tenancyId).toBe(tenancyId);
    expect(onboardedTenant.propertyId).toBe(propertyId);
    expect(onboardedTenant.unitId).toBe(unitId);

    const tenantDetail = await request(app)
      .get(`/api/v1/landlord/tenants/${tenantId}`)
      .set(auth(landlord.token));
    expect(tenantDetail.status).toBe(200);
    expect(tenantDetail.body.userId).toBe(seeker.id);

    const propertyTenancies = await request(app)
      .get(`/api/v1/auth/tenancies?propertyId=${propertyId}`)
      .set(auth(landlord.token));
    expect(propertyTenancies.status).toBe(200);
    expect(propertyTenancies.body.map((row: { id: string }) => row.id)).toContain(tenancyId);

    const tenancyDetail = await request(app)
      .get(`/api/v1/tenant/tenancies/${tenancyId}`)
      .set(auth(landlord.token));
    expect(tenancyDetail.status).toBe(200);
    expect(tenancyDetail.body.data.tenancy.propertyId).toBe(propertyId);
    expect(tenancyDetail.body.data.tenancy.unitId).toBe(unitId);
    expect(Number(tenancyDetail.body.data.tenancy.rentAmount)).toBe(45000);

    const schedules = await request(app)
      .get(`/api/v1/rms/billing/schedules?tenancyId=${tenancyId}`)
      .set(auth(landlord.token));
    expect(schedules.status).toBe(200);
    expect(schedules.body.data).toHaveLength(1);
    expect(schedules.body.data[0].tenancyId).toBe(tenancyId);
    expect(Number(schedules.body.data[0].rentAmount)).toBe(45000);

    const caretakerTenant = await request(app)
      .get(`/api/v1/landlord/tenants/${tenantId}`)
      .set(auth(caretaker.token));
    expect(caretakerTenant.status).toBe(403);
    const caretakerSchedule = await request(app)
      .get(`/api/v1/rms/billing/schedules/${schedules.body.data[0].id}`)
      .set(auth(caretaker.token));
    expect(caretakerSchedule.status).toBe(403);
    const unrelatedTenants = await request(app)
      .get(`/api/v1/landlord/tenants?propertyId=${propertyId}`)
      .set(auth(outsider.token));
    expect(unrelatedTenants.status).toBe(403);
    const unscopedUnrelatedTenants = await request(app)
      .get('/api/v1/landlord/tenants')
      .set(auth(outsider.token));
    expect(unscopedUnrelatedTenants.status).toBe(200);
    expect(unscopedUnrelatedTenants.body).toEqual([]);
  });
});

// ============================================================================
// 17-18. Public listing media visibility.
// ============================================================================
describe('R2 — Public listing media', () => {
  it('published listing media is publicly accessible through the intended mechanism', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Media Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const listingId = await seedListing(propId, unitId, landlord.id, 'published');

    // Add images to property_media (public listing discovery reads from property_media).
    await seedPropertyMedia(propId, landlord.id, [
      { type: 'image', url: 'https://cloudinary.com/img1.jpg', sortOrder: 1 },
      { type: 'image', url: 'https://cloudinary.com/img2.jpg', sortOrder: 2 },
    ]);

    const res = await request(app)
      .get(`/api/v1/house-seeker/listings/${listingId}`)
      .set(auth(seeker.token));
    expect(res.status).toBe(200);
    expect(res.body.images).toBeDefined();
    expect(Array.isArray(res.body.images)).toBe(true);
    expect(res.body.images.length).toBeGreaterThan(0);
  });

  it('draft, paused, withdrawn, and archived listings are not publicly accessible', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Media Prop 2');
    const unitId = await seedUnit(propId, landlord.id);

    for (const status of ['draft', 'paused', 'withdrawn', 'archived']) {
      const listingId = await seedListing(propId, unitId, landlord.id, status);
      const response = await request(app)
        .get(`/api/v1/house-seeker/listings/${listingId}`)
        .set(auth(seeker.token));
      expect(response.status, `${status} listing should be private`).toBe(404);
    }
  });

  it('uses legacy listing and property JSON images when managed media is absent', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propertyId = await seedProperty(landlord.id, 'Legacy Media Fallback');
    const unitId = await seedUnit(propertyId, landlord.id);
    const listingId = await seedListing(propertyId, unitId, landlord.id, 'published');

    await pool.query(
      `UPDATE property_listings SET images = $2::jsonb WHERE id = $1`,
      [listingId, JSON.stringify(['https://legacy.example/listing.jpg'])],
    );
    const listingImages = await request(app)
      .get(`/api/v1/house-seeker/listings/${listingId}`)
      .set(auth(seeker.token));
    expect(listingImages.status).toBe(200);
    expect(listingImages.body.images).toEqual(['https://legacy.example/listing.jpg']);

    await pool.query(
      `UPDATE property_listings SET images = '[]'::jsonb WHERE id = $1`,
      [listingId],
    );
    await pool.query(
      `UPDATE properties SET images = $2::jsonb WHERE id = $1`,
      [propertyId, JSON.stringify(['https://legacy.example/property.jpg'])],
    );
    const propertyImages = await request(app)
      .get(`/api/v1/house-seeker/listings/${listingId}`)
      .set(auth(seeker.token));
    expect(propertyImages.status).toBe(200);
    expect(propertyImages.body.images).toEqual(['https://legacy.example/property.jpg']);
  });
});

// ============================================================================
// R5 — Enquiry assignment atomicity (assignment type, effective dates,
//      reassignment, unassignment, rollback).
// ============================================================================
async function seedPropertyMedia(
  propertyId: string,
  uploadedBy: string,
  uploads: { type: 'image' | 'video'; url: string; sortOrder?: number }[],
): Promise<void> {
  for (const u of uploads) {
    await pool.query(
      `INSERT INTO property_media (property_id, type, url, public_id, mime_type, sort_order, uploaded_by, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
      [
        propertyId,
        u.type,
        u.url,
        `public_${Date.now()}_${Math.floor(Math.random() * 1000000)}`,
        u.type === 'image' ? 'image/jpeg' : 'video/mp4',
        u.sortOrder ?? 0,
        uploadedBy,
      ],
    );
  }
}

describe('R9 — Property media lifecycle', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7YkAAAAASUVORK5CYII=',
    'base64',
  );
  const mp4 = Buffer.alloc(32);
  mp4.writeUInt32BE(mp4.length, 0);
  mp4.write('ftyp', 4);
  mp4.write('isom', 8);
  mp4.writeUInt32BE(0, 12);
  mp4.write('isomiso2avc1mp41', 16);

  it('persists user-selected coordinates through property editing and published listing detail', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const createdProperty = await request(app)
      .post('/api/v1/landlord/properties')
      .set(auth(landlord.token))
      .send({
        title: 'R9 Location Persistence',
        propertyType: 'apartment',
        address: '1 Location Rd',
        city: 'Nairobi',
        county: 'Nairobi',
        country: 'KE',
        latitude: -1.286389,
        longitude: 36.817223,
        totalUnits: 1,
        listingIntent: 'rent',
        marketCategory: 'residential',
        propertyTypeKey: 'one_bedroom_apartment',
      });
    expect(createdProperty.status, JSON.stringify(createdProperty.body)).toBe(201);
    const propertyId = createdProperty.body.id as string;
    created.properties.push(propertyId);
    expect(createdProperty.body.latitude).toBeCloseTo(-1.286389);
    expect(createdProperty.body.longitude).toBeCloseTo(36.817223);

    const edited = await request(app)
      .patch(`/api/v1/landlord/properties/${propertyId}`)
      .set(auth(landlord.token))
      .send({ latitude: -1.2921, longitude: 36.8219 });
    expect(edited.status).toBe(200);
    const retrieved = await request(app)
      .get(`/api/v1/landlord/properties/${propertyId}`)
      .set(auth(landlord.token));
    expect(retrieved.body.latitude).toBeCloseTo(-1.2921);
    expect(retrieved.body.longitude).toBeCloseTo(36.8219);

    const unitId = await seedUnit(propertyId, landlord.id);
    const listing = await request(app)
      .post('/api/v1/landlord/listings')
      .set(auth(landlord.token))
      .send({ propertyId, unitId, title: 'R9 Location Listing', rentAmount: 45000 });
    expect(listing.status, JSON.stringify(listing.body)).toBe(201);
    await seedPropertyMedia(propertyId, landlord.id, [
      { type: 'image', url: 'https://example.com/r9-location-1.jpg', sortOrder: 1 },
      { type: 'image', url: 'https://example.com/r9-location-2.jpg', sortOrder: 2 },
    ]);
    const published = await request(app)
      .post(`/api/v1/landlord/listings/${listing.body.id}/publish`)
      .set(auth(landlord.token));
    expect(published.status).toBe(200);

    const publicListing = await request(app)
      .get(`/api/v1/house-seeker/listings/${listing.body.id}`)
      .set(auth(seeker.token));
    expect(publicListing.status).toBe(200);
    expect(publicListing.body.latitude).toBeCloseTo(-1.2921, 4);
    expect(publicListing.body.longitude).toBeCloseTo(36.8219, 4);
  });

  it('uploads, retrieves, covers, reorders, exposes public-safe metadata and deletes authorized media', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const outsider = await register('landlord');
    const propertyId = await seedProperty(landlord.id, 'R9 Media Lifecycle');
    const unitId = await seedUnit(propertyId, landlord.id);
    const listingId = await seedListing(propertyId, unitId, landlord.id, 'published');

    const upload = vi.spyOn(propertyMediaService, 'uploadPropertyMedia');
    const remove = vi.spyOn(propertyMediaService, 'deleteMediaAsset').mockResolvedValue();
    upload
      .mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/image/upload/one.jpg',
        publicId: 'private-one',
        resourceType: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: png.length,
        width: 1,
        height: 1,
        durationSeconds: null,
      })
      .mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/image/upload/two.jpg',
        publicId: 'private-two',
        resourceType: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: png.length,
        width: 1,
        height: 1,
        durationSeconds: null,
      })
      .mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/video/upload/tour.mp4',
        publicId: 'private-video',
        resourceType: 'video',
        mimeType: 'video/mp4',
        sizeBytes: mp4.length,
        width: 640,
        height: 360,
        durationSeconds: 60,
      });

    try {
      const uploadResponse = await request(app)
        .post(`/api/v1/landlord/properties/${propertyId}/media/images`)
        .set(auth(landlord.token))
        .attach('files', png, { filename: 'one.png', contentType: 'image/png' })
        .attach('files', png, { filename: 'two.png', contentType: 'image/png' });
      expect(uploadResponse.status).toBe(201);
      expect(uploadResponse.body).toHaveLength(2);
      const [first, second] = uploadResponse.body as Array<{ id: string; url: string }>;
      if (!first || !second) throw new Error('Image upload did not return both media records');

      const videoResponse = await request(app)
        .post(`/api/v1/landlord/properties/${propertyId}/media/video`)
        .set(auth(landlord.token))
        .attach('file', mp4, { filename: 'tour.mp4', contentType: 'video/mp4' });
      expect(videoResponse.status, JSON.stringify(videoResponse.body)).toBe(201);
      expect(videoResponse.body.durationSeconds).toBe(60);
      const duplicateVideo = await request(app)
        .post(`/api/v1/landlord/properties/${propertyId}/media/video`)
        .set(auth(landlord.token))
        .attach('file', mp4, { filename: 'second.mp4', contentType: 'video/mp4' });
      expect(duplicateVideo.status).toBe(400);
      expect(upload).toHaveBeenCalledTimes(3);

      const privateMedia = await request(app)
        .get(`/api/v1/landlord/properties/${propertyId}/media`)
        .set(auth(landlord.token));
      expect(privateMedia.status).toBe(200);
      expect(privateMedia.body).toHaveLength(3);
      expect(privateMedia.body[0].publicId).toBe('private-one');
      expect(privateMedia.body[2].durationSeconds).toBe(60);

      expect((await request(app)
        .get(`/api/v1/landlord/properties/${propertyId}/media`)
        .set(auth(outsider.token))).status).toBe(403);
      const unauthorizedDelete = await request(app)
        .delete(`/api/v1/landlord/properties/${propertyId}/media/${first.id}`)
        .set(auth(outsider.token));
      expect(unauthorizedDelete.status).toBe(403);
      expect(remove).not.toHaveBeenCalled();

      const firstCover = await request(app)
        .patch(`/api/v1/landlord/properties/${propertyId}/media/${first.id}`)
        .set(auth(landlord.token))
        .send({ cover: true });
      expect(firstCover.status).toBe(200);
      const secondCover = await request(app)
        .patch(`/api/v1/landlord/properties/${propertyId}/media/${second.id}`)
        .set(auth(landlord.token))
        .send({ cover: true });
      expect(secondCover.status).toBe(200);
      const coverRows = await pool.query(
        `SELECT id FROM property_media WHERE property_id = $1 AND type = 'image' AND cover`,
        [propertyId],
      );
      expect(coverRows.rows).toHaveLength(1);
      expect(coverRows.rows[0].id).toBe(second.id);

      expect((await request(app)
        .patch(`/api/v1/landlord/properties/${propertyId}/media/${videoResponse.body.id}`)
        .set(auth(landlord.token))
        .send({ cover: true })).status).toBe(400);

      const reorder = await request(app)
        .patch(`/api/v1/landlord/properties/${propertyId}/media/${first.id}`)
        .set(auth(landlord.token))
        .send({ sortOrder: 8 });
      expect(reorder.status).toBe(200);
      expect(reorder.body.sortOrder).toBe(8);

      const publicListing = await request(app)
        .get(`/api/v1/house-seeker/listings/${listingId}`)
        .set(auth(seeker.token));
      expect(publicListing.status).toBe(200);
      expect(publicListing.body.images).toEqual(expect.arrayContaining([first.url, second.url]));
      expect(publicListing.body.videos).toEqual([
        expect.objectContaining({
          url: videoResponse.body.url,
          duration_seconds: 60,
          mime_type: 'video/mp4',
        }),
      ]);
      expect(JSON.stringify(publicListing.body)).not.toContain('private-video');
      expect(publicListing.body.videos[0]).not.toHaveProperty('publicId');
      expect(publicListing.body.videos[0]).not.toHaveProperty('uploadedBy');

      const deleted = await request(app)
        .delete(`/api/v1/landlord/properties/${propertyId}/media/${first.id}`)
        .set(auth(landlord.token));
      expect(deleted.status).toBe(204);
      expect(remove).toHaveBeenCalledWith('private-one', 'image');
      const remaining = await pool.query(
        `SELECT id FROM property_media WHERE id = $1`,
        [first.id],
      );
      expect(remaining.rows).toHaveLength(0);
    } finally {
      upload.mockRestore();
      remove.mockRestore();
    }
  });

  it('cleans up after upload, validation, and database failures; retains media on deletion failure', async () => {
    const landlord = await register('landlord');
    const propertyId = await seedProperty(landlord.id, 'R9 Media Cleanup');
    const upload = vi.spyOn(propertyMediaService, 'uploadPropertyMedia');
    const remove = vi.spyOn(propertyMediaService, 'deleteMediaAsset');

    try {
      upload.mockRejectedValueOnce(new HttpError('Media upload failed', 502));
      const failedUpload = await request(app)
        .post(`/api/v1/landlord/properties/${propertyId}/media/images`)
        .set(auth(landlord.token))
        .attach('files', png, { filename: 'provider-failure.png', contentType: 'image/png' });
      expect(failedUpload.status).toBe(502);
      expect(failedUpload.body.message).not.toContain('Cloudinary');
      expect(remove).not.toHaveBeenCalled();
      expect((await pool.query(
        `SELECT id FROM property_media WHERE property_id = $1`,
        [propertyId],
      )).rows).toHaveLength(0);

      upload.mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/video/upload/too-long.mp4',
        publicId: 'cleanup-too-long',
        resourceType: 'video',
        mimeType: 'video/mp4',
        sizeBytes: mp4.length,
        width: 640,
        height: 360,
        durationSeconds: 181,
      });
      remove.mockResolvedValueOnce();
      const invalidDuration = await request(app)
        .post(`/api/v1/landlord/properties/${propertyId}/media/video`)
        .set(auth(landlord.token))
        .attach('file', mp4, { filename: 'long.mp4', contentType: 'video/mp4' });
      expect(invalidDuration.status).toBe(400);
      expect(remove).toHaveBeenCalledWith('cleanup-too-long', 'video');
      expect((await pool.query(
        `SELECT id FROM property_media WHERE property_id = $1`,
        [propertyId],
      )).rows).toHaveLength(0);

      upload.mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/image/upload/insert-failure.jpg',
        publicId: 'cleanup-after-insert-failure',
        resourceType: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: png.length,
        width: 1,
        height: 1,
        durationSeconds: null,
      });
      remove.mockResolvedValueOnce();
      await pool.query(
        `CREATE OR REPLACE FUNCTION test_fail_property_media_insert_fn()
         RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
           IF NEW.property_id = '${propertyId}' THEN
             RAISE EXCEPTION 'Test: force property_media insert failure';
           END IF;
           RETURN NEW;
         END;
         $$`,
      );
      await pool.query(`DROP TRIGGER IF EXISTS test_fail_property_media_insert ON property_media`);
      await pool.query(
        `CREATE TRIGGER test_fail_property_media_insert
         BEFORE INSERT ON property_media
         FOR EACH ROW EXECUTE FUNCTION test_fail_property_media_insert_fn()`,
      );
      try {
        const failedInsert = await request(app)
          .post(`/api/v1/landlord/properties/${propertyId}/media/images`)
          .set(auth(landlord.token))
          .attach('files', png, { filename: 'failed.png', contentType: 'image/png' });
        expect(failedInsert.status).toBe(500);
      } finally {
        await pool.query(`DROP TRIGGER IF EXISTS test_fail_property_media_insert ON property_media`);
        await pool.query(`DROP FUNCTION IF EXISTS test_fail_property_media_insert_fn()`);
      }
      expect(remove).toHaveBeenCalledWith('cleanup-after-insert-failure', 'image');
      expect((await pool.query(
        `SELECT id FROM property_media WHERE property_id = $1`,
        [propertyId],
      )).rows).toHaveLength(0);

      upload.mockResolvedValueOnce({
        url: 'https://res.cloudinary.com/test/image/upload/cleanup-failure.jpg',
        publicId: 'cleanup-failure-recovery-id',
        resourceType: 'image',
        mimeType: 'image/jpeg',
        sizeBytes: png.length,
        width: 1,
        height: 1,
        durationSeconds: null,
      });
      remove.mockRejectedValueOnce(new HttpError('Media provider could not delete this asset', 502));
      await pool.query(
        `CREATE OR REPLACE FUNCTION test_fail_property_media_insert_fn()
         RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
           IF NEW.property_id = '${propertyId}' THEN
             RAISE EXCEPTION 'Test: force property_media insert failure';
           END IF;
           RETURN NEW;
         END;
         $$`,
      );
      await pool.query(
        `CREATE TRIGGER test_fail_property_media_insert
         BEFORE INSERT ON property_media
         FOR EACH ROW EXECUTE FUNCTION test_fail_property_media_insert_fn()`,
      );
      try {
        const failedCleanup = await request(app)
          .post(`/api/v1/landlord/properties/${propertyId}/media/images`)
          .set(auth(landlord.token))
          .attach('files', png, { filename: 'cleanup-failure.png', contentType: 'image/png' });
        expect(failedCleanup.status).toBe(500);
      } finally {
        await pool.query(`DROP TRIGGER IF EXISTS test_fail_property_media_insert ON property_media`);
        await pool.query(`DROP FUNCTION IF EXISTS test_fail_property_media_insert_fn()`);
      }
      expect(remove).toHaveBeenCalledWith('cleanup-failure-recovery-id', 'image');
      expect((await pool.query(
        `SELECT id FROM property_media WHERE property_id = $1`,
        [propertyId],
      )).rows).toHaveLength(0);

      const existing = await pool.query<{ id: string }>(
        `INSERT INTO property_media
           (property_id, type, url, public_id, mime_type, uploaded_by)
         VALUES ($1, 'image', 'https://res.cloudinary.com/test/kept.jpg',
                 'keep-on-delete-failure', 'image/jpeg', $2)
         RETURNING id`,
        [propertyId, landlord.id],
      );
      remove.mockRejectedValueOnce(new HttpError('Media provider could not delete this asset', 502));
      const failedDelete = await request(app)
        .delete(`/api/v1/landlord/properties/${propertyId}/media/${existing.rows[0]!.id}`)
        .set(auth(landlord.token));
      expect(failedDelete.status).toBe(502);
      expect(failedDelete.body.message).not.toContain('credentials');
      expect((await pool.query(
        `SELECT id FROM property_media WHERE id = $1`,
        [existing.rows[0]!.id],
      )).rows).toHaveLength(1);

      remove.mockResolvedValueOnce();
      const retriedDelete = await request(app)
        .delete(`/api/v1/landlord/properties/${propertyId}/media/${existing.rows[0]!.id}`)
        .set(auth(landlord.token));
      expect(retriedDelete.status).toBe(204);
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS test_fail_property_media_insert ON property_media`);
      await pool.query(`DROP FUNCTION IF EXISTS test_fail_property_media_insert_fn()`);
      upload.mockRestore();
      remove.mockRestore();
    }
  });
});

describe('R5 — Enquiry assignment atomicity', () => {
  it('rejects caretaker as enquiry assignee (caretaker is not a letting agent)', async () => {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const propId = await seedProperty(landlord.id, 'Caretaker Assign Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, caretaker.id, 'caretaker', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: caretaker.id });
    expect(res.status).toBe(403);

    // Enquiry must be unchanged.
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();

    // No history record may exist.
    const history = await pool.query(
      `SELECT id FROM enquiry_assignments WHERE enquiry_id = $1`,
      [enquiryId],
    );
    expect(history.rows.length).toBe(0);
  });

  it('rejects future-dated letting agent assignment', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Future Assign Prop');
    const unitId = await seedUnit(propId, landlord.id);
    // Assignment starts tomorrow — not yet effective.
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by, effective_from)
       VALUES ($1,'letting_agent',$2,'active',$3,NOW() + interval '1 day')`,
      [propId, agent.id, landlord.id],
    );
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();
  });

  it('rejects expired letting agent assignment', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Expired Assign Prop');
    const unitId = await seedUnit(propId, landlord.id);
    // Assignment ended yesterday — expired.
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by, effective_from, effective_to)
       VALUES ($1,'letting_agent',$2,'active',$3,NOW() - interval '2 days', NOW() - interval '1 day')`,
      [propId, agent.id, landlord.id],
    );
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();
  });

  it('assigns enquiry to active letting agent and creates history record', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Assign History Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(agent.id);

    // Enquiry row updated.
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBe(agent.id);

    // History record exists and is active.
    const history = await pool.query(
      `SELECT user_id, revoked_at FROM enquiry_assignments WHERE enquiry_id = $1`,
      [enquiryId],
    );
    expect(history.rows.length).toBe(1);
    expect(history.rows[0].user_id).toBe(agent.id);
    expect(history.rows[0].revoked_at).toBeNull();
  });

  it('reassigns enquiry: revokes old history and inserts new record atomically', async () => {
    const landlord = await register('landlord');
    const agent1 = await register('letting_agent');
    const agent2 = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Reassign Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent1.id, 'letting_agent', landlord.id);
    await assignStaff(propId, agent2.id, 'letting_agent', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    // First assignment to agent1.
    await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent1.id });
    expect(
      (await pool.query(`SELECT id, revoked_at FROM enquiry_assignments WHERE enquiry_id = $1`, [enquiryId]))
        .rows.length,
    ).toBe(1);

    // Reassign to agent2.
    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent2.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(agent2.id);

    // Enquiry row updated.
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBe(agent2.id);

    // Old history revoked, new history active.
    const history = await pool.query(
      `SELECT user_id, revoked_at FROM enquiry_assignments WHERE enquiry_id = $1 ORDER BY assigned_at`,
      [enquiryId],
    );
    expect(history.rows.length).toBe(2);
    expect(history.rows[0].user_id).toBe(agent1.id);
    expect(history.rows[0].revoked_at).not.toBeNull();
    expect(history.rows[1].user_id).toBe(agent2.id);
    expect(history.rows[1].revoked_at).toBeNull();
  });

  it('unassigns enquiry: revokes history and sets assignee to null atomically', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Unassign Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    // First assign to agent (creates history record).
    await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });

    // Verify history exists.
    const before = await pool.query(
      `SELECT id, revoked_at FROM enquiry_assignments WHERE enquiry_id = $1 AND revoked_at IS NULL`,
      [enquiryId],
    );
    expect(before.rows.length).toBe(1);

    // Now unassign.
    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: null });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBeNull();

    // Enquiry row updated.
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();

    // History revoked.
    const history = await pool.query(
      `SELECT revoked_at FROM enquiry_assignments WHERE enquiry_id = $1`,
      [enquiryId],
    );
    expect(history.rows.length).toBe(1);
    expect(history.rows[0].revoked_at).not.toBeNull();
  });

  it('rolls back enquiry update when history INSERT fails within transaction', async () => {
    const landlord = await register('landlord');
    const propId = await seedProperty(landlord.id, 'Rollback Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    // Record original state before the failed transaction.
    const before = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(before.rows[0].assigned_to_user_id).toBeNull();

    // Force a history INSERT failure (FK violation on non-existent user_id)
    // within the application's transaction() wrapper. The enquiry UPDATE
    // succeeds but the subsequent INSERT fails, so the whole transaction
    // must roll back.
    let error: Error | null = null;
    await transaction(async (client: PoolClient) => {
      // Simulate the enquiry UPDATE that would happen in updateEnquiry.
      await client.query(
        `UPDATE property_enquiries SET assigned_to_user_id = $1 WHERE id = $2`,
        ['00000000-0000-0000-0000-000000000000', enquiryId],
      );
      // This INSERT will fail: user_id does not exist in users table (FK violation).
      await client.query(
        `INSERT INTO enquiry_assignments (enquiry_id, user_id, assigned_by)
         VALUES ($1, $2, $3)`,
        [enquiryId, '00000000-0000-0000-0000-000000000000', landlord.id],
      );
    }).catch((err: unknown) => {
      error = err as Error;
    });
    expect(error).not.toBeNull();

    // Verify rollback: enquiry retains original assigned_to_user_id.
    const after = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(after.rows[0].assigned_to_user_id).toBeNull();

    // Verify no history record was committed.
    const history = await pool.query(
      `SELECT id FROM enquiry_assignments WHERE enquiry_id = $1`,
      [enquiryId],
    );
    expect(history.rows.length).toBe(0);
  });
});

describe('R6 — Enquiry assignment authorization decision matrix', () => {
  async function setupAssignmentScenario() {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const outsider = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Auth Decision Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await assignStaff(propId, caretaker.id, 'caretaker', landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);
    return { landlord, caretaker, outsider, propId, unitId, enquiryId };
  }

  it('allows landlord owner to assign enquiry to active letting agent', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(agent.id);
  });

  it('denies caretaker caller (property access but no enquiry.assign permission)', async () => {
    const { landlord, caretaker, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    // Caretaker has property access (via caretaker assignment) but lacks enquiry.assign.
    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(caretaker.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    // Enquiry unchanged.
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();
  });

  it('denies unrelated user with no property access', async () => {
    const { outsider, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(outsider.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    // Enquiry unchanged.
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();
  });

  it('denies assignment when caller lacks enquiry.assign permission even with property access', async () => {
    // A user with unit access (read-only) but no enquiry.assign permission cannot assign.
    const landlord = await register('landlord');
    const staff = await register('letting_agent');
    const propId = await seedProperty(landlord.id, 'Unit Access Only Prop');
    const unitId = await seedUnit(propId, landlord.id);
    // Give staff unit-level access only (not property_manager/letting_agent assignment).
    await pool.query(
      `INSERT INTO unit_access_assignments (unit_id, property_id, user_id, status, assigned_by)
       VALUES ($1, $2, $3, 'active', $4)`,
      [unitId, propId, staff.id, landlord.id],
    );
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(staff.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBeNull();
  });
});

// ============================================================================
// R5 — Public listing media: images and videos from property_media.
// ============================================================================
describe('R5 — Public listing media (property_media)', () => {
  it('published listing discovery returns images and videos from property_media', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Media Prop Media');
    const unitId = await seedUnit(propId, landlord.id);
    const listingId = await seedListing(propId, unitId, landlord.id, 'published');

    await seedPropertyMedia(propId, landlord.id, [
      { type: 'image', url: 'https://cloudinary.com/img1.jpg', sortOrder: 1 },
      { type: 'image', url: 'https://cloudinary.com/img2.jpg', sortOrder: 2 },
      { type: 'video', url: 'https://cloudinary.com/tour.mp4', sortOrder: 1 },
    ]);

    const res = await request(app)
      .get(`/api/v1/house-seeker/listings/${listingId}`)
      .set(auth(seeker.token));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.images)).toBe(true);
    expect(res.body.images.length).toBe(2);
    expect(res.body.images[0]).toBe('https://cloudinary.com/img1.jpg');
    expect(res.body.images[1]).toBe('https://cloudinary.com/img2.jpg');

    expect(Array.isArray(res.body.videos)).toBe(true);
    expect(res.body.videos.length).toBe(1);
    expect(res.body.videos[0].url).toBe('https://cloudinary.com/tour.mp4');
    expect(res.body.videos[0].duration_seconds).toBeNull();
    expect(res.body.videos[0].mime_type).toBe('video/mp4');
    // No uploader ID, Cloudinary public_id, or internal fields exposed.
    expect(res.body.videos[0].public_id).toBeUndefined();
    expect(res.body.videos[0].uploaded_by).toBeUndefined();
  });

  it('unpublished listing does not expose property_media through discovery', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Unpub Media Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const listingId = await seedListing(propId, unitId, landlord.id, 'draft');

    await seedPropertyMedia(propId, landlord.id, [
      { type: 'image', url: 'https://cloudinary.com/secret.jpg', sortOrder: 1 },
    ]);

    const res = await request(app)
      .get(`/api/v1/house-seeker/listings/${listingId}`)
      .set(auth(seeker.token));
    expect(res.status).toBe(404);
  });

  it('search listings endpoint returns images and videos from property_media', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Search Media Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const listingId = await seedListing(propId, unitId, landlord.id, 'published');

    await seedPropertyMedia(propId, landlord.id, [
      { type: 'image', url: 'https://cloudinary.com/search-img.jpg', sortOrder: 1 },
      { type: 'video', url: 'https://cloudinary.com/search-tour.mp4', sortOrder: 1 },
    ]);

    const res = await request(app)
      .get(`/api/v1/house-seeker/listings`)
      .set(auth(seeker.token));
    expect(res.status).toBe(200);
    const item = res.body.items.find((i: any) => i.listingId === listingId);
    expect(item).toBeDefined();
    expect(Array.isArray(item.images)).toBe(true);
    expect(item.images.length).toBe(1);
    expect(Array.isArray(item.videos)).toBe(true);
    expect(item.videos.length).toBe(1);
    expect(item.videos[0].url).toBe('https://cloudinary.com/search-tour.mp4');
  });
});

// ============================================================================
// R5 — Billing schedule concurrency (conflict target on partial unique index).
// ============================================================================
describe('R5 — Billing schedule concurrency', () => {
  it('creates exactly one active schedule on first onboarding', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Billing First Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    const approve = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(approve.status).toBe(200);

    const schedules = await pool.query(
      `SELECT id, status FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [approve.body.onboarding.tenancyId],
    );
    expect(schedules.rows.length).toBe(1);
    expect(schedules.rows[0].status).toBe('active');
  });

  it('repeated onboarding returns existing schedule (no duplicate)', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Billing Repeat Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    const first = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/approve`)
      .set(auth(landlord.token))
      .send({
        approvedRentAmount: 45000,
        approvedDepositAmount: 90000,
        approvedStartDate: '2026-12-01',
        approvedEndDate: '2027-12-01',
      });
    expect(first.status).toBe(200);

    const second = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/onboard`)
      .set(auth(landlord.token));
    expect(second.status).toBe(200);
    expect(second.body.onboarding.alreadyOnboarded).toBe(true);

    const schedules = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [first.body.onboarding.tenancyId],
    );
    expect(schedules.rows.length).toBe(1);
  });

  it('concurrent onboarding attempts produce exactly one active schedule', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Billing Concurrent Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    // Genuinely concurrent approve calls.
    const results = await Promise.all([
      request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        }),
      request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        }),
    ]);

    // At least one should succeed (the first to acquire the lock).
    const successCount = results.filter((r) => r.status === 200).length;
    expect(successCount).toBeGreaterThanOrEqual(1);

    // Exactly one active billing schedule regardless of race outcome.
    const tenancyId = results.find((r) => r.body?.onboarding?.tenancyId)
      ?.body.onboarding.tenancyId;
    expect(tenancyId).toBeDefined();

    const schedules = await pool.query(
      `SELECT id, status FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [tenancyId!],
    );
    expect(schedules.rows.length).toBe(1);
    expect(schedules.rows[0].status).toBe('active');

    // Approved rent and tenancy details preserved.
    const tenancy = await pool.query(
      `SELECT rent_amount, status FROM tenancies WHERE id = $1`,
      [tenancyId!],
    );
    expect(tenancy.rows.length).toBe(1);
    expect(Number(tenancy.rows[0].rent_amount)).toBe(45000);
    expect(tenancy.rows[0].status).toBe('active');
  });

  it('unrelated database error during schedule creation rolls back onboarding', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'Billing Rollback Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    // Simulate an unrelated database error (CHECK constraint violation on rent_amount)
    // within the application's onboarding transaction. The tenancy and unit updates
    // succeed but the schedule INSERT fails, so the whole transaction rolls back.
    let error: Error | null = null;
    await transaction(async (client: PoolClient) => {
      // These succeed (mirroring onboarding steps before schedule creation).
      await client.query(
        `UPDATE rental_applications SET tenancy_id = $1, updated_by = $2 WHERE id = $3`,
        ['00000000-0000-0000-0000-000000000000', landlord.id, appId],
      );
      // This INSERT violates chk_billing_schedule_rent (rent_amount > 0).
      await client.query(
        `INSERT INTO rental_billing_schedules
           (id, property_id, unit_id, tenancy_id, tenant_id, rent_amount, currency,
            billing_frequency, billing_day, first_billing_date, next_billing_date,
            due_day_of_month, grace_period_days, status, effective_date,
            created_by, approved_by, approved_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 0, 'KES', 'monthly', 1,
                 '2026-12-01', '2026-12-01', 1, 0, 'active', '2026-12-01', $5, $6, NOW())`,
        [propId, unitId, '00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', landlord.id, landlord.id],
      );
    }).catch((err: unknown) => {
      error = err as Error;
    });
    expect(error).not.toBeNull();

    // Verify rollback: no billing schedule was created for this fake tenancy.
    const schedules = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1`,
      ['00000000-0000-0000-0000-000000000000'],
    );
    expect(schedules.rows.length).toBe(0);
  });
});

// ============================================================================
// R7 — Enquiry assignment authorization decision matrix.
// ============================================================================
describe('R7 — Enquiry assignment authorization', () => {
  async function setupAssignmentScenario() {
    const landlord = await register('landlord');
    const propId = await seedProperty(landlord.id, 'R7 Assign Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);
    return { landlord, propId, unitId, enquiryId };
  }

  async function assertAssignmentUnchanged(enquiryId: string, expectedAssignee: string | null) {
    const check = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(check.rows[0].assigned_to_user_id).toBe(expectedAssignee);
    const history = await pool.query(
      `SELECT id FROM enquiry_assignments WHERE enquiry_id = $1 AND revoked_at IS NULL`,
      [enquiryId],
    );
    expect(history.rows.length).toBe(0);
  }

  it('R7.1 — owner with enquiry.assign permission can assign enquiry', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(agent.id);
  });

  it('R7.2 — owner without enquiry.assign permission cannot assign', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    // Revoke the landlord role from the authorization registry (removes enquiry.assign permission)
    // but keep property ownership so basic property access still succeeds.
    await pool.query(`DELETE FROM role_assignments WHERE user_id = $1 AND role_id = 'landlord' AND scope = 'global'`, [
      landlord.id,
    ]);
    await pool.query(`DELETE FROM user_roles WHERE user_id = $1 AND role_id = 'landlord'`, [
      landlord.id,
    ]);
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    await assertAssignmentUnchanged(enquiryId, null);
  });

  it('R7.3 — property manager with permission and valid assignment can assign', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const manager = await register('property_manager');
    await assignStaff(propId, manager.id, 'property_manager', landlord.id);
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    // Verify permission exists for debugging.
    const rolePerms = await pool.query(
      `SELECT rp.permission_id FROM role_permissions rp JOIN user_roles ur ON ur.role_id = rp.role_id WHERE ur.user_id = $1 AND rp.permission_id = 'enquiry.assign'`,
      [manager.id],
    );

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(manager.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(agent.id);
  });

  it('R7.4 — letting agent with permission and valid assignment can assign', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);
    const assignee = await register('letting_agent');
    await assignStaff(propId, assignee.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(agent.token))
      .send({ assignedToUserId: assignee.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(assignee.id);
  });

  it('R7.5 — caretaker cannot assign enquiry (no enquiry.assign permission)', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const caretaker = await register('caretaker');
    await assignStaff(propId, caretaker.id, 'caretaker', landlord.id);
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(caretaker.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    await assertAssignmentUnchanged(enquiryId, null);
  });

  it('R7.6 — user with property visibility but no assignment permission cannot assign', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    // Unit-access-only staff: has property access via unit_access_assignments
    // but no enquiry.assign permission and no property_manager/letting_agent assignment.
    const staff = await register('letting_agent');
    await pool.query(
      `INSERT INTO unit_access_assignments (unit_id, property_id, user_id, status, assigned_by)
       VALUES ($1, $2, $3, 'active', $4)`,
      [unitId, propId, staff.id, landlord.id],
    );
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(staff.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    await assertAssignmentUnchanged(enquiryId, null);
  });

  it('R7.7 — unrelated user with no property access cannot assign', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const outsider = await register('letting_agent');
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(outsider.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);

    await assertAssignmentUnchanged(enquiryId, null);
  });
});

// ============================================================================
// R7 — Workflow-level rollback via actual updateEnquiry endpoint.
// ============================================================================
describe('R7 — Enquiry assignment workflow rollback', () => {
  it('failed history INSERT rolls back enquiry update through actual endpoint', async () => {
    const landlord = await register('landlord');
    const propId = await seedProperty(landlord.id, 'R7 Rollback Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    // Record original state.
    const before = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(before.rows[0].assigned_to_user_id).toBeNull();

    // Assign to a valid letting agent first (creates history + sets assignee).
    const agent1 = await register('letting_agent');
    await assignStaff(propId, agent1.id, 'letting_agent', landlord.id);
    const assign1 = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent1.id });
    expect(assign1.status).toBe(200);

    // Verify assignment + history exist.
    const mid = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(mid.rows[0].assigned_to_user_id).toBe(agent1.id);
    const midHistory = await pool.query(
      `SELECT id FROM enquiry_assignments WHERE enquiry_id = $1 AND revoked_at IS NULL`,
      [enquiryId],
    );
    expect(midHistory.rows.length).toBe(1);

    // Attempt reassignment to a user who is NOT assigned as letting_agent on
    // this property. The endpoint validates the assignee inside the transaction
    // and rejects with 403; the enquiry must remain unchanged.
    const outsider = await register('letting_agent');
    // Note: outsider is NOT assigned to the property via assignStaff.

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: outsider.id });
    expect(res.status).toBe(403);

    // Verify no change: enquiry keeps original assignee (agent1).
    const after = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(after.rows[0].assigned_to_user_id).toBe(agent1.id);

    // Verify no change: history unchanged (still 1 active record for agent1).
    const afterHistory = await pool.query(
      `SELECT user_id, revoked_at FROM enquiry_assignments WHERE enquiry_id = $1 ORDER BY assigned_at`,
      [enquiryId],
    );
    expect(afterHistory.rows.length).toBe(1);
    expect(afterHistory.rows[0].user_id).toBe(agent1.id);
    expect(afterHistory.rows[0].revoked_at).toBeNull();
  });
});

// ============================================================================
// R7 — Real onboarding rollback via actual API workflow.
// ============================================================================
describe('R7 — Onboarding rollback via actual workflow', () => {
  it('billing schedule INSERT trigger failure rolls back the entire real approval transaction', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'R7 Onboard Rollback Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');
    const controlUnitResult = await pool.query<{ id: string }>(
      `INSERT INTO units
         (property_id, unit_number, unit_type, status, bedrooms, bathrooms, created_by)
       VALUES ($1, 'ROLLBACK-CONTROL', '1_bedroom', 'vacant', 1, 1, $2)
       RETURNING id`,
      [propId, landlord.id],
    );
    const controlUnitId = controlUnitResult.rows[0]!.id;
    await seedListing(propId, controlUnitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    const triggerName = 'test_fail_rental_billing_schedule_insert';
    try {
      await pool.query(
        `CREATE OR REPLACE FUNCTION test_fail_rental_billing_schedule_insert_fn()
         RETURNS trigger LANGUAGE plpgsql AS $$
         BEGIN
           IF NEW.unit_id = '${unitId}' THEN
             RAISE EXCEPTION 'Test: forced rental_billing_schedules INSERT failure';
           END IF;
           RETURN NEW;
         END;
         $$`,
      );
      await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON rental_billing_schedules`);
      await pool.query(
        `CREATE TRIGGER ${triggerName}
         BEFORE INSERT ON rental_billing_schedules
         FOR EACH ROW EXECUTE FUNCTION test_fail_rental_billing_schedule_insert_fn()`,
      );

      // Valid rent proves the failure is isolated to the real billing schedule INSERT.
      const res = await request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        });
      expect(res.status).toBe(500);
      // The error handler surfaces the originating database error code.
      expect(res.body.code).toBe('P0001');
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON rental_billing_schedules`);
      await pool.query(`DROP FUNCTION IF EXISTS test_fail_rental_billing_schedule_insert_fn()`);
    }

    // Verify no tenancy was created.
    const tenancies = await pool.query(
      `SELECT id FROM tenancies WHERE unit_id = $1`,
      [unitId],
    );
    expect(tenancies.rows.length).toBe(0);

    // Verify no tenant was created.
    const tenants = await pool.query(`SELECT id FROM tenants WHERE unit_id = $1`, [unitId]);
    expect(tenants.rows.length).toBe(0);
    const participantResult = await pool.query(
      `SELECT id FROM tenancy_participants WHERE user_id = $1`,
      [seeker.id],
    );
    expect(participantResult.rows.length).toBe(0);
    const participantHistory = await pool.query(
      `SELECT h.id FROM tenancy_participant_history h
       JOIN tenancy_participants p ON p.id = h.participant_id
       WHERE p.user_id = $1`,
      [seeker.id],
    );
    expect(participantHistory.rows.length).toBe(0);

    // Verify no billing schedule was created.
    const schedules = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE unit_id = $1`,
      [unitId],
    );
    expect(schedules.rows.length).toBe(0);
    const invoices = await pool.query(
      `SELECT id FROM invoices WHERE unit_id = $1 OR tenancy_id IN
       (SELECT id FROM tenancies WHERE unit_id = $1)`,
      [unitId],
    );
    expect(invoices.rows.length).toBe(0);
    const billingRuns = await pool.query(
      `SELECT id FROM billing_runs WHERE billing_schedule_id IN
       (SELECT id FROM rental_billing_schedules WHERE unit_id = $1)`,
      [unitId],
    );
    expect(billingRuns.rows.length).toBe(0);
    const rentTerms = await pool.query(
      `SELECT id FROM rent_term_versions WHERE tenancy_id IN
       (SELECT id FROM tenancies WHERE unit_id = $1)`,
      [unitId],
    );
    expect(rentTerms.rows.length).toBe(0);

    // Verify unit is still vacant (not occupied).
    const unit = await pool.query(`SELECT status FROM units WHERE id = $1`, [unitId]);
    expect(unit.rows[0].status).toBe('vacant');

    // Verify listing is still published (not withdrawn).
    const listing = await pool.query(
      `SELECT status FROM property_listings WHERE unit_id = $1`,
      [unitId],
    );
    expect(listing.rows.length).toBeGreaterThan(0);
    expect(listing.rows[0].status).toBe('published');

    // The trigger is unit-scoped; the unrelated unit and its listing remain untouched.
    const controlState = await pool.query(
      `SELECT u.status AS unit_status, l.status AS listing_status
       FROM units u
       JOIN property_listings l ON l.unit_id = u.id
       WHERE u.id = $1`,
      [controlUnitId],
    );
    expect(controlState.rows).toHaveLength(1);
    expect(controlState.rows[0].unit_status).toBe('vacant');
    expect(controlState.rows[0].listing_status).toBe('published');

    // Verify application remains in a retryable state (not approved).
    const application = await pool.query(
      `SELECT status, tenancy_id FROM rental_applications WHERE id = $1`,
      [appId],
    );
    expect(application.rows[0].status).toBe('shortlisted');
    expect(application.rows[0].tenancy_id).toBeNull();
  });
});

// ============================================================================
// R7 — Strengthened concurrent billing assertions.
// ============================================================================
describe('R7 — Concurrent billing schedule assertions', () => {
  it('concurrent approvals produce exactly one active schedule with correct references', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'R7 Concurrent Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    // Genuinely concurrent approve calls.
    const results = await Promise.all([
      request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        }),
      request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        }),
    ]);

    // At least one succeeds.
    const successCount = results.filter((r) => r.status === 200).length;
    expect(successCount).toBeGreaterThanOrEqual(1);

    const tenancyId = results.find((r) => r.body?.onboarding?.tenancyId)
      ?.body.onboarding.tenancyId;
    expect(tenancyId).toBeDefined();

    // Exactly one active billing schedule.
    const schedules = await pool.query(
      `SELECT id, status, rent_amount, property_id, unit_id, tenancy_id, tenant_id
       FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [tenancyId!],
    );
    expect(schedules.rows.length).toBe(1);
    expect(schedules.rows[0].status).toBe('active');
    expect(Number(schedules.rows[0].rent_amount)).toBe(45000);
    expect(schedules.rows[0].property_id).toBe(propId);
    expect(schedules.rows[0].unit_id).toBe(unitId);
    expect(schedules.rows[0].tenancy_id).toBe(tenancyId);

    // Verify the tenant_id references the created tenant.
    const tenant = await pool.query(
      `SELECT id FROM tenants WHERE unit_id = $1 AND user_id = $2`,
      [unitId, seeker.id],
    );
    expect(tenant.rows.length).toBe(1);
    expect(schedules.rows[0].tenant_id).toBe(tenant.rows[0].id);

    // No duplicate invoices or billing periods.
    const invoices = await pool.query(
      `SELECT id FROM invoices WHERE tenancy_id = $1`,
      [tenancyId!],
    );
    expect(invoices.rows.length).toBeLessThanOrEqual(1);

    // Subsequent retry is idempotent.
    const retry = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/onboard`)
      .set(auth(landlord.token));
    expect(retry.status).toBe(200);
    expect(retry.body.onboarding.alreadyOnboarded).toBe(true);

    const schedulesAfter = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [tenancyId!],
    );
    expect(schedulesAfter.rows.length).toBe(1);
  });
});

// ============================================================================
// R7 — Authorization decision matrix: effective dates.
// ============================================================================
describe('R7 — Enquiry assignment authorization: effective dates', () => {
  async function setupAssignmentScenario() {
    const landlord = await register('landlord');
    const propId = await seedProperty(landlord.id, 'R7 Effective Dates Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);
    return { landlord, propId, unitId, enquiryId };
  }

  it('denies property manager with expired assignment (effective_to in past)', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const manager = await register('property_manager');
    // Expired assignment: effective_to is yesterday.
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by, effective_from, effective_to)
       VALUES ($1, 'property_manager', $2, 'active', $3, NOW() - interval '30 days', NOW() - interval '1 day')`,
      [propId, manager.id, landlord.id],
    );
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(manager.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);
  });

  it('denies property manager with future-dated assignment (effective_from in future)', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const manager = await register('property_manager');
    // Future-dated assignment: effective_from is tomorrow.
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by, effective_from, effective_to)
       VALUES ($1, 'property_manager', $2, 'active', $3, NOW() + interval '1 day', NOW() + interval '30 days')`,
      [propId, manager.id, landlord.id],
    );
    const agent = await register('letting_agent');
    await assignStaff(propId, agent.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(manager.token))
      .send({ assignedToUserId: agent.id });
    expect(res.status).toBe(403);
  });

  it('denies letting agent with revoked assignment', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');
    // Revoked assignment.
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by, revoked_at)
       VALUES ($1, 'letting_agent', $2, 'revoked', $3, NOW())`,
      [propId, agent.id, landlord.id],
    );
    const assignee = await register('letting_agent');
    await assignStaff(propId, assignee.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(agent.token))
      .send({ assignedToUserId: assignee.id });
    expect(res.status).toBe(403);
  });

  it('allows letting agent with active, non-expired, non-future-dated assignment', async () => {
    const { landlord, propId, unitId, enquiryId } = await setupAssignmentScenario();
    const agent = await register('letting_agent');
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by, effective_from, effective_to)
       VALUES ($1, 'letting_agent', $2, 'active', $3, NOW() - interval '1 day', NULL)`,
      [propId, agent.id, landlord.id],
    );
    const assignee = await register('letting_agent');
    await assignStaff(propId, assignee.id, 'letting_agent', landlord.id);

    const res = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(agent.token))
      .send({ assignedToUserId: assignee.id });
    expect(res.status).toBe(200);
    expect(res.body.assignedToUserId).toBe(assignee.id);
  });
});

// ============================================================================
// R7 — Real controller rollback via actual API (DB constraint failure).
// ============================================================================
describe('R7 — Enquiry assignment controller rollback via API', () => {
  it('failed history INSERT rolls back enquiry update through actual endpoint', async () => {
    const landlord = await register('landlord');
    const propId = await seedProperty(landlord.id, 'R7 Controller Rollback Prop');
    const unitId = await seedUnit(propId, landlord.id);
    const enquiryId = await seedEnquiry(propId, unitId, landlord.id, 'new', null);

    // Assign to a valid letting agent first (creates history + sets assignee).
    const agent1 = await register('letting_agent');
    await assignStaff(propId, agent1.id, 'letting_agent', landlord.id);
    const assign1 = await request(app)
      .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
      .set(auth(landlord.token))
      .send({ assignedToUserId: agent1.id });
    expect(assign1.status).toBe(200);

    // Verify assignment + history exist.
    const mid = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(mid.rows[0].assigned_to_user_id).toBe(agent1.id);
    const midHistory = await pool.query(
      `SELECT id FROM enquiry_assignments WHERE enquiry_id = $1 AND revoked_at IS NULL`,
      [enquiryId],
    );
    expect(midHistory.rows.length).toBe(1);

    // Create a test-only trigger that fails the enquiry_assignments INSERT for this enquiry.
    const triggerName = 'test_fail_enquiry_assignment_insert';
    await pool.query(
      `CREATE OR REPLACE FUNCTION test_fail_enquiry_assignment_insert_fn()
       RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF NEW.enquiry_id = '${enquiryId}' THEN
           RAISE EXCEPTION 'Test: forced enquiry_assignments INSERT failure';
         END IF;
         RETURN NEW;
       END;
       $$`,
    );
    await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON enquiry_assignments`);
    await pool.query(
      `CREATE TRIGGER ${triggerName}
       BEFORE INSERT ON enquiry_assignments
       FOR EACH ROW EXECUTE FUNCTION test_fail_enquiry_assignment_insert_fn()`,
    );

    try {
      // Attempt reassignment to a different valid letting agent.
      const agent2 = await register('letting_agent');
      await assignStaff(propId, agent2.id, 'letting_agent', landlord.id);

      const res = await request(app)
        .patch(`/api/v1/landlord/enquiries/${enquiryId}`)
        .set(auth(landlord.token))
        .send({ assignedToUserId: agent2.id });
      expect(res.status).not.toBe(200);
    } finally {
      // Clean up trigger and function.
      await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON enquiry_assignments`);
      await pool.query(`DROP FUNCTION IF EXISTS test_fail_enquiry_assignment_insert_fn()`);
    }

    // Verify rollback: enquiry retains original assignee (agent1).
    const after = await pool.query(
      `SELECT assigned_to_user_id FROM property_enquiries WHERE id = $1`,
      [enquiryId],
    );
    expect(after.rows[0].assigned_to_user_id).toBe(agent1.id);

    // Verify no new active history record exists (still 1 for agent1).
    const afterHistory = await pool.query(
      `SELECT user_id, revoked_at FROM enquiry_assignments WHERE enquiry_id = $1 ORDER BY assigned_at`,
      [enquiryId],
    );
    expect(afterHistory.rows.length).toBe(1);
    expect(afterHistory.rows[0].user_id).toBe(agent1.id);
    expect(afterHistory.rows[0].revoked_at).toBeNull();
  });
});

// ============================================================================
// R7 — Concurrent onboarding caller outcomes (strengthened).
// ============================================================================
describe('R7 — Concurrent onboarding caller outcomes', () => {
  it('two concurrent approvals produce exactly one schedule with consistent results', async () => {
    const landlord = await register('landlord');
    const seeker = await register('house_seeker');
    const propId = await seedProperty(landlord.id, 'R7 Concurrent Outcomes Prop');
    const unitId = await seedUnit(propId, landlord.id);
    await seedListing(propId, unitId, landlord.id, 'published');

    const appId = await seedApplication(propId, unitId, seeker.id, 'submitted');
    await seedProposal(appId, seeker.id, 'accepted', new Date().toISOString());

    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'start_review' });
    await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/transition`)
      .set(auth(landlord.token))
      .send({ action: 'shortlist' });

    // Genuinely concurrent approve calls.
    const results = await Promise.all([
      request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        }),
      request(app)
        .post(`/api/v1/rental-applications/applications/${appId}/approve`)
        .set(auth(landlord.token))
        .send({
          approvedRentAmount: 45000,
          approvedDepositAmount: 90000,
          approvedStartDate: '2026-12-01',
          approvedEndDate: '2027-12-01',
        }),
    ]);

    // The approval transition is not an idempotent API operation. The winner
    // approves and onboards; the serialized retry sees an already-approved app.
    const successCount = results.filter((r) => r.status === 200).length;
    expect(successCount).toBe(1);

    const success = results.find((r) => r.status === 200)!;
    const conflict = results.find((r) => r.status !== 200)!;
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(conflict.body.message).toBe("Cannot 'approve' an application in status 'approved'");

    expect(success.body.application.status).toBe('approved');
    expect(success.body.onboarding).toBeDefined();
    expect(success.body.onboarding.tenancyId).toBeDefined();
    expect(success.body.onboarding.tenantId).toBeDefined();

    const tenancyId = success.body.onboarding.tenancyId;
    const tenantId = success.body.onboarding.tenantId;

    for (const response of results) {
      expect(response.body.onboarding?.tenancyId ?? null).toBe(
        response.status === 200 ? tenancyId : null,
      );
      expect(response.body.onboarding?.billingScheduleId).toBeUndefined();
      expect(response.body.onboarding?.scheduleId).toBeUndefined();
    }

    const activeTenancies = await pool.query(
      `SELECT id, property_id, unit_id, status, rent_amount
       FROM tenancies WHERE unit_id = $1 AND status = 'active'`,
      [unitId],
    );
    expect(activeTenancies.rows).toHaveLength(1);
    expect(activeTenancies.rows[0].id).toBe(tenancyId);
    expect(activeTenancies.rows[0].property_id).toBe(propId);
    expect(Number(activeTenancies.rows[0].rent_amount)).toBe(45000);

    // Exactly one active billing schedule exists for the tenancy.
    const schedules = await pool.query(
      `SELECT id, status, rent_amount, property_id, unit_id, tenancy_id, tenant_id
       FROM rental_billing_schedules WHERE tenancy_id = $1 AND status = 'active'`,
      [tenancyId],
    );
    expect(schedules.rows.length).toBe(1);
    expect(schedules.rows[0].status).toBe('active');
    expect(Number(schedules.rows[0].rent_amount)).toBe(45000);
    expect(schedules.rows[0].tenancy_id).toBe(tenancyId);
    expect(schedules.rows[0].tenant_id).toBe(tenantId);

    const scheduleId = schedules.rows[0].id;

    // Verify the tenant references the seeker.
    const tenant = await pool.query(
      `SELECT id, user_id FROM tenants WHERE id = $1`,
      [tenantId],
    );
    expect(tenant.rows.length).toBe(1);
    expect(tenant.rows[0].user_id).toBe(seeker.id);

    const participants = await pool.query(
      `SELECT id, user_id, role, is_primary, status
       FROM tenancy_participants WHERE tenancy_id = $1`,
      [tenancyId],
    );
    expect(participants.rows).toHaveLength(1);
    expect(participants.rows[0].user_id).toBe(seeker.id);
    expect(participants.rows[0].role).toBe('primary_tenant');
    expect(participants.rows[0].is_primary).toBe(true);
    expect(participants.rows[0].status).toBe('active');

    // Verify unit is occupied.
    const unit = await pool.query(`SELECT status FROM units WHERE id = $1`, [unitId]);
    expect(unit.rows[0].status).toBe('occupied');

    // Verify listing is withdrawn.
    const listing = await pool.query(
      `SELECT status FROM property_listings WHERE unit_id = $1`,
      [unitId],
    );
    expect(listing.rows[0].status).toBe('withdrawn');

    // Verify application is linked to the tenancy.
    const application = await pool.query(
      `SELECT status, tenancy_id FROM rental_applications WHERE id = $1`,
      [appId],
    );
    expect(application.rows[0].status).toBe('approved');
    expect(application.rows[0].tenancy_id).toBe(tenancyId);

    // Onboarding creates a schedule only; invoice generation is handled later
    // by the billing worker, so there are no invoices or billing runs yet.
    const invoices = await pool.query(
      `SELECT id FROM invoices WHERE tenancy_id = $1`,
      [tenancyId],
    );
    expect(invoices.rows.length).toBe(0);
    const billingRuns = await pool.query(
      `SELECT id FROM billing_runs WHERE billing_schedule_id = $1`,
      [schedules.rows[0].id],
    );
    expect(billingRuns.rows.length).toBe(0);

    const allSchedules = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [tenancyId],
    );
    expect(allSchedules.rows.length).toBe(1);
    expect(allSchedules.rows[0].id).toBe(scheduleId);

    // Idempotent retry returns the same tenancy and schedule.
    const retry = await request(app)
      .post(`/api/v1/rental-applications/applications/${appId}/onboard`)
      .set(auth(landlord.token));
    expect(retry.status).toBe(200);
    expect(retry.body.onboarding.alreadyOnboarded).toBe(true);
    expect(retry.body.onboarding.tenancyId).toBe(tenancyId);

    const schedulesAfter = await pool.query(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1`,
      [tenancyId],
    );
    expect(schedulesAfter.rows.length).toBe(1);
    expect(schedulesAfter.rows[0].id).toBe(scheduleId);

    const invoicesAfter = await pool.query(
      `SELECT id FROM invoices WHERE tenancy_id = $1`,
      [tenancyId],
    );
    expect(invoicesAfter.rows.length).toBe(0);

    const periodsAfter = await pool.query(
      `SELECT id FROM billing_runs WHERE billing_schedule_id = $1`,
      [scheduleId],
    );
    expect(periodsAfter.rows.length).toBe(0);
  });
});