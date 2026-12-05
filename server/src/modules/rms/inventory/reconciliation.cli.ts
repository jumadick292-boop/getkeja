#!/usr/bin/env node
import { Pool } from 'pg';

type TargetKind = 'disposable-test' | 'developer' | 'staging' | 'production';

interface CliOptions {
  targetKind: TargetKind;
  confirmation: string;
}

const targetKinds = new Set<TargetKind>(['disposable-test', 'developer', 'staging', 'production']);

function parseOptions(args: string[]): CliOptions {
  let targetKind: string | undefined;
  let confirmation: string | undefined;
  for (let i = 0; i < args.length; i += 1) {
    const option = args[i];
    if (option === '--target-kind') targetKind = args[++i];
    else if (option === '--confirm') confirmation = args[++i];
    else throw new Error(`Unknown option: ${option}`);
  }
  if (!targetKind || !targetKinds.has(targetKind as TargetKind)) {
    throw new Error('Select --target-kind disposable-test|developer|staging|production explicitly');
  }
  if (!confirmation) throw new Error('Explicit --confirm host:port/database is required');
  return { targetKind: targetKind as TargetKind, confirmation };
}

function targetIdentity(databaseUrl: string): string {
  const parsed = new URL(databaseUrl);
  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''));
  if (!parsed.hostname || !database) throw new Error('DATABASE_URL must identify a host and database');
  const port = parsed.port || '5432';
  return `${parsed.hostname}:${port}/${database}`;
}

const reconciliationSql = `
WITH
room_map AS (
  SELECT sr.id, sr.property_id, sr.inventory_unit_id,
         piu.id AS matched_inventory_id, piu.property_id AS inventory_property_id,
         piu.status AS inventory_status, piu.category AS inventory_category,
         piu.rms_unit_id, u.property_id AS rms_property_id,
         piu.id IS NOT NULL AND piu.property_id = sr.property_id
           AND piu.category = 'student' AND piu.status = 'active'
           AND piu.rms_unit_id IS NOT NULL AND u.id IS NOT NULL
           AND u.property_id = sr.property_id AS valid
    FROM student_rooms sr
    LEFT JOIN property_inventory_units piu ON piu.id = sr.inventory_unit_id
    LEFT JOIN units u ON u.id = piu.rms_unit_id
),
bed_map AS (
  SELECT b.id, b.property_id, b.room_id, b.inventory_unit_id,
         piu.id AS matched_inventory_id, piu.property_id AS inventory_property_id,
         piu.status AS inventory_status, piu.category AS inventory_category,
         piu.rms_unit_id, u.property_id AS rms_property_id,
         b.property_id = sr.property_id AND piu.id IS NOT NULL
           AND piu.property_id = b.property_id AND piu.category = 'student'
           AND piu.status = 'active' AND piu.rms_unit_id IS NOT NULL
           AND u.id IS NOT NULL AND u.property_id = b.property_id AS valid
    FROM student_beds b
    JOIN student_rooms sr ON sr.id = b.room_id
    LEFT JOIN property_inventory_units piu ON piu.id = b.inventory_unit_id
    LEFT JOIN units u ON u.id = piu.rms_unit_id
),
room_occupancy AS (
  SELECT sr.id, sr.property_id, sr.status, sr.occupied_beds,
         COUNT(b.id) FILTER (WHERE b.status = 'occupied')::integer AS occupied_bed_rows
    FROM student_rooms sr
    LEFT JOIN student_beds b ON b.room_id = sr.id
   GROUP BY sr.id, sr.property_id, sr.status, sr.occupied_beds
),
duplicate_mappings AS (
  SELECT rms_unit_id
    FROM property_inventory_units
   WHERE category = 'student' AND status = 'active' AND rms_unit_id IS NOT NULL
   GROUP BY rms_unit_id
  HAVING COUNT(*) > 1
),
metrics AS (
  SELECT 'student_rooms_total' AS metric, COUNT(*)::bigint AS value FROM student_rooms
  UNION ALL SELECT 'student_beds_total', COUNT(*) FROM student_beds
  UNION ALL SELECT 'rooms_with_valid_mapping', COUNT(*) FROM room_map WHERE valid
  UNION ALL SELECT 'beds_with_valid_mapping', COUNT(*) FROM bed_map WHERE valid
  UNION ALL SELECT 'rooms_missing_mapping', COUNT(*) FROM room_map WHERE inventory_unit_id IS NULL
  UNION ALL SELECT 'beds_missing_mapping', COUNT(*) FROM bed_map WHERE inventory_unit_id IS NULL
  UNION ALL SELECT 'rooms_invalid_mapping', COUNT(*) FROM room_map
    WHERE inventory_unit_id IS NOT NULL AND NOT valid
  UNION ALL SELECT 'beds_invalid_mapping', COUNT(*) FROM bed_map
    WHERE inventory_unit_id IS NOT NULL AND NOT valid
  UNION ALL SELECT 'cross_property_mappings', COUNT(*) FROM (
    SELECT id FROM room_map
     WHERE inventory_unit_id IS NOT NULL
       AND (inventory_property_id IS DISTINCT FROM property_id OR rms_property_id IS DISTINCT FROM property_id)
    UNION ALL
    SELECT id FROM bed_map
     WHERE inventory_unit_id IS NOT NULL
       AND (inventory_property_id IS DISTINCT FROM property_id OR rms_property_id IS DISTINCT FROM property_id)
  ) cross_property
  UNION ALL SELECT 'duplicate_active_student_rms_mappings', COUNT(*) FROM duplicate_mappings
  UNION ALL SELECT 'ambiguous_room_inventory_mappings', COUNT(*) FROM (
    SELECT sr.id
      FROM student_rooms sr
      JOIN property_inventory_units piu
        ON piu.property_id = sr.property_id AND piu.category = 'student' AND piu.status = 'active'
       AND piu.label = COALESCE(sr.room_number, '')
     WHERE sr.inventory_unit_id IS NULL
     GROUP BY sr.id
    HAVING COUNT(*) > 1
  ) ambiguous_rooms
  UNION ALL SELECT 'ambiguous_bed_inventory_mappings', COUNT(*) FROM (
    SELECT b.id
      FROM student_beds b
      JOIN student_rooms sr ON sr.id = b.room_id
      JOIN property_inventory_units piu
        ON piu.property_id = b.property_id AND piu.category = 'student'
       AND piu.status = 'active' AND piu.label = COALESCE(b.label, '')
     WHERE b.inventory_unit_id IS NULL
     GROUP BY b.id
    HAVING COUNT(*) > 1
  ) ambiguous_beds
  UNION ALL SELECT 'occupied_rooms', COUNT(*) FROM room_occupancy WHERE status = 'occupied'
  UNION ALL SELECT 'occupied_beds', COUNT(*) FROM student_beds WHERE status = 'occupied'
  UNION ALL SELECT 'room_occupancy_counter_mismatches', COUNT(*) FROM room_occupancy
    WHERE occupied_beds <> occupied_bed_rows
  UNION ALL SELECT 'active_student_linked_tenancies', COUNT(*) FROM tenancies
    WHERE status = 'active' AND (student_room_id IS NOT NULL OR student_bed_id IS NOT NULL)
  UNION ALL SELECT 'pending_student_applications', COUNT(*) FROM rental_applications
    WHERE (student_room_id IS NOT NULL OR student_bed_id IS NOT NULL)
      AND status NOT IN ('approved', 'rejected', 'withdrawn', 'expired')
  UNION ALL SELECT 'approved_student_applications_missing_tenancy', COUNT(*) FROM rental_applications
    WHERE (student_room_id IS NOT NULL OR student_bed_id IS NOT NULL)
      AND status = 'approved' AND tenancy_id IS NULL
  UNION ALL SELECT 'application_tenancy_identity_mismatches', COUNT(*) FROM rental_applications a
    JOIN tenancies t ON t.id = a.tenancy_id
   WHERE (a.student_room_id IS NOT NULL OR a.student_bed_id IS NOT NULL)
     AND (t.property_id <> a.property_id OR t.unit_id IS DISTINCT FROM a.unit_id
       OR t.student_room_id IS DISTINCT FROM a.student_room_id
       OR t.student_bed_id IS DISTINCT FROM a.student_bed_id)
  UNION ALL SELECT 'records_eligible_for_backfill_without_external_authoritative_map', 0::bigint
)
SELECT metric, value FROM metrics ORDER BY metric`;

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Set DATABASE_URL to the explicitly selected reconciliation target');
  const identity = targetIdentity(connectionString);
  if (identity !== options.confirmation) {
    throw new Error(`Target confirmation mismatch. Pass --confirm '${identity}' for the selected database.`);
  }

  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN READ ONLY');
    const database = await client.query<{ currentDatabase: string; currentUser: string }>(
      'SELECT current_database() AS "currentDatabase", current_user AS "currentUser"',
    );
    const result = await client.query<{ metric: string; value: string }>(reconciliationSql);
    await client.query('COMMIT');
    console.log(JSON.stringify({
      targetKind: options.targetKind,
      target: identity,
      database: database.rows[0]?.currentDatabase,
      inspectedAs: database.rows[0]?.currentUser,
      mode: 'read-only',
      metrics: result.rows.map((row) => ({ metric: row.metric, count: Number(row.value) })),
      backfillNote: 'Authoritative mappings must be supplied and approved separately. Labels and names are never used to backfill.',
    }, null, 2));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Student inventory reconciliation failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
