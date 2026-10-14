const SAFE_METHODS = new Set(["get", "head", "options"]);
const INFRASTRUCTURE_CODES = new Set([
  "backend_unreachable",
  "database_unavailable",
  "device_offline",
  "platform_lockdown",
  "request_timeout",
  "service_degraded",
  "service_unavailable",
  "server_error",
  "upstream_unavailable",
  "writes_disabled",
]);

function readHeader(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return String(headers.get(name) || "").trim();
  const expected = String(name).toLowerCase();
  const key = Object.keys(headers).find((entry) => entry.toLowerCase() === expected);
  return String(key ? headers[key] : "").trim();
}

function requestHeader(config, name) {
  const headers = config?.headers;
  if (!headers) return "";
  if (typeof headers.get === "function") return String(headers.get(name) || "").trim();
  const expected = String(name).toLowerCase();
  const key = Object.keys(headers).find((entry) => entry.toLowerCase() === expected);
  return String(key ? headers[key] : "").trim();
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.ceil(number) : null;
}

function publicServerMessage(body) {
  return String(body?.message || body?.error || "").trim();
}

function failedHealthChecks(body) {
  if (!body?.checks || typeof body.checks !== "object") return [];
  return Object.entries(body.checks)
    .filter(([, value]) => value !== "healthy")
    .map(([key]) => key);
}

function result(base, patch) {
  const value = { ...base, ...patch };
  value.infrastructure = INFRASTRUCTURE_CODES.has(value.code)
    && (value.status === null || value.status >= 500 || value.status === 408);
  value.notify = value.infrastructure;
  return value;
}

/**
 * Convert an Axios-shaped failure into a stable, user-safe diagnostic. Local
 * callers can inspect `error.roraServiceError`; infrastructure failures also
 * feed the global deduplicated outage notification in axios.jsx.
 */
export function classifyServiceError(error, options = {}) {
  const response = error?.response;
  const body = response?.data && typeof response.data === "object" ? response.data : {};
  const status = Number(response?.status || 0) || null;
  const method = String(error?.config?.method || "get").toLowerCase();
  const requestId = readHeader(response?.headers, "x-request-id")
    || requestHeader(error?.config, "x-request-id")
    || null;
  const retryAfterSeconds = positiveInteger(
    body?.retryAfterSeconds || readHeader(response?.headers, "retry-after"),
  );
  const serverCode = String(body?.code || "").trim().toLowerCase();
  const base = {
    status,
    method,
    requestId,
    retryAfterSeconds,
    dependency: body?.dependency || null,
    retryable: false,
    mayHaveCompleted: false,
    serverCode: serverCode || null,
  };

  if (status === 503 && serverCode === "database_unavailable") {
    return result(base, {
      code: "database_unavailable",
      title: "Database temporarily unavailable",
      message: publicServerMessage(body)
        || "Rora's server is online, but its database is not responding.",
      retryable: body?.retryable !== false,
    });
  }

  if (status === 503 && serverCode === "platform_lockdown") {
    return result(base, {
      code: "platform_lockdown",
      title: "Rora is temporarily locked",
      message: publicServerMessage(body) || "The platform is temporarily unavailable.",
      retryable: true,
    });
  }

  if (status === 503 && serverCode === "writes_disabled") {
    return result(base, {
      code: "writes_disabled",
      title: "Updates temporarily paused",
      message: publicServerMessage(body) || "Rora is temporarily accepting read-only requests.",
      retryable: true,
    });
  }

  const unhealthyChecks = failedHealthChecks(body);
  if (status === 503 && unhealthyChecks.length) {
    return result(base, {
      code: "service_degraded",
      title: "Rora services are degraded",
      message: `The server health check reports: ${unhealthyChecks.join(", ")} unavailable.`,
      retryable: true,
      dependency: unhealthyChecks.join(","),
    });
  }

  if (status === 502 || status === 504) {
    return result(base, {
      code: "upstream_unavailable",
      title: "Upstream service unavailable",
      message: `Rora's gateway returned HTTP ${status} while waiting for a server dependency.`,
      retryable: true,
      mayHaveCompleted: !SAFE_METHODS.has(method),
    });
  }

  if (status === 503) {
    return result(base, {
      code: "service_unavailable",
      title: "Rora is temporarily unavailable",
      message: publicServerMessage(body) || "The server cannot process this request right now.",
      retryable: true,
    });
  }

  const errorCode = String(error?.code || "").toUpperCase();
  const timedOut = errorCode === "ECONNABORTED"
    || errorCode === "ETIMEDOUT"
    || /timeout/i.test(String(error?.message || ""));

  if (!response && errorCode === 'ERR_CANCELED') {
    return result(base, { code: 'request_cancelled', title: 'Request cancelled', message: '' });
  }

  if (!response && options.confirmedOffline === true && !options.suspended) {
    return result(base, {
      code: "device_offline",
      title: "You appear to be offline",
      message: "Check your internet connection. Rora will reconnect when your device is online.",
      retryable: true,
      mayHaveCompleted: !SAFE_METHODS.has(method),
    });
  }

  // A request that was still waiting when the app went to the background (a
  // phone suspends it) can time out or lose its connection without the server
  // having done anything wrong. That is not an outage to announce: the caller
  // still gets the error, but no "server timed out" toast follows the person
  // back into the app (8B iPhone test: every reopen after Home showed one).
  if (!response && options.suspended && errorCode !== "ERR_CANCELED") {
    return result(base, {
      code: "app_suspended",
      title: "Rora was in the background",
      message: "This request was interrupted while Rora was in the background.",
      retryable: true,
      mayHaveCompleted: !SAFE_METHODS.has(method),
    });
  }

  if ((!response && timedOut) || status === 408) {
    const timeoutMs = positiveInteger(error?.config?.timeout);
    return result(base, {
      code: "request_timeout",
      title: "Rora's server timed out",
      message: timeoutMs
        ? `The server did not confirm this request within ${Math.ceil(timeoutMs / 1_000)} seconds.`
        : "The server did not confirm this request before the client deadline.",
      retryable: true,
      mayHaveCompleted: !SAFE_METHODS.has(method),
    });
  }

  if (!response && errorCode !== "ERR_CANCELED") {
    return result(base, {
      code: "backend_unreachable",
      title: "Cannot reach Rora's server",
      message: "The browser could not establish a server response. This can be a connection, DNS/CORS, or backend outage.",
      retryable: true,
      mayHaveCompleted: !SAFE_METHODS.has(method),
    });
  }

  if (status && status >= 500) {
    return result(base, {
      code: "server_error",
      title: `Rora server error (HTTP ${status})`,
      message: publicServerMessage(body) || "The server failed while processing this request.",
      retryable: true,
      mayHaveCompleted: !SAFE_METHODS.has(method),
    });
  }

  return result(base, {
    code: serverCode || (status ? `http_${status}` : "request_failed"),
    title: status ? `Request failed (HTTP ${status})` : "Request failed",
    message: publicServerMessage(body) || String(error?.message || "The request failed."),
    retryable: status === 408 || status === 429,
  });
}

export function formatServiceErrorNotice(details) {
  if (!details) return "Rora could not complete the request.";
  const parts = [`${details.title}: ${details.message}`];
  if (details.retryAfterSeconds) parts.push(`Retry in about ${details.retryAfterSeconds}s.`);
  if (details.mayHaveCompleted) {
    parts.push("The server did not confirm whether your change completed; verify before retrying.");
  }
  if (details.requestId) parts.push(`Request ID: ${details.requestId}`);
  return parts.join(" ");
}
