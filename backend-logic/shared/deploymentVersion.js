// =====================================================================
// Deployment version — exact deployed backend SHA/version (Phase 3, Gate L §17)
// =====================================================================
//
// Resolves the EXACT deployed commit for the /health surface so an operator can
// distinguish deployment versions (brief §17 + §26: "expose exact deployed
// backend SHA/version safely"; Gate O verifies backend/frontend deployment
// versions). A commit SHA is not a secret. Railway injects RAILWAY_GIT_COMMIT_SHA
// on every deploy; the other names are fallbacks for other hosts / manual stamps.
//
// Never claim an exact deployed version from a LOCAL commit — this reads the
// deploy environment, which is only populated on the deployed host.

let cached;

const SHA_ENV_KEYS = Object.freeze([
  "RAILWAY_GIT_COMMIT_SHA",
  "COMMIT_SHA",
  "SOURCE_VERSION",
  "GIT_COMMIT",
  "VERCEL_GIT_COMMIT_SHA",
  "HEROKU_SLUG_COMMIT",
]);

/**
 * @returns {{ sha: string, short: string, source: string|null }}
 *   sha    — full commit SHA, or "unknown" when unset (e.g. local run);
 *   short  — first 12 chars (or "unknown");
 *   source — which env var supplied it (null when unknown).
 */
export function getDeployedVersion() {
  if (cached !== undefined) return cached;
  let sha = null;
  let source = null;
  for (const key of SHA_ENV_KEYS) {
    const v = process.env[key];
    if (v && String(v).trim()) { sha = String(v).trim(); source = key; break; }
  }
  cached = sha
    ? { sha, short: sha.slice(0, 12), source }
    : { sha: "unknown", short: "unknown", source: null };
  return cached;
}

// Test seam.
export function __resetDeployedVersionCache() { cached = undefined; }
