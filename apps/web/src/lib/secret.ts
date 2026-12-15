import { timingSafeEqual } from 'node:crypto';

// Shared with Umbraco's Headless:Secret; guards the revalidate webhook and draft-mode entry.
export function isValidSecret(candidate: string | null) {
  const secret = process.env.HEADLESS_SECRET;
  if (!secret || !candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
