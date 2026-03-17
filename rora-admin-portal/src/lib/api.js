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
