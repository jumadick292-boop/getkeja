// Rental onboarding handoff.
//
// Idempotent, concurrency-safe transition from an APPROVED application to a
// real tenancy + tenant record. This is the ONLY place an application creates a
// tenant — and only when the application is already approved. Submitting an
// application, an enquiry, a site visit, or accepting a proposal never creates
// a tenant.
//
// Guarantees:
//  - Never creates a tenant/tenancy unless application.status = 'approved'.
//  - Idempotent: if the application already carries a tenancy_id, the existing
//    tenancy is returned (safe to retry).
//  - Race-safe: serialises on the application row, then the unit row, so two
//    concurrent approvals/onboardings for the same unit cannot both succeed.

import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { ConflictError, HttpError, NotFoundError } from '../../shared/errors.js';
import { transaction } from '../../db/tx.js';
import { findApplication, hasCompetingApproved } from './rental-application.repository.js';

export interface OnboardingResult {
  alreadyOnboarded: boolean;
  tenancyId: string;
  tenantId: string;
  unitId: string;
  studentRoomId: string | null;
  studentBedId: string | null;
}

function isRentableUnitStatus(status: string): boolean {
  return status === 'vacant';
}

async function createTenancyRow(
  client: PoolClient,
  data: {
    propertyId: string;
    unitId: string;
    studentRoomId: string | null;
    studentBedId: string | null;
    startDate: Date;
    endDate: Date | null;
    rentAmount: number;
    depositAmount: number;
    termsAcceptedAt: Date;
    createdBy: string;
  },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO tenancies
       (id, property_id, unit_id, student_room_id, student_bed_id,
        tenancy_type, status, start_date, end_date,
        notice_period_days, rent_amount, deposit_amount, deposit_paid, rent_due_day, terms_accepted_at, created_by)
     VALUES ($1, $2, $3, $4, $5, 'residential', 'active', $6, $7, 30, $8, $9, FALSE, 1, $10, $11)
     RETURNING id`,
    [
      randomUUID(),
      data.propertyId,
      data.unitId,
      data.studentRoomId,
      data.studentBedId,
      data.startDate,
      data.endDate,
      data.rentAmount,
      data.depositAmount,
      data.termsAcceptedAt,
      data.createdBy,
    ],
  );
  return result.rows[0]!.id;
}

async function createTenantRow(
  client: PoolClient,
  data: {
    userId: string | null;
    propertyId: string;
    unitId: string;
    tenancyId: string;
    fullName: string;
    email: string | null;
    phone: string;
    employerName: string | null;
    employerContact: string | null;
    monthlyIncome: number | null;
    previousLandlordName: string | null;
    previousLandlordContact: string | null;
    moveInDate: Date | null;
    createdBy: string;
  },
): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO tenants
       (user_id, property_id, unit_id, tenancy_id, full_name, email, phone,
        employer_name, employer_contact, monthly_income,
        previous_landlord_name, previous_landlord_contact, move_in_date, status, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'active', $14)
     RETURNING id`,
    [
      data.userId,
      data.propertyId,
      data.unitId,
      data.tenancyId,
      data.fullName,
      data.email,
      data.phone,
      data.employerName,
      data.employerContact,
      data.monthlyIncome,
      data.previousLandlordName,
      data.previousLandlordContact,
      data.moveInDate,
      data.createdBy,
    ],
  );
  return result.rows[0]!.id;
}

/**
 * Create (or return the existing) tenancy + tenant for an approved application.
 * Throws if the application is not approved, or if the unit is unavailable due
 * to a competing approval / existing active tenancy.
 */
export async function initiateOnboarding(
  applicationId: string,
  actorId: string,
): Promise<OnboardingResult> {
  return transaction((client) =>
    initiateOnboardingWithClient(client, applicationId, actorId),
  );
}

export async function initiateOnboardingWithClient(
  client: PoolClient,
  applicationId: string,
  actorId: string,
): Promise<OnboardingResult> {
  const application = await findApplication(client, applicationId, true);
  if (!application) throw new NotFoundError('Application not found');

  if (application.status !== 'approved') {
    throw new ConflictError('Only approved applications can be onboarded');
  }

  // Idempotent: onboarding already completed.
  if (application.tenancyId) {
    const existingTenant = await client.query<{ id: string }>(
      `SELECT id FROM tenants WHERE tenancy_id = $1 LIMIT 1`,
      [application.tenancyId],
    );
    return {
      alreadyOnboarded: true,
      tenancyId: application.tenancyId,
      tenantId: existingTenant.rows[0]?.id ?? '',
      unitId: application.unitId ?? '',
      studentRoomId: application.studentRoomId,
      studentBedId: application.studentBedId,
    };
  }

  if (!application.unitId) {
    throw new HttpError('A unit is required to onboard an application into a tenancy', 400);
  }

  // Precondition: an accepted/confirmed proposal must be linked to this
  // application. The seeker's acceptance of the proposal constitutes agreement
  // to the rental terms (rent, deposit, dates), which is the terms-acceptance
  // gate before a tenancy can be created.
  const acceptedProposal = await client.query<{ id: string; accepted_at: Date | null }>(
    `SELECT id, accepted_at FROM rental_proposals
     WHERE rental_application_id = $1
       AND status IN ('accepted', 'confirmed')
     ORDER BY accepted_at DESC NULLS LAST, created_at DESC
     LIMIT 1`,
    [applicationId],
  );
  if (acceptedProposal.rows.length === 0) {
    throw new ConflictError(
      'Cannot onboard: no accepted or confirmed proposal linked to this application',
    );
  }
  const termsAcceptedAt = acceptedProposal.rows[0]!.accepted_at ?? new Date();

  // Lock the unit so competing onboardings/approvals for the same unit serialise.
  const unit = await client.query<{ status: string }>(
    `SELECT status FROM units WHERE id = $1 FOR UPDATE`,
    [application.unitId],
  );
  if (!unit.rows[0]) throw new NotFoundError('Unit not found');
  if (!isRentableUnitStatus(unit.rows[0].status)) {
    throw new ConflictError('This unit is no longer available for tenancy onboarding');
  }

  // Guard against a competing approved application for the same unit.
  if (await hasCompetingApproved(client, application.unitId, application.id)) {
    throw new ConflictError('Another application is already approved for this unit');
  }

  // Guard against onboarding into a unit that already has an active tenancy.
  const activeTenancy = await client.query<{ id: string }>(
    `SELECT id FROM tenancies WHERE unit_id = $1 AND status = 'active' LIMIT 1`,
    [application.unitId],
  );
  if (activeTenancy.rows[0]) {
    throw new ConflictError('This unit already has an active tenancy');
  }

  const rentAmount = Number(application.approvedRentAmount ?? application.proposedRentAmount ?? 0);
  const depositAmount = Number(application.approvedDepositAmount ?? 0);
  const startDate =
    application.approvedStartDate ?? application.preferredStartDate ?? new Date();
  const endDate = application.approvedEndDate ?? application.preferredEndDate ?? null;

  const tenancyId = await createTenancyRow(client, {
    propertyId: application.propertyId,
    unitId: application.unitId,
    studentRoomId: application.studentRoomId,
    studentBedId: application.studentBedId,
    startDate: new Date(startDate),
    endDate: endDate ? new Date(endDate) : null,
    rentAmount,
    depositAmount,
    termsAcceptedAt,
    createdBy: actorId,
  });

  const tenantId = await createTenantRow(client, {
    userId: application.userId,
    propertyId: application.propertyId,
    unitId: application.unitId,
    tenancyId,
    fullName: application.applicantName,
    email: application.applicantEmail || null,
    phone: application.applicantPhone || '',
    employerName: application.employerName,
    employerContact: application.employerContact,
    monthlyIncome: application.monthlyIncome,
    previousLandlordName: application.previousLandlordName,
    previousLandlordContact: application.previousLandlordContact,
    moveInDate: new Date(startDate),
    createdBy: actorId,
  });

  if (depositAmount > 0) {
    await client.query(
      `INSERT INTO tenant_deposits
         (tenant_id, tenancy_id, property_id, unit_id, expected_amount,
          received_amount, outstanding_amount, currency, status, created_by)
       VALUES ($1, $2, $3, $4, $5, 0, $5, 'KES', 'expected', $6)
       ON CONFLICT (tenancy_id) WHERE tenancy_id IS NOT NULL DO NOTHING`,
      [tenantId, tenancyId, application.propertyId, application.unitId, depositAmount, actorId],
    );
  }

  // Seed the primary-tenant participant so the approved tenant is authorized
  // on the tenancy immediately (billing schedule creation, tenancy access,
  // notices). Transactional + idempotent: the unit row lock above serialises
  // concurrent onboardings, and the NOT EXISTS guard makes a retry a no-op.
  const existingParticipant = await client.query<{ id: string }>(
    `SELECT id FROM tenancy_participants
      WHERE tenancy_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1`,
    [tenancyId, application.userId],
  );
  if (existingParticipant.rows.length === 0 && application.userId) {
    const participant = await client.query<{ id: string }>(
      `INSERT INTO tenancy_participants
         (tenancy_id, user_id, full_name, email, phone, role, is_primary, status, added_by)
       VALUES ($1, $2, $3, $4, $5, 'primary_tenant', TRUE, 'active', $6)
       RETURNING id`,
      [
        tenancyId,
        application.userId,
        application.applicantName,
        application.applicantEmail || null,
        application.applicantPhone || null,
        actorId,
      ],
    );
    await client.query(
      `INSERT INTO tenancy_participant_history
         (participant_id, tenancy_id, action, new_role, new_status, changed_by)
       VALUES ($1, $2, 'added', 'primary_tenant', 'active', $3)`,
      [participant.rows[0]!.id, tenancyId, actorId],
    );
  }

  // The unit becomes explicitly occupied only at onboarding (not at approval,
  // not at application submission).
  const occupied = await client.query<{ id: string }>(
    `UPDATE units
        SET status = 'occupied', updated_at = NOW()
      WHERE id = $1 AND status = 'vacant'
      RETURNING id`,
    [application.unitId],
  );
  if (!occupied.rows[0]) {
    throw new ConflictError('This unit was no longer available during onboarding');
  }

  // Withdraw any published listings advertising this unit so it is no longer
  // shown as available to house seekers once the tenancy is active.
  await client.query(
    `UPDATE property_listings
      SET status = 'withdrawn', updated_by = $2, updated_at = NOW(), withdrawn_at = NOW()
     WHERE unit_id = $1
       AND status = 'published'
       AND EXISTS (
         SELECT 1 FROM units u
          WHERE u.id = $1 AND u.status = 'occupied'
       )`,
    [application.unitId, actorId],
  );

  // Link the application to the tenancy (does not change status → no history row).
  await client.query(
    `UPDATE rental_applications SET tenancy_id = $1, updated_by = $2 WHERE id = $3`,
    [tenancyId, actorId, applicationId],
  );

  // Create initial billing schedule exactly once (idempotent: skip if one
  // already exists for this tenancy). Uses ON CONFLICT on the partial unique
  // index uq_billing_schedules_active_tenancy (tenancy_id WHERE status='active')
  // to avoid check-then-act races. The conflict target must match the partial
  // index including its predicate.
  const scheduleId = randomUUID();
  const startDateStr = new Date(startDate).toISOString();
  const insertResult = await client.query(
    `INSERT INTO rental_billing_schedules
       (id, property_id, unit_id, tenancy_id, tenant_id, rent_amount, currency,
        billing_frequency, billing_day, first_billing_date, next_billing_date,
        due_day_of_month, grace_period_days, status, effective_date,
        created_by, approved_by, approved_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'KES', 'monthly', 1, $7, $7, 1, 0, 'active', $7, $8, $8, NOW())
     ON CONFLICT (tenancy_id) WHERE (status = 'active') DO NOTHING
     RETURNING id`,
    [
      scheduleId,
      application.propertyId,
      application.unitId,
      tenancyId,
      tenantId,
      rentAmount,
      startDateStr,
      actorId,
    ],
  );
  if (insertResult.rows.length === 0) {
    // Another concurrent onboarding won the race; fetch the active schedule id.
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM rental_billing_schedules WHERE tenancy_id = $1 AND status = 'active' LIMIT 1`,
      [tenancyId],
    );
    if (existing.rows.length === 0) {
      // No active schedule exists despite the conflict — this should not happen
      // with a correct unique index, but fail loudly rather than silently continue.
      throw new HttpError('Failed to create or retrieve billing schedule for tenancy', 500);
    }
  }

  return {
    alreadyOnboarded: false,
    tenancyId,
    tenantId,
    unitId: application.unitId,
    studentRoomId: application.studentRoomId,
    studentBedId: application.studentBedId,
  };
}