export function submissionWindowStatus({ startAt, durationMinutes, now = new Date() }) {
  const startsAt = new Date(startAt).getTime();
  const endsAt = startsAt + Number(durationMinutes) * 60_000;
  const current = new Date(now).getTime();
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || !Number.isFinite(current)) return 'invalid';
  if (current < startsAt) return 'not_started';
  if (current >= endsAt) return 'closed';
  return 'open';
}
