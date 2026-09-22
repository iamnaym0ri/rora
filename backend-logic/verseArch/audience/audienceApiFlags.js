/**
 * The audience API flag (Track A / A2c, R7).
 *
 * Server-side and default off, like every other Track A flag. With it off both
 * routes call `next()` and the paths answer exactly as they did before the
 * mount existed — which is 404, since nothing else serves them.
 *
 * Never a `VITE_*` variable: no browser ever holds this token or these routes.
 */
export const AUDIENCE_API_FLAG = "RORA_AUDIENCE_API_ENABLED";

export function audienceApiEnabled(env = process.env) {
  const value = String(env[AUDIENCE_API_FLAG] ?? "").trim().toLowerCase();
  return value === "1" || value === "true" || value === "on";
}
