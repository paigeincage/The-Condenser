import { describe, expect, it } from 'vitest';
import {
  normalizeWaitlistSubmission,
  WAITLIST_LIMITS,
} from './waitlist';

describe('waitlist submission normalization', () => {
  it('normalizes the email and applies the default source', () => {
    expect(
      normalizeWaitlistSubmission({ email: '  CASEY+FIELD@Example.COM  ' }),
    ).toEqual({
      email: 'casey+field@example.com',
      source: 'founding_user_cta',
    });
  });

  it('preserves a supported authored source', () => {
    expect(
      normalizeWaitlistSubmission({
        email: 'casey@example.com',
        source: 'phone_demo',
      }),
    ).toEqual({
      email: 'casey@example.com',
      source: 'phone_demo',
    });
  });

  it.each([
    null,
    [],
    {},
    { email: 42 },
    { email: 'casey' },
    { email: 'casey@' },
    { email: '@example.com' },
    { email: 'casey @example.com' },
    { email: 'casey@example.com', source: 42 },
    { email: 'casey@example.com', source: 'phone demo' },
    {
      email: `${'a'.repeat(WAITLIST_LIMITS.email)}@example.com`,
    },
    {
      email: 'casey@example.com',
      source: 'a'.repeat(WAITLIST_LIMITS.source + 1),
    },
  ])('rejects malformed or oversized input: %j', (input) => {
    expect(normalizeWaitlistSubmission(input)).toBeNull();
  });
});
