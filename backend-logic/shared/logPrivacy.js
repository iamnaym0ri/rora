// Log metadata, never request envelopes or credential-bearing error objects.
// Keep the allowlist at the serializer boundary, before any configured sink.
export function serializeRequest(req) {
  return {
    id: req.id || req.requestId,
    method: req.method,
    route: typeof req.route?.path === "string" ? req.route.path : typeof req.route === "string" ? req.route : undefined,
  };
}

export function serializeResponse(res) {
  return { statusCode: res.statusCode };
}

export function serializeError(error) {
  if (!error || typeof error !== "object") return { type: "Error" };
  const name = error.name || error.type;
  const type = /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name || "") ? name : "Error";
  const code = /^[A-Z0-9_]{1,64}$/.test(String(error.code || "")) ? String(error.code) : undefined;
  // Error messages, SQL detail, request/config/response, cause and stack's
  // first line can contain submitted text, signed URLs or provider tokens.
  const frames = (Array.isArray(error.frames) ? error.frames : String(error.stack || "").split("\n").slice(1))
    .filter((line) => /^\s+at (?:[A-Za-z0-9_.$<>]+ )?\(?[^?\s]+:\d+:\d+\)?$/.test(line))
    .slice(0, 12);
  return { type, code, frames };
}

const PRIVATE_KEY = /^(?:authorization|proxy-authorization|cookie|set-cookie|password|password_hash|secret|token|access_token|refresh_token|signupToken|verificationCode|code_hash|client_secret|api[-_]?key|birthDate|birth_date|dateOfBirth|birth_hash|eligibility_review_reason|body|input|prompt|messages|headers|config|request|response)$/i;

export function minimizeLogFields(value, depth = 0) {
  if (depth > 12) return "[omitted]";
  if (value instanceof Error) return serializeError(value);
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => minimizeLogFields(item, depth + 1));
  if (!value || typeof value !== "object") return value;
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (PRIVATE_KEY.test(key)) continue;
    if (key === "err" || key === "error") result[key] = serializeError(item);
    else if (key === "req") result[key] = serializeRequest(item);
    else if (key === "res") result[key] = serializeResponse(item);
    else result[key] = minimizeLogFields(item, depth + 1);
  }
  return result;
}
