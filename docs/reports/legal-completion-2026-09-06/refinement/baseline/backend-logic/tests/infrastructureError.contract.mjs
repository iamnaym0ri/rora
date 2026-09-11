import assert from "node:assert/strict";
import { classifyInfrastructureError } from "../shared/infrastructureError.js";

{
  const error = Object.assign(new Error("timeout expired"), {
    roraDependency: "postgres_session_store",
  });
  assert.deepEqual(classifyInfrastructureError(error), {
    code: "database_unavailable",
    dependency: "postgres_session_store",
    retryable: true,
    causeCode: "Error",
  });
}

{
  const error = Object.assign(new Error("timeout exceeded when trying to connect"), {
    roraDependency: "postgres_session_store",
  });
  assert.equal(classifyInfrastructureError(error)?.dependency, "postgres_session_store");
}

{
  const error = Object.assign(new Error("connect failed"), {
    code: "ECONNREFUSED",
    roraDependency: "postgres_session_store",
  });
  assert.equal(classifyInfrastructureError(error)?.code, "database_unavailable");
  assert.equal(classifyInfrastructureError(error)?.causeCode, "ECONNREFUSED");
}

{
  const cause = Object.assign(new Error("Supabase request timed out"), {
    name: "SupabaseRequestTimeoutError",
    code: "SUPABASE_REQUEST_TIMEOUT",
  });
  const error = new Error("query failed", { cause });
  assert.equal(classifyInfrastructureError(error)?.causeCode, "SUPABASE_REQUEST_TIMEOUT");
  assert.equal(classifyInfrastructureError(error)?.dependency, "supabase_database");
}

assert.equal(classifyInfrastructureError(Object.assign(new Error("connect failed"), { code: "ECONNREFUSED" })), null);
assert.equal(classifyInfrastructureError(new Error("duplicate key value")), null);
assert.equal(classifyInfrastructureError(Object.assign(new Error("permission denied"), { code: "42501" })), null);

console.log("infrastructure error contract: ok");
