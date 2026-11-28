export function getAllowedClientOrigins() {
  const configured = process.env.CLIENT_URL || 'http://localhost:5173';
  return configured
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => {
      try { return new URL(value).origin; }
      catch { throw new Error(`Invalid CLIENT_URL entry: ${value}`); }
    });
}
