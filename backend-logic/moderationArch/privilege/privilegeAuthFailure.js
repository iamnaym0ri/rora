import { logger } from "../../shared/logger.js";

const CREDENTIAL_REJECTION = "privilege_credentials_invalid";
const RATE_LIMIT_REJECTION = "privilege_auth_rate_limited";

class PrivilegeDatabaseError extends Error {
  constructor(cause) {
    super("Privileged database operation unavailable", { cause });
    this.name = "PrivilegeDatabaseError";
    this.code = "database_unavailable";
    this.status = 503;
    this.roraDependency = "supabase_database";
  }
}

// Mark only failures returned/thrown by an actual database operation. A local
// password verifier, TOTP decryptor or audit-shape error is not a DB diagnosis.
export async function requirePrivilegeDatabaseResult(query) {
  let result;
  try {
    result = await query;
  } catch (cause) {
    throw new PrivilegeDatabaseError(cause);
  }
  if (result?.error) throw new PrivilegeDatabaseError(result.error);
  return result;
}

function hasDatabaseCause(error) {
  const seen = new Set();
  for (let current = error; current && !seen.has(current) && seen.size < 5; current = current.cause) {
    if (current instanceof PrivilegeDatabaseError) return true;
    seen.add(current);
  }
  return false;
}

// Only a completed authentication decision may become a credential denial.
// An upstream 401 (for example, a rejected database service identity) is not
// evidence that the operator entered the wrong credentials.
export function credentialRejection() {
  return Object.assign(new Error("Invalid credentials"), { status: 401, code: CREDENTIAL_REJECTION });
}

export function isCredentialRejection(error) {
  return error?.status === 401 && error?.code === CREDENTIAL_REJECTION;
}

export function rateLimitRejection(decision) {
  const remainingMs = Number(decision?.resetAt) - Date.now();
  const retryAfterSeconds = Number.isFinite(remainingMs) ? Math.max(1, Math.ceil(remainingMs / 1000)) : 900;
  return Object.assign(new Error("Too many sign-in attempts"), {
    status: 429, code: RATE_LIMIT_REJECTION, retryAfterSeconds,
  });
}

export function sendPrivilegeRateLimit(req, res, error) {
  if (error?.status !== 429 || error?.code !== RATE_LIMIT_REJECTION) return false;
  res.setHeader("Retry-After", String(error.retryAfterSeconds));
  res.status(429).json({
    code: RATE_LIMIT_REJECTION,
    error: "Too many sign-in attempts. Please wait before trying again.",
    retryAfterSeconds: error.retryAfterSeconds,
    requestId: req.requestId || null,
  });
  return true;
}

export function sendPrivilegeAuthUnavailable(req, res, error, context) {
  const databaseUnavailable = hasDatabaseCause(error);
  const causeCode = String(error?.code || "");
  logger.error({
    context,
    requestId: req.requestId || null,
    causeCode: /^[A-Za-z0-9_]{1,80}$/.test(causeCode) ? causeCode : "unclassified",
  }, "Privileged authentication could not be completed");
  res.setHeader("Retry-After", "5");
  return res.status(503).json({
    code: databaseUnavailable ? "database_unavailable" : "privilege_auth_unavailable",
    error: databaseUnavailable
      ? "Rora's database is temporarily unavailable. Please try again shortly."
      : "Sign-in is temporarily unavailable. Please try again shortly.",
    ...(databaseUnavailable ? { dependency: "supabase_database" } : {}),
    retryable: true,
    requestId: req.requestId || null,
  });
}
