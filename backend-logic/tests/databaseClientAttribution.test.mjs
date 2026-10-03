/**
 * Both server database clients carry the request id on calls made inside a
 * request, so a media delivery receipt is issued whichever client wrote the
 * change (mediaArch/mediaDeliveryProgress.js, shared/requestContext.js).
 *
 * Run: npx vitest run tests/databaseClientAttribution.test.mjs
 */
import { expect, test, vi } from "vitest";

const created = [];
vi.mock("@supabase/supabase-js", () => ({ createClient: (url, key, options) => { created.push(options); return {}; } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

process.env.SUPABASE_URL = "https://db.example";
process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-service-key";

test.each([["shared/db.js"], ["shared/supabaseAdmin.js"]])("%s attributes writes made inside a request", async (file) => {
  created.length = 0;
  const seen = [];
  const original = globalThis.fetch;
  try {
    vi.resetModules();
    const { runWithRequestContext, REQUEST_ID_HEADER } = await import("../shared/requestContext.js");
    globalThis.fetch = async (input, init) => { seen.push(new Headers(init?.headers).get(REQUEST_ID_HEADER)); return new Response("{}"); };
    await import(`../${file}`);
    const fetch = created.at(-1)?.global?.fetch;
    expect(typeof fetch).toBe("function");
    const context = { requestId: "request-id-0123456789abcdef", wrote: false };
    await runWithRequestContext(context, () => fetch("https://db.example/rest/v1/rpc/f", { method: "POST" }));
    await fetch("https://db.example/rest/v1/rpc/f", { method: "POST" });
    expect(context.wrote).toBe(true);
    expect(seen).toEqual(["request-id-0123456789abcdef", null]);
  } finally {
    globalThis.fetch = original;
  }
});
