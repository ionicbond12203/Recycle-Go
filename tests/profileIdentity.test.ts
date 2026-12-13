import { getProfileAvatarUrl, getProfileDisplayName, getProfileEmail } from '../src/lib/profileIdentity.ts';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
}

const profile = {
  full_name: 'Supabase Jane',
  email: 'jane@example.com',
  avatar_url: 'https://example.com/jane.jpg',
};

assert(getProfileDisplayName(profile) === 'Supabase Jane', 'display name must come from the Supabase profile');
assert(getProfileEmail(profile) === 'jane@example.com', 'email must come from the Supabase profile');
assert(getProfileAvatarUrl(profile) === 'https://example.com/jane.jpg', 'avatar must come from the Supabase profile');
assert(getProfileDisplayName({ full_name: null, email: 'alex@example.com' }) === 'alex', 'profile email prefix is the only name fallback');
assert(getProfileDisplayName(null) === '', 'missing Supabase profile must not fall back to auth metadata');

console.log('Supabase profile identity offline tests passed');
