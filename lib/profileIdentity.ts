interface SupabaseProfileIdentity {
  full_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
}

export function getProfileEmail(profile: SupabaseProfileIdentity | null): string {
  return profile?.email?.trim() || '';
}

export function getProfileDisplayName(profile: SupabaseProfileIdentity | null): string {
  const fullName = profile?.full_name?.trim();
  if (fullName) return fullName;

  const email = getProfileEmail(profile);
  return email ? email.split('@')[0] : '';
}

export function getProfileAvatarUrl(profile: SupabaseProfileIdentity | null): string | undefined {
  return profile?.avatar_url?.trim() || undefined;
}
