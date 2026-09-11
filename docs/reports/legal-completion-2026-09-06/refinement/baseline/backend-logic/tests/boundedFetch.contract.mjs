import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import {
  boundedTimeoutMs,
  createBoundedFetch,
} from "../shared/boundedFetch.js";

assert.equal(boundedTimeoutMs("5000", 10_000), 5_000);
assert.equal(boundedTimeoutMs("invalid", 10_000), 10_000);
assert.equal(boundedTimeoutMs(10, 10_000), 250);
assert.equal(boundedTimeoutMs(999_999, 10_000), 120_000);

{
  let receivedSignal = null;
  const boundedFetch = createBoundedFetch({
    timeoutMs: 1_000,
    fetchImpl: async (_input, init) => {
      receivedSignal = init.signal;
      return new Response("ok", { status: 200 });
    },
  });
  const response = await boundedFetch("https://example.invalid");
  assert.equal(response.status, 200);
  assert.equal(receivedSignal instanceof AbortSignal, true);
  assert.equal(receivedSignal.aborted, false);
}

{
  const boundedFetch = createBoundedFetch({
    timeoutMs: 20,
    fetchImpl: async (_input, init) => {
      await new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
      });
    },
  });
  await assert.rejects(
    boundedFetch("https://example.invalid"),
    (error) => error?.code === "SUPABASE_REQUEST_TIMEOUT" && error?.timeoutMs === 250,
  );
}

{
  const caller = new AbortController();
  const boundedFetch = createBoundedFetch({
    timeoutMs: 1_000,
    fetchImpl: async (_input, init) => {
      await new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason), { once: true });
      });
    },
  });
  const request = boundedFetch("https://example.invalid", { signal: caller.signal });
  await delay(5);
  caller.abort(new DOMException("caller cancelled", "AbortError"));
  await assert.rejects(request, (error) => error?.name === "AbortError");
}

console.log("bounded Supabase fetch contract: ok");
