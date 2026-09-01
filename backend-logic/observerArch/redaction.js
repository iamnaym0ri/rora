const SECRET_KEY = /(password|passphrase|totp|otp|session|jwt|secret|api[_-]?key|service[_-]?role|authorization|cookie|credential|database[_-]?url|connection[_-]?string|access[_-]?token|refresh[_-]?token|client[_-]?secret)/i;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const DATABASE_URI = /\b(?:postgres(?:ql)?|redis):\/\/[^\s"']+/gi;
const PROVIDER_KEY = /\b(?:sk|rk|pk)_[A-Za-z0-9_-]{12,}\b/g;

export const REDACTED = "[REDACTED]";

function redactString(value) {
  return String(value)
    .replace(BEARER, `Bearer ${REDACTED}`)
    .replace(JWT, REDACTED)
    .replace(DATABASE_URI, REDACTED)
    .replace(PROVIDER_KEY, REDACTED)
    .slice(0, 8_000);
}

export function redactOperationalData(value, { depth = 0, seen = new WeakSet() } = {}) {
  if (depth > 8) return "[TRUNCATED_DEPTH]";
  if (value == null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return redactString(value);
  if (typeof value !== "object") return redactString(value);
  if (seen.has(value)) return "[CIRCULAR]";
  seen.add(value);
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((entry) => redactOperationalData(entry, { depth: depth + 1, seen }));
  }
  const out = {};
  for (const [key, entry] of Object.entries(value).slice(0, 100)) {
    out[key] = SECRET_KEY.test(key)
      ? REDACTED
      : redactOperationalData(entry, { depth: depth + 1, seen });
  }
  return out;
}

export function containsCredentialMaterial(value) {
  const text = JSON.stringify(value ?? null);
  return SECRET_KEY.test(text) || BEARER.test(text) || JWT.test(text) || DATABASE_URI.test(text) || PROVIDER_KEY.test(text);
}
