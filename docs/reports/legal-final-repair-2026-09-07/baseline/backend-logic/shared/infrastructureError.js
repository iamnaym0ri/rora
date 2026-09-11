const DATABASE_ERROR_CODES = new Set([
  "08000",
  "08001",
  "08003",
  "08004",
  "08006",
  "08007",
  "08P01",
  "53300",
  "57P01",
  "57P02",
  "57P03",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ETIMEDOUT",
  "SUPABASE_REQUEST_TIMEOUT",
]);

const NETWORK_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ETIMEDOUT",
]);

const DATABASE_AVAILABILITY_PATTERNS = [
  /connection terminated unexpectedly/i,
  /connection timeout/i,
  /database .* unavailable/i,
  /server closed the connection unexpectedly/i,
  /timeout expired/i,
  /too many connections/i,
];

function errorChain(error) {
  const chain = [];
  const seen = new Set();
  let current = error;
  while (current && !seen.has(current) && chain.length < 5) {
    seen.add(current);
    chain.push(current);
    current = current.cause;
  }
  return chain;
}

export function classifyInfrastructureError(error, fallbackDependency = "database") {
  const chain = errorChain(error);
  const explicitDependency = chain
    .map((entry) => String(entry?.roraDependency || ""))
    .find(Boolean);
  const code = chain
    .map((entry) => String(entry?.code || "").toUpperCase())
    .find((entry) => DATABASE_ERROR_CODES.has(entry));
  const timeoutName = chain.some((entry) => (
    entry?.name === "SupabaseRequestTimeoutError"
    || entry?.name === "EmergencyStateTimeoutError"
  ));
  const combinedMessage = chain.map((entry) => String(entry?.message || "")).join(" | ");
  const messageMatch = DATABASE_AVAILABILITY_PATTERNS.some((pattern) => pattern.test(combinedMessage));
  const explicitDependencyTimeout = Boolean(
    explicitDependency && /(timed?\s*out|timeout)/i.test(combinedMessage),
  );
  const networkCodeWithContext = Boolean(code && NETWORK_ERROR_CODES.has(code) && explicitDependency);
  const databaseCode = Boolean(code && !NETWORK_ERROR_CODES.has(code));

  if (
    !databaseCode
    && !networkCodeWithContext
    && !timeoutName
    && !messageMatch
    && !explicitDependencyTimeout
  ) return null;

  return {
    code: "database_unavailable",
    dependency: explicitDependency || (timeoutName ? "supabase_database" : fallbackDependency),
    retryable: true,
    causeCode: code || String(error?.code || error?.name || "database_unavailable"),
  };
}
