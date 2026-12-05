import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
}));

vi.mock('../../db/pool.js', () => ({
  pool: { query: mocks.query },
}));

import {
  createAuthorizationAuditEvent,
  getAuthorizationAuditEvents,
} from './auth.repository.js';
import { auditQuerySchema } from './auth.schema.js';

describe('authorization audit repository schema contract', () => {
  afterEach(() => {
    mocks.query.mockReset();
  });

  it('validates every supported HTTP audit filter and pagination field', () => {
    const parsed = auditQuerySchema.parse({
      userId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      action: 'role_updated',
      decision: 'deny',
      permissionId: 'admin.roles.manage',
      resourceType: 'role',
      resourceId: '33333333-3333-4333-8333-333333333333',
      organizationId: '44444444-4444-4444-8444-444444444444',
      fromDate: '2026-03-01T00:00:00.000Z',
      toDate: '2026-03-02T00:00:00.000Z',
      limit: '51',
      offset: '100',
    });

    expect(parsed).toMatchObject({
      userId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      action: 'role_updated',
      decision: 'deny',
      permissionId: 'admin.roles.manage',
      resourceType: 'role',
      resourceId: '33333333-3333-4333-8333-333333333333',
      organizationId: '44444444-4444-4444-8444-444444444444',
      fromDate: '2026-03-01T00:00:00.000Z',
      toDate: '2026-03-02T00:00:00.000Z',
      limit: 51,
      offset: 100,
    });
  });

  it('inserts audit context using migration-backed columns', async () => {
    mocks.query.mockResolvedValue({ rows: [{}] });

    await createAuthorizationAuditEvent({
      userId: 'user-id',
      sessionId: 'session-id',
      organizationId: 'organization-id',
      action: 'property.view',
      resourceType: 'property',
      resourceId: 'resource-id',
      permission: 'property.view',
      allowed: true,
      ipAddress: '127.0.0.1',
      userAgent: 'test',
      metadata: { reason: 'granted' },
    });

    const [sql, values] = mocks.query.mock.calls[0]!;
    expect(sql).toContain(
      '(id, user_id, session_id, decision, permission_id, resource_type, resource_id, organization_id, ip_address, user_agent, metadata)',
    );
    expect(sql).not.toContain('INSERT INTO authorization_audit (id, user_id, action');
    expect(sql).not.toContain('permission, allowed');
    expect(values).toEqual([
      expect.any(String),
      'user-id',
      'session-id',
      'allow',
      'property.view',
      'property',
      'resource-id',
      'organization-id',
      '127.0.0.1',
      'test',
      JSON.stringify({ reason: 'granted', action: 'property.view' }),
    ]);
  });

  it('filters every supported audit field and applies the requested page', async () => {
    mocks.query.mockResolvedValue({ rows: [] });
    const fromDate = new Date('2026-03-01T00:00:00.000Z');
    const toDate = new Date('2026-03-02T00:00:00.000Z');

    await getAuthorizationAuditEvents({
      userId: 'user-id',
      sessionId: 'session-id',
      action: 'role_updated',
      decision: 'deny',
      permissionId: 'admin.roles.manage',
      resourceType: 'role',
      resourceId: 'resource-id',
      organizationId: 'organization-id',
      fromDate,
      toDate,
      limit: 51,
      offset: 100,
    });

    const [sql, values] = mocks.query.mock.calls[0]!;
    expect(sql).toContain("metadata->>'action' = $3");
    expect(sql).toContain('decision = $4');
    expect(sql).toContain('permission_id = $5');
    expect(sql).toContain('resource_id = $7');
    expect(sql).toContain('organization_id = $8');
    expect(sql).toContain('session_id as "sessionId"');
    expect(sql).toContain('metadata->>\'action\' as action');
    expect(sql).toContain('LIMIT $11 OFFSET $12');
    expect(values).toEqual([
      'user-id',
      'session-id',
      'role_updated',
      'deny',
      'admin.roles.manage',
      'role',
      'resource-id',
      'organization-id',
      fromDate,
      toDate,
      51,
      100,
    ]);
  });
});
