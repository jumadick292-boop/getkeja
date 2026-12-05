import { describe, expect, it } from 'vitest';
import { createServiceRequestSchema } from './marketplace.schemas.js';

describe('provider-targeted marketplace requests', () => {
  const providerId = '00000000-0000-4000-8000-000000000001';

  it('accepts a UUID provider target without accepting arbitrary target data', () => {
    expect(createServiceRequestSchema.safeParse({
      categoryId: 'plumbing_general',
      description: 'Please inspect and repair a leaking kitchen tap.',
      targetProviderProfileId: providerId,
    }).success).toBe(true);

    expect(createServiceRequestSchema.safeParse({
      categoryId: 'plumbing_general',
      description: 'Please inspect and repair a leaking kitchen tap.',
      targetProviderProfileId: 'not-a-uuid',
    }).success).toBe(false);
  });
});
