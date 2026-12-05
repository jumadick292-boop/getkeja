import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { pool } from '../../db/pool.js';
import { transaction } from '../../db/tx.js';
import * as repo from './wallet.repository.js';
import * as service from './wallet.service.js';
import { walletInvoiceReceivableAccount } from '../rms/finance/ledger.repository.js';

const app = createApp({ nodeEnv: 'test' });
const created = { users: [] as string[], properties: [] as string[], organisations: [] as string[] };

afterAll(async () => {
  await pool.query(`TRUNCATE wallet_ledger_entries RESTART IDENTITY CASCADE`);
  await pool.query(`TRUNCATE wallet_accounts RESTART IDENTITY CASCADE`);
  await pool.query(`DELETE FROM specialized_profiles WHERE user_id = ANY($1::uuid[])`, [created.users]);
  await pool.query(`DELETE FROM property_ownerships WHERE property_id = ANY($1::uuid[])`, [created.properties]);
  await pool.query(`DELETE FROM organisation_members WHERE organisation_id = ANY($1::uuid[]) OR user_id = ANY($2::uuid[])`, [created.organisations, created.users]);
  await pool.query(`DELETE FROM properties WHERE id = ANY($1::uuid[])`, [created.properties]);
  await pool.query(`DELETE FROM organisations WHERE id = ANY($1::uuid[])`, [created.organisations]);
  for (const userId of created.users) {
    await pool.query(`DELETE FROM user_roles WHERE user_id=$1`, [userId]);
    await pool.query(`DELETE FROM users WHERE id=$1`, [userId]);
  }
});

async function registerUser(role: string) {
  const email = `wallet_${role}_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password123';
  const reg = await request(app).post('/api/auth/register/email').send({
    firstName: 'Wallet', lastName: 'Tester', email, password, role, termsAccepted: true,
  });
  expect(reg.status, JSON.stringify(reg.body)).toBe(201);
  await pool.query(`UPDATE user_login_identities SET verified_at=NOW() WHERE identifier=$1 AND provider='email'`, [email]);
  await pool.query(`UPDATE users SET email_verified=TRUE, account_status='active', mfa_enrollment_required=FALSE WHERE email=$1`, [email]);
  const user = await pool.query<{ id: string }>(`SELECT id FROM users WHERE email=$1`, [email]);
  const userId = user.rows[0]!.id;
  created.users.push(userId);
  await pool.query(`INSERT INTO user_roles (user_id, role_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [userId, role]);
  await pool.query(
    `INSERT INTO role_assignments (user_id,role_id,scope,assigned_by)
     VALUES ($1,$2,'global',$1)
     ON CONFLICT DO NOTHING`,
    [userId, role],
  );
  return userId;
}

async function makeProperty(ownerId: string) {
  const property = await pool.query<{ id: string }>(
    `INSERT INTO properties (title, property_type, address, city, county, created_by)
     VALUES ('Wallet Test','apartment','1 Wallet Rd','Nairobi','Nairobi',$1) RETURNING id`,
    [ownerId],
  );
  created.properties.push(property.rows[0]!.id);
  return property.rows[0]!.id;
}

describe('wallet ownership foundation', () => {
  it('classifies rental and marketplace invoice receivables separately', () => {
    expect(walletInvoiceReceivableAccount(null, null)).toBe('RENTAL_RECEIVABLE');
    expect(walletInvoiceReceivableAccount('job-id', null)).toBe('MARKETPLACE_AR');
    expect(walletInvoiceReceivableAccount(null, 'request-id')).toBe('MARKETPLACE_AR');
  });
  it('creates one customer wallet owned only by the authenticated user', async () => {
    const userId = await registerUser('tenant');
    const first = await service.customerWallet(userId);
    const second = await service.customerWallet(userId);
    expect(first.account.id).toBe(second.account.id);
    expect(first.account.ownerType).toBe('user');
    expect(first.account.ownerUserId).toBe(userId);
    expect(first.account.purpose).toBe('customer');

    const count = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text n FROM wallet_accounts WHERE owner_user_id=$1 AND purpose='customer'`,
      [userId],
    );
    expect(count.rows[0]!.n).toBe('1');
  });

  it('creates an individual provider wallet for an individual approved provider', async () => {
    const userId = await registerUser('individual_mover');
    await pool.query(
      `INSERT INTO specialized_profiles (user_id, profile_category, verification_status)
       VALUES ($1,'moving_service_provider','approved')`,
      [userId],
    );
    const wallet = await service.providerWallet(userId);
    expect(wallet.account.ownerType).toBe('user');
    expect(wallet.account.ownerUserId).toBe(userId);
  });

  it('creates an organisation-owned provider wallet without personal provider ownership', async () => {
    const userId = await registerUser('moving_company');
    const org = await pool.query<{ id: string }>(
      `INSERT INTO organisations (name, slug, type, is_verified)
       VALUES ('Wallet Org','wallet-org-' || substr(gen_random_uuid()::text,1,8),'moving_company',TRUE)
       RETURNING id`,
    );
    const orgId = org.rows[0]!.id;
    created.organisations.push(orgId);
    await pool.query(
      `INSERT INTO organisation_members (organisation_id,user_id,role,status)
       VALUES ($1,$2,'owner','active')`,
      [orgId, userId],
    );
    await pool.query(
      `INSERT INTO role_assignments (user_id,role_id,scope,organization_id,assigned_by)
       VALUES ($1,'organization_owner','organization',$2,$1)`,
      [userId, orgId],
    );
    await pool.query(
      `INSERT INTO specialized_profiles (user_id, organisation_id, profile_category, verification_status)
       VALUES ($1,$2,'moving_service_provider','approved')`,
      [userId, orgId],
    );
    const wallet = await service.providerWallet(userId);
    expect(wallet.account.ownerType).toBe('organisation');
    expect(wallet.account.ownerOrganisationId).toBe(orgId);
  });

  it('derives a property wallet from individual ownership and rejects a manager-only caller', async () => {
    const ownerId = await registerUser('landlord');
    const managerId = await registerUser('property_manager');
    const propertyId = await makeProperty(ownerId);
    await pool.query(
      `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, is_verified, created_by)
       VALUES ($1,'individual',$2,100,'active',TRUE,$2)`,
      [propertyId, ownerId],
    );
    await pool.query(
      `INSERT INTO property_assignments (property_id, assignment_type, user_id, status, assigned_by)
       VALUES ($1,'property_manager',$2,'active',$3)`,
      [propertyId, managerId, ownerId],
    );
    expect((await service.propertyOwnerWallet(ownerId, propertyId)).account.ownerUserId).toBe(ownerId);
    await expect(service.propertyOwnerWallet(managerId, propertyId)).rejects.toThrow(/not the individual property owner/i);
  });

  it('fails closed for joint property ownership', async () => {
    const ownerId = await registerUser('landlord');
    const propertyId = await makeProperty(ownerId);
    await pool.query(
      `INSERT INTO property_ownerships (property_id, owner_type, user_id, ownership_share, status, is_verified, created_by)
       VALUES ($1,'joint',$2,50,'active',TRUE,$2)`,
      [propertyId, ownerId],
    );
    await expect(service.propertyOwnerWallet(ownerId, propertyId)).rejects.toThrow(/unsupported/i);
  });

  it('keeps pending and available balances separate and rejects duplicate source entries', async () => {
    const userId = await registerUser('tenant');
    const wallet = await service.customerWallet(userId);
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'credit',
      balanceClass: 'pending',
      amountMinor: 2500n,
      transactionType: 'provider_fulfilment_pending',
      sourceType: 'test',
      sourceEventId: 'pending-1',
    }));
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 1000n,
      transactionType: 'settlement',
      sourceType: 'test',
      sourceEventId: 'available-1',
    }));
    const summary = await service.customerWallet(userId);
    expect(summary.pendingMinor).toBe('2500');
    expect(summary.availableMinor).toBe('1000');
    const duplicate = await transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 1000n,
      transactionType: 'settlement',
      sourceType: 'test',
      sourceEventId: 'available-1',
    }));
    expect(duplicate).toBeNull();
  });

  it('rejects negative available balances and posted-entry mutation', async () => {
    const userId = await registerUser('tenant');
    const wallet = await service.customerWallet(userId);
    await expect(transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'debit',
      balanceClass: 'available',
      amountMinor: 1n,
      transactionType: 'unsupported_debit',
      sourceType: 'test',
      sourceEventId: 'negative-1',
    }))).rejects.toThrow(/cannot be negative|Insufficient wallet/i);

    await transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 100n,
      transactionType: 'test_credit',
      sourceType: 'test',
      sourceEventId: 'immutable-1',
    }));
    await expect(pool.query(
      `UPDATE wallet_ledger_entries SET amount=99 WHERE source_event_id='immutable-1'`,
    )).rejects.toThrow(/append-only/i);
  });

  it('uses compensating debit entries rather than signed correction entries', async () => {
    const userId = await registerUser('tenant');
    const wallet = await service.customerWallet(userId);
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'credit',
      balanceClass: 'available',
      amountMinor: 500n,
      transactionType: 'test_credit',
      sourceType: 'test',
      sourceEventId: 'correction-credit',
    }));
    await transaction((client) => repo.postEntry(client, {
      walletAccountId: wallet.account.id,
      direction: 'debit',
      balanceClass: 'available',
      amountMinor: 200n,
      transactionType: 'compensating_correction',
      sourceType: 'test',
      sourceEventId: 'correction-debit',
    }));
    const summary = await service.customerWallet(userId);
    expect(summary.availableMinor).toBe('300');
  });

  it('rejects direct database debit entries that exceed available balance', async () => {
    const userId = await registerUser('tenant');
    const wallet = await service.customerWallet(userId);
    await pool.query(
      `INSERT INTO wallet_ledger_entries (
         wallet_account_id,direction,balance_class,amount,currency,transaction_type,
         source_type,source_event_id
       ) VALUES ($1,'credit','available',100,'KES','test','test','direct-credit')`,
      [wallet.account.id],
    );
    await expect(pool.query(
      `INSERT INTO wallet_ledger_entries (
         wallet_account_id,direction,balance_class,amount,currency,transaction_type,
         source_type,source_event_id
       ) VALUES ($1,'debit','available',101,'KES','test','test','direct-negative')`,
      [wallet.account.id],
    )).rejects.toThrow(/Insufficient wallet available balance/i);
  });
});
