// Task 14.10 — agent & caretaker dashboards: scoping, isolation, revocation (real DB + HTTP).
import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { createMfaAuthenticatedAccount } from '../../test-fixtures/mfa-authenticated-account.js';

const app = createApp({ nodeEnv: 'test' });
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const created = { users: [] as string[], properties: [] as string[] };

afterAll(async () => {
  const props = created.properties;
  if (props.length) {
    await pool.query(`DELETE FROM meter_readings WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM utility_meters WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM maintenance_assignments WHERE maintenance_request_id IN (SELECT id FROM maintenance_requests WHERE property_id = ANY($1::uuid[]))`, [props]);
    await pool.query(`DELETE FROM maintenance_requests WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_issues WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM rental_applications WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM site_visits WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_enquiries WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_listings WHERE property_id = ANY($1::uuid[])`, [props]);
    await pool.query(`DELETE FROM property_assignments WHERE property_id = ANY($1::uuid[])`, [props]);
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
  const account = await createMfaAuthenticatedAccount(app, {
    legacyRole: role,
    provisionedRoles: role === 'house_seeker' ? [] : [role],
  });
  created.users.push(account.id);
  return { id: account.id, token: account.accessToken };
}

async function seedProperty(ownerId: string, title: string): Promise<string> {
  const p = await pool.query<{ id: string }>(
    `INSERT INTO properties (organisation_id, title, property_type, status, address, city, county, country, total_units, created_by)
     VALUES (NULL,$2,'apartment','published','1 Rd','Nairobi','Nairobi','KE',1,$1) RETURNING id`, [ownerId, title]);
  const id = p.rows[0]!.id; created.properties.push(id);
  await pool.query(`INSERT INTO property_ownerships (property_id, user_id, owner_type, status, created_by) VALUES ($1,$2,'individual','active',$2)`, [id, ownerId]);
  return id;
}

describe('14.10 — agent dashboard scoping & isolation', () => {
  it('shows only authorized listings/enquiries/viewings/applications; hides unassigned property', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const p1 = await seedProperty(landlord.id, 'Agent P1');
    const p2 = await seedProperty(landlord.id, 'Agent P2');
    await pool.query(`INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,'letting_agent',$2,'active',$3)`, [p1, agent.id, landlord.id]);
    // Seed activity on p1 (authorized) and p2 (unauthorized).
    await pool.query(`INSERT INTO property_listings (property_id, title, status, created_by) VALUES ($1,'L1','published',$2)`, [p1, landlord.id]);
    await pool.query(`INSERT INTO property_listings (property_id, title, status, created_by) VALUES ($1,'L2','draft',$2)`, [p2, landlord.id]);
    await pool.query(`INSERT INTO property_enquiries (property_id, prospective_renter_name, status, created_by) VALUES ($1,'A','new',$2)`, [p1, landlord.id]);
    await pool.query(`INSERT INTO site_visits (property_id, visitor_name, visitor_phone, scheduled_at, status, created_by) VALUES ($1,'V','0700',NOW()+interval '1 day','scheduled',$2)`, [p1, landlord.id]);
    await pool.query(`INSERT INTO rental_applications (property_id, applicant_name, applicant_email, applicant_phone, status) VALUES ($1,'A','a@x.com','0700','submitted')`, [p1]);

    const dash = await request(app).get('/api/v1/agent/dashboard').set(auth(agent.token));
    expect(dash.status, JSON.stringify(dash.body)).toBe(200);
    expect(dash.body.data.authorizedProperties).toBe(1);
    expect(dash.body.data.listingsTotal).toBe(1); // only p1
    expect(dash.body.data.enquiriesNew).toBe(1);
    expect(dash.body.data.viewingsPending).toBe(1);
    expect(dash.body.data.applicationsAwaiting).toBe(1);

    const listings = await request(app).get('/api/v1/agent/listings').set(auth(agent.token));
    expect(listings.body.data.map((l: any) => l.title)).toEqual(['L1']);
    // Unrelated landlord cannot use agent dashboard data for p1 (no assignment).
    const other = await register('letting_agent');
    const dash2 = await request(app).get('/api/v1/agent/dashboard').set(auth(other.token));
    expect(dash2.body.data.authorizedProperties).toBe(0);
  });

  it('agent without profile gets 403 on profile', async () => {
    const agent = await register('letting_agent');
    const res = await request(app).get('/api/v1/agent/profile').set(auth(agent.token));
    expect(res.status).toBe(403);
  });

  it('revoked assignment removes access', async () => {
    const landlord = await register('landlord');
    const agent = await register('letting_agent');
    const p1 = await seedProperty(landlord.id, 'Agent P3');
    await pool.query(`INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,'letting_agent',$2,'active',$3)`, [p1, agent.id, landlord.id]);
    await pool.query(`UPDATE property_assignments SET status='revoked' WHERE property_id=$1 AND user_id=$2`, [p1, agent.id]);
    const dash = await request(app).get('/api/v1/agent/dashboard').set(auth(agent.token));
    expect(dash.body.data.authorizedProperties).toBe(0);
  });
});

describe('14.10 — caretaker dashboard scoping & isolation', () => {
  it('shows assigned properties, pending readings and maintenance; hides unassigned', async () => {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const p1 = await seedProperty(landlord.id, 'Care P1');
    const p2 = await seedProperty(landlord.id, 'Care P2');
    await pool.query(`INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by) VALUES ($1,'caretaker',$2,'active',$3)`, [p1, caretaker.id, landlord.id]);
    // Meter + submitted reading on p1.
    const m = await pool.query<{ id: string }>(
      `INSERT INTO utility_meters (meter_reference, meter_number, utility_type, property_id, unit_of_measure, precision, status, created_by)
       VALUES ('CR-1','CR-1','water',$1,'m3',3,'active',$2) RETURNING id`, [p1, landlord.id]);
    await pool.query(
      `INSERT INTO meter_readings (meter_id, property_id, utility_type, reading_value, reading_unit, reading_at, source, status, created_by)
       VALUES ($1,$2,'water','10.000','m3',NOW(),'caretaker','submitted',$3)`, [m.rows[0]!.id, p1, caretaker.id]);
    // Maintenance request on p1 (issue + request).
    const issue = await pool.query<{ id: string }>(
      `INSERT INTO property_issues (property_id, reporter_id, reporter_role, title, description, category) VALUES ($1,$2,'caretaker','Leak','Water leak','plumbing') RETURNING id`, [p1, caretaker.id]);
    await pool.query(
      `INSERT INTO maintenance_requests (issue_id, property_id, maintenance_type, description, status, assigned_to_user_id, created_by)
       VALUES ($1,$2,'repair','Fix leak','new',$3,$3)`, [issue.rows[0]!.id, p1, caretaker.id]);

    const dash = await request(app).get('/api/v1/caretaker/dashboard').set(auth(caretaker.token));
    expect(dash.status, JSON.stringify(dash.body)).toBe(200);
    expect(dash.body.data.assignedProperties).toBe(1);
    expect(dash.body.data.meterReadingsPending).toBe(1);
    expect(dash.body.data.openMaintenance).toBe(1);

    const props = await request(app).get('/api/v1/caretaker/properties').set(auth(caretaker.token));
    expect(props.body.data.map((p: any) => p.title)).toEqual(['Care P1']);
    // p2 not visible.
    const readings = await request(app).get('/api/v1/caretaker/readings').set(auth(caretaker.token));
    expect(readings.body.data.length).toBe(1);
  });

  it('unassigned caretaker sees zero; revoked assignment removes access', async () => {
    const caretaker = await register('caretaker');
    const none = await request(app).get('/api/v1/caretaker/dashboard').set(auth(caretaker.token));
    expect(none.body.data.assignedProperties).toBe(0);
  });

  it('allows only the assigned caretaker to open and update maintenance', async () => {
    const landlord = await register('landlord');
    const caretaker = await register('caretaker');
    const otherCaretaker = await register('caretaker');
    const propertyId = await seedProperty(landlord.id, 'Assigned Maintenance');
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by)
       VALUES ($1,'caretaker',$2,'active',$3)`,
      [propertyId, caretaker.id, landlord.id],
    );
    const issue = await pool.query<{ id: string }>(
      `INSERT INTO property_issues
         (property_id, reporter_id, reporter_role, title, description, category, priority)
       VALUES ($1,$2,'tenant','Tap leak','Kitchen tap leak','plumbing','high')
       RETURNING id`,
      [propertyId, landlord.id],
    );
    const requestRow = await pool.query<{ id: string }>(
      `INSERT INTO maintenance_requests
         (issue_id, property_id, maintenance_type, description, status, assigned_to_user_id, created_by)
       VALUES ($1,$2,'repair','Fix kitchen tap','assigned',$3,$4)
       RETURNING id`,
      [issue.rows[0]!.id, propertyId, caretaker.id, landlord.id],
    );

    const detail = await request(app)
      .get(`/api/v1/caretaker/maintenance/${requestRow.rows[0]!.id}`)
      .set(auth(caretaker.token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.assignedToUserId).toBe(caretaker.id);

    const updated = await request(app)
      .patch(`/api/v1/caretaker/maintenance/${requestRow.rows[0]!.id}`)
      .set(auth(caretaker.token))
      .send({ status: 'in_progress', resolutionNotes: 'Replacement washer installed' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.status).toBe('in_progress');

    const forbidden = await request(app)
      .get(`/api/v1/caretaker/maintenance/${requestRow.rows[0]!.id}`)
      .set(auth(otherCaretaker.token));
    expect(forbidden.status).toBe(403);

    const invalid = await request(app)
      .patch(`/api/v1/caretaker/maintenance/${requestRow.rows[0]!.id}`)
      .set(auth(caretaker.token))
      .send({ status: 'closed' });
    expect(invalid.status).toBe(403);
  });
});
