import { describe, expect, it } from 'vitest';
import { startConversationSchema } from './messaging.schema.js';

describe('provider-profile conversations', () => {
  it('requires a valid provider-profile context identifier', () => {
    expect(startConversationSchema.safeParse({
      type: 'provider_profile',
      providerProfileId: '00000000-0000-4000-8000-000000000001',
    }).success).toBe(true);

    expect(startConversationSchema.safeParse({
      type: 'provider_profile',
      providerProfileId: 'invalid',
    }).success).toBe(false);
  });
});
