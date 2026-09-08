// The two halves of making deletion truthful for cached media:
//
//   1. the cache headers bound how long any copy can outlive the origin, and
//   2. the purge call makes removal immediate rather than eventual.
//
// These check both, and specifically the properties that a passing "it returned
// success" test would miss.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const logs = vi.hoisted(() => ({ warn: [], error: [], info: [] }));
vi.mock("../shared/logger.js", () => ({
  logger: {
    warn: (...a) => logs.warn.push(a),
    error: (...a) => logs.error.push(a),
    info: (...a) => logs.info.push(a),
    debug: () => {},
  },
}));

const { CACHE_POLICY, publicCacheControl } = await import("../mediaArch/mediaContract.js");
const purge = await import("../mediaArch/cdnPurge.js");
const { resetMediaReferenceKeys } = await import("../mediaArch/mediaReference.js");

const ENV = { ...process.env };
beforeEach(() => {
  logs.warn.length = logs.error.length = logs.info.length = 0;
  purge.resetCdnPurgeWarnings();
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "test-media-reference-secret";
  resetMediaReferenceKeys();
});
afterEach(() => {
  for (const k of Object.keys(process.env)) if (!(k in ENV)) delete process.env[k];
  Object.assign(process.env, ENV);
  resetMediaReferenceKeys();
});

const parse = (value) => Object.fromEntries(
  value.split(",").map((part) => {
    const [k, v] = part.trim().split("=");
    return [k, v === undefined ? true : Number(v)];
  }),
);

describe("cache headers bound how long a deleted object stays visible", () => {
  test("no public policy is immutable any more", () => {
    // `immutable` told browsers not to revalidate for a year, and no purge
    // reaches a browser. This is the single most important property here.
    for (const [name, value] of Object.entries(CACHE_POLICY)) {
      expect(value, `${name} must not be immutable`).not.toMatch(/immutable/);
    }
  });

  test("no public policy serves stale after expiry", () => {
    // stale-while-revalidate=86400 let a cache serve a known-stale copy for a
    // day AFTER max-age expired — the reason the unversioned class was a 24h
    // window rather than the 5 minutes its max-age advertised.
    for (const [name, value] of Object.entries(CACHE_POLICY)) {
      expect(value, `${name} must not serve stale`).not.toMatch(/stale-while-revalidate/);
    }
  });

  test("the browser window is short on every public policy", () => {
    // max-age governs browsers, which purge cannot reach, so this is the floor
    // on how long a copy can outlive the origin no matter what else is done.
    for (const key of ["PUBLIC_VERSIONED", "PUBLIC_REVALIDATE"]) {
      const directives = parse(CACHE_POLICY[key]);
      expect(directives["max-age"], `${key} browser TTL`).toBeLessThanOrEqual(300);
    }
  });

  test("the edge may hold longer than the browser, because the edge is purgeable", () => {
    const versioned = parse(CACHE_POLICY.PUBLIC_VERSIONED);
    expect(versioned["s-maxage"]).toBeGreaterThan(versioned["max-age"]);
  });

  test("the edge window stays inside an hour while most revocations are unwired", () => {
    // Nine conditions revoke an object's public status and only moderation
    // currently purges. Until the rest are wired this TTL is the only bound on
    // the other eight, so it must not drift back up to a day.
    for (const key of ["PUBLIC_VERSIONED", "PUBLIC_REVALIDATE"]) {
      expect(parse(CACHE_POLICY[key])["s-maxage"], `${key} edge TTL`).toBeLessThanOrEqual(3600);
    }
  });

  test("versioned content is cached harder at the edge than unversioned", () => {
    expect(publicCacheControl({ versioned: true })).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
    expect(publicCacheControl({ versioned: false })).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
    expect(parse(CACHE_POLICY.PUBLIC_VERSIONED)["s-maxage"])
      .toBeGreaterThan(parse(CACHE_POLICY.PUBLIC_REVALIDATE)["s-maxage"]);
  });

  test("private media is still stored nowhere", () => {
    expect(CACHE_POLICY.PRIVATE).toMatch(/no-store/);
    expect(CACHE_POLICY.PRIVATE).toMatch(/^private/);
  });
});

describe("purge asks Cloudflare for the one thing that works", () => {
  const env = { CLOUDFLARE_PURGE_TOKEN: "test-token", CLOUDFLARE_ZONE_ID: "zone123" };
  const ok = () => ({ ok: true, status: 200, json: async () => ({ success: true }) });

  test("it purges by prefix and never by file", async () => {
    let sent = null;
    const fetchImpl = async (url, init) => { sent = { url, init }; return ok(); };
    const result = await purge.purgeMediaReferences(["ref-a.jpg"], { env, fetchImpl });

    expect(result.outcome).toBe(purge.PURGE_OUTCOME.PURGED);
    const body = JSON.parse(sent.init.body);
    // `files` returns success:true and evicts nothing on Vary responses.
    expect(body).not.toHaveProperty("files");
    expect(body.prefixes).toEqual(["api.rorasocial.com/media/v1/o/ref-a.jpg"]);
    expect(sent.url).toContain("/zones/zone123/purge_cache");
  });

  test("the prefix carries no scheme, so it covers ?v= and ?dl= variants", async () => {
    const prefix = purge.mediaPurgePrefix("ref-a.jpg");
    expect(prefix.startsWith("http")).toBe(false);
    expect(prefix).toBe("api.rorasocial.com/media/v1/o/ref-a.jpg");
  });

  test("the token never appears in the request body or in any log", async () => {
    const fetchImpl = async (_url, init) => {
      expect(init.body).not.toContain("test-token");
      return ok();
    };
    await purge.purgeMediaReferences(["ref-a.jpg"], { env, fetchImpl });
    const everything = JSON.stringify(logs);
    expect(everything).not.toContain("test-token");
  });

  test("a Cloudflare error is reported, never swallowed", async () => {
    const fetchImpl = async () => ({
      ok: false, status: 403,
      json: async () => ({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }),
    });
    const result = await purge.purgeMediaReferences(["ref-a.jpg"], { env, fetchImpl });
    expect(result.outcome).toBe(purge.PURGE_OUTCOME.FAILED);
    expect(result.errors[0]).toContain("10000");
    expect(logs.error.length).toBe(1);
  });

  test("a success:false body is a failure even on HTTP 200", async () => {
    // Cloudflare answers 200 with success:false; treating the status alone as
    // the verdict would report a purge that did not happen.
    const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ success: false, errors: [] }) });
    const result = await purge.purgeMediaReferences(["ref-a.jpg"], { env, fetchImpl });
    expect(result.outcome).toBe(purge.PURGE_OUTCOME.FAILED);
  });

  test("a network throw does not escape into the caller's delete path", async () => {
    const fetchImpl = async () => { throw new Error("socket hang up"); };
    const result = await purge.purgeMediaReferences(["ref-a.jpg"], { env, fetchImpl });
    expect(result.outcome).toBe(purge.PURGE_OUTCOME.FAILED);
    expect(result.errors[0]).toContain("socket hang up");
  });

  test("no credentials is a reported skip, not a silent success", async () => {
    let called = false;
    const result = await purge.purgeMediaReferences(["ref-a.jpg"], {
      env: {}, fetchImpl: async () => { called = true; return ok(); },
    });
    expect(called).toBe(false);
    expect(result.outcome).toBe(purge.PURGE_OUTCOME.SKIPPED_UNCONFIGURED);
    expect(logs.warn.length).toBe(1);
    expect(purge.isCdnPurgeConfigured({})).toBe(false);
    expect(purge.isCdnPurgeConfigured(env)).toBe(true);
  });

  test("the unconfigured warning is a standing condition, announced once", async () => {
    // Otherwise every moderated object emits a line and buries the message.
    for (let i = 0; i < 5; i += 1) {
      await purge.purgeMediaReferences([`ref-${i}.jpg`], { env: {}, fetchImpl: async () => ok() });
    }
    expect(logs.warn.length).toBe(1);
  });

  test("more than 30 references are split across calls, none dropped", async () => {
    const refs = Array.from({ length: 71 }, (_, i) => `ref-${i}.jpg`);
    const batches = [];
    const fetchImpl = async (_url, init) => { batches.push(JSON.parse(init.body).prefixes); return ok(); };
    const result = await purge.purgeMediaReferences(refs, { env, fetchImpl });

    expect(result.outcome).toBe(purge.PURGE_OUTCOME.PURGED);
    expect(batches.length).toBe(3);
    expect(batches.every((b) => b.length <= 30)).toBe(true);
    expect(batches.flat().length).toBe(71);
    expect(new Set(batches.flat()).size).toBe(71);
  });

  test("an unaddressable reference is skipped rather than purging a wrong prefix", async () => {
    delete process.env.RORA_PUBLIC_MEDIA_ORIGIN;
    delete process.env.PUBLIC_API_URL;
    delete process.env.BASE_URL;
    let called = false;
    const result = await purge.purgeMediaReferences(["ref-a.jpg"], {
      env, fetchImpl: async () => { called = true; return ok(); },
    });
    expect(called).toBe(false);
    expect(result.outcome).toBe(purge.PURGE_OUTCOME.SKIPPED_EMPTY);
  });
});
