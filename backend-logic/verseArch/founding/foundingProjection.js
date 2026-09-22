/**
 * Projecting the founding marker (Track A / A2c, R1).
 *
 * One function, used by every Verse serializer, so the flag is honoured in
 * exactly one place. With `RORA_FOUNDING_ENABLED` off this returns null
 * everywhere, even for a Verse whose column already holds a date: the flag
 * hides the marker completely, it does not merely stop new ones being set.
 *
 * It reads a row, never a request, and returns an ISO string or null. It never
 * throws: a serializer must not fail because a marker could not be read.
 */
import { foundingVisible } from "./foundingFlags.js";

/** The marker for one Verse row, or null. Accepts snake or camel rows. */
export function foundingAtFor(row, env = process.env) {
  if (!foundingVisible(env)) return null;
  const raw = row?.founding_at ?? row?.foundingAt ?? null;
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString();
  const text = String(raw);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** True when this Verse should wear the badge. */
export function isFoundingVerse(row, env = process.env) {
  return foundingAtFor(row, env) !== null;
}
