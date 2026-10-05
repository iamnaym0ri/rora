import assert from "node:assert/strict";
import {
  classifyServiceError,
  formatServiceErrorNotice,
} from "../serviceError.js";

function axiosError({ status, data, code, message, method = "get", timeout, headers } = {}) {
  return {
    code,
    message,
    config: {
      method,
      timeout,
      headers: { "X-Request-ID": "client-request-id" },
    },
    response: status ? { status, data, headers: headers || {} } : undefined,
  };
}

{
  const details = classifyServiceError(axiosError({
    status: 503,
    data: {
      code: "database_unavailable",
      message: "Database unavailable.",
      dependency: "supabase_database",
      retryAfterSeconds: 5,
    },
    headers: { "x-request-id": "server-request-id" },
  }));
  assert.equal(details.code, "database_unavailable");
  assert.equal(details.status, 503);
  assert.equal(details.dependency, "supabase_database");
  assert.equal(details.requestId, "server-request-id");
  assert.equal(details.retryAfterSeconds, 5);
  assert.equal(details.notify, true);
}

{
  const details = classifyServiceError(axiosError({
    code: "ECONNABORTED",
    message: "timeout of 12000ms exceeded",
    method: "post",
    timeout: 12_000,
  }));
  assert.equal(details.code, "request_timeout");
  assert.equal(details.mayHaveCompleted, true);
  assert.match(formatServiceErrorNotice(details), /verify before retrying/i);
  assert.match(formatServiceErrorNotice(details), /client-request-id/);
}

{
  const details = classifyServiceError(
    axiosError({ message: "Network Error" }),
    { online: false },
  );
  assert.equal(details.code, "device_offline");
  assert.equal(details.retryable, true);
}

{
  const details = classifyServiceError(axiosError({
    status: 503,
    data: {
      status: "degraded",
      checks: { supabase: "unhealthy", sessionStore: "unhealthy", redis: "healthy" },
    },
  }));
  assert.equal(details.code, "service_degraded");
  assert.match(details.message, /supabase/);
  assert.match(details.message, /sessionStore/);
  assert.doesNotMatch(details.message, /redis/);
}

{
  const details = classifyServiceError(axiosError({
    status: 422,
    data: { code: "validation_error", message: "Check the highlighted values." },
  }));
  assert.equal(details.code, "validation_error");
  assert.equal(details.notify, false);
  assert.equal(details.message, "Check the highlighted values.");
}

{
  // Interrupted while the app was in the background: classified, never announced.
  for (const failure of [
    axiosError({ code: "ECONNABORTED", message: "timeout of 12000ms exceeded", timeout: 12_000 }),
    axiosError({ message: "Network Error" }),
  ]) {
    const details = classifyServiceError(failure, { suspended: true });
    assert.equal(details.code, "app_suspended");
    assert.equal(details.infrastructure, false);
    assert.equal(details.notify, false);
    assert.equal(details.retryable, true);
  }
  // The same timeout in the foreground is still the server's.
  const foreground = classifyServiceError(
    axiosError({ code: "ECONNABORTED", message: "timeout of 12000ms exceeded", timeout: 12_000 }),
  );
  assert.equal(foreground.code, "request_timeout");
  assert.equal(foreground.notify, true);
  // Offline stays offline, and a server answer is never put down to the background.
  assert.equal(classifyServiceError(axiosError({ message: "Network Error" }), { suspended: true, online: false }).code, "device_offline");
  assert.equal(classifyServiceError(axiosError({ status: 503, data: {} }), { suspended: true }).code === "app_suspended", false);
}

console.log("service error contract: ok");
