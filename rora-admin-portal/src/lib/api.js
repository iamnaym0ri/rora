import { buildPortalUrl } from "./runtime.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

let csrfToken = "";
let csrfRequest = null;
let apiHandlers = {
  onUnauthorized: null,
  onMaintenance: null,
};

export class ApiError extends Error {
  constructor(message, { status = 500, code = "", payload = null } = {}) {
    super(message || "Request failed");
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

function getResponseType(response) {
  return String(response.headers.get("content-type") || "").toLowerCase();
}

async function parsePayload(response) {
  const contentType = getResponseType(response);

  if (contentType.includes("application/json")) {
    return response.json().catch(() => ({}));
  }

  if (contentType.startsWith("text/")) {
    return response.text().catch(() => "");
  }

  return null;
}

function getErrorMessage(payload, status) {
  if (payload && typeof payload === "object") {
    return String(payload.error || payload.message || `Request failed with status ${status}`);
  }

  if (typeof payload === "string" && payload.trim()) {
    return payload;
  }

  return `Request failed with status ${status}`;
}

/**
 * The parsed body of a failed request.
 *
 * F-11: two call sites read `error.body`, which this class has never had, so a
 * 409 carrying a real run outcome rendered as a bare message and the operator
 * was never told the run might be open. A named accessor removes the guess —
 * and unlike a property, a typo here fails loudly at import time.
 */
export function errorPayload(error) {
  return error instanceof ApiError ? error.payload : null;
}

export function setApiHandlers(nextHandlers = {}) {
  apiHandlers = {
    ...apiHandlers,
    ...nextHandlers,
  };
}

export function clearCsrfToken() {
  csrfToken = "";
  csrfRequest = null;
}

export async function bootstrapCsrf({ force = false } = {}) {
  if (!force && csrfToken) return csrfToken;
  if (csrfRequest) return csrfRequest;

  csrfRequest = (async () => {
    const response = await fetch(buildPortalUrl("/csrf"), {
      method: "GET",
      credentials: "include",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    const payload = await parsePayload(response);
    if (!response.ok) {
      throw new ApiError(getErrorMessage(payload, response.status), {
        status: response.status,
        code: String(payload?.code || ""),
        payload,
      });
    }

    csrfToken = String(payload?.token || "").trim();
    return csrfToken;
  })();

  try {
    return await csrfRequest;
  } finally {
    csrfRequest = null;
  }
}

export async function apiRequest(
  pathname,
  {
    method = "GET",
    query = {},
    body,
    headers = {},
    suppressUnauthorized = false,
    raw = false,
  } = {},
) {
  const upperMethod = String(method || "GET").toUpperCase();
  const requestHeaders = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
    ...headers,
  };

  if (!SAFE_METHODS.has(upperMethod)) {
    if (!csrfToken) {
      await bootstrapCsrf();
    }

    requestHeaders["Content-Type"] = requestHeaders["Content-Type"] || "application/json";

    if (csrfToken) {
      requestHeaders["x-priv-csrf-token"] = csrfToken;
    }
  }

  const response = await fetch(buildPortalUrl(pathname, query), {
    method: upperMethod,
    credentials: "include",
    headers: requestHeaders,
    body: SAFE_METHODS.has(upperMethod) || body === undefined ? undefined : JSON.stringify(body),
  });

  const payload = raw ? response : await parsePayload(response);

  if (!response.ok) {
    const error = new ApiError(getErrorMessage(payload, response.status), {
      status: response.status,
      code: String(payload?.code || ""),
      payload,
    });

    if (response.status === 503 && typeof apiHandlers.onMaintenance === "function") {
      apiHandlers.onMaintenance(String(payload?.message || error.message || "").trim());
    }

    if (response.status === 401 && !suppressUnauthorized && typeof apiHandlers.onUnauthorized === "function") {
      apiHandlers.onUnauthorized(error);
    }

    if (response.status === 403 && error.code === "csrf_invalid") {
      clearCsrfToken();
    }

    throw error;
  }

  return raw ? response : payload;
}

/**
 * Fetch a file through the same authenticated path as every other request, and
 * only save it once the response has been checked.
 *
 * F-20: the transparency export called `fetch` directly, never looked at
 * `response.ok`, and blobbed whatever came back into `rora-transparency.json`.
 * A 403 or a 500 was written to disk under a filename claiming to be the
 * report. This validates status and content type first, and throws an ApiError
 * carrying the server's message otherwise — so a failure surfaces as an error
 * in the UI rather than as a successful-looking download.
 */
export async function apiDownload(pathname, { query = {}, filename, expectContentType = "" } = {}) {
  const response = await fetch(buildPortalUrl(pathname, query), {
    method: "GET",
    credentials: "include",
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });

  const contentType = getResponseType(response);

  if (!response.ok) {
    // Read the body for the server's own message before deciding what to say.
    const payload = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => "");
    const error = new ApiError(getErrorMessage(payload, response.status), {
      status: response.status,
      code: String(payload?.code || ""),
      payload,
    });
    if (response.status === 401 && typeof apiHandlers.onUnauthorized === "function") {
      apiHandlers.onUnauthorized(error);
    }
    throw error;
  }

  if (expectContentType && !contentType.includes(expectContentType)) {
    throw new ApiError(
      `Expected ${expectContentType} but the server returned ${contentType || "no content type"}. Nothing was saved.`,
      { status: response.status, code: "unexpected_content_type", payload: null },
    );
  }

  const blob = await response.blob();
  if (!blob.size) {
    throw new ApiError("The server returned an empty file. Nothing was saved.", {
      status: response.status, code: "empty_download", payload: null,
    });
  }

  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Revoking synchronously after click() can race the download in some
    // browsers; one turn of the event loop is enough and still bounded.
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return { bytes: blob.size, contentType };
}

export const api = {
  get(pathname, options = {}) {
    return apiRequest(pathname, { ...options, method: "GET" });
  },
  post(pathname, body, options = {}) {
    return apiRequest(pathname, { ...options, method: "POST", body });
  },
  patch(pathname, body, options = {}) {
    return apiRequest(pathname, { ...options, method: "PATCH", body });
  },
  delete(pathname, body, options = {}) {
    return apiRequest(pathname, { ...options, method: "DELETE", body });
  },
};
