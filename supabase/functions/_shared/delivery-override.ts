/** Resolve Auth users through user_id, not the unrelated profile primary key. */
export async function deliveryOverrideProfile(client: any, userId: string, businessId: string) {
  const { data: profile, error } = await client.from('profiles')
    .select('id, role').eq('user_id', userId).eq('business_id', businessId)
    .is('deleted_at', null).maybeSingle();
  if (error) throw new Error('Could not check your delivery override permissions. Please try again.');
  if (!profile) return null;
  const { data: staffRoles, error: rolesError } = await client.from('staff_roles')
    .select('role').eq('profile_id', profile.id).eq('business_id', businessId);
  if (rolesError) throw new Error('Could not check your staff roles. Please try again.');
  return { id: profile.id, roles: [profile.role, ...(staffRoles ?? []).map((r: any) => r.role)] };
}