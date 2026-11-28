// Pure scoring rules live separately from database operations so they can be tested without MongoDB.
export function badgeFor(points = 0) {
  if (points >= 2500) return 'Epic';
  if (points >= 1200) return 'Elite';
  if (points >= 500) return 'Rising';
  if (points >= 100) return 'Newbie';
  return 'Rookie';
}

// Up to 800 points come from marks; up to 200 come from placement.
export function contestPoints({ score, maxMarks, rank }) {
  const percentage = maxMarks > 0 ? Math.max(0, Math.min(1, score / maxMarks)) : 0;
  if (percentage <= 0) return 0;
  const rankBonus = Math.max(0, 200 - Math.max(0, rank - 1) * 10);
  return Math.round(percentage * 800) + rankBonus;
}
