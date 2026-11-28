export const REQUIRED_PROFILE_FIELDS = ['name', 'username', 'institution', 'phone', 'department'];

export function isProfileComplete(user) {
  if (!user) return false;
  const hasRequiredDetails = REQUIRED_PROFILE_FIELDS.every((field) => String(user[field] ?? '').trim().length > 0);
  const validGender = ['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'].includes(user.gender);
  return hasRequiredDetails && validGender;
}
