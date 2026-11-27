/**
 * 2.2.19z.11 (owner, 25 Nov): PH is a sign-up country for the Google Play closed test. The REAL
 * `GET /auth/signup/mode` handler from mainController's router (the app's Register page asks it first and shows the
 * country gate when `available` is false), called in production with Cloudflare's country header. Settings reads
 * are stubbed to "no override" (the handler's own defaults apply); the visitor's country is never echoed.
 *
 *   npx vitest run tests/signupModePhilippines.test.mjs
 */
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) } }));
vi.mock("../roraArch/contracts/systemSettings.js", async (importOriginal) => ({
  ...(await importOriginal()),
  resolveSignupMode: vi.fn(async () => "public"),
  resolveWaitlistUrl: vi.fn(async () => "https://join.rorasocial.com"),
}));

const { default: mainController } = await import("../roraArch/mainController.js");
const layer = mainController.stack.find((l) => l.route?.path === "/auth/signup/mode" && l.route.methods?.get);
const handler = layer?.route?.stack?.at(-1)?.handle;

async function signupMode(country) {
  const req = { headers: country === undefined ? {} : { "cf-ipcountry": country }, get(name) { return this.headers[String(name).toLowerCase()]; } };
  const res = { statusCode: 0, body: null, headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  const before = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try { await handler(req, res); } finally { process.env.NODE_ENV = before; }
  return res;
}

describe("GET /auth/signup/mode with the country gate on (production)", () => {
  test("the route is the real one", () => {
    expect(typeof handler).toBe("function");
  });
  test("PH: available true, no refusal code, the country is not echoed", async () => {
    const res = await signupMode("PH");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ mode: "public", waitlistUrl: "https://join.rorasocial.com", available: true });
    expect(JSON.stringify(res.body)).not.toMatch(/PH/);
  });
  test("MY (2.2.19z.12, owner 26 Nov: 18+ only, decided at sign-up completion): available true, not echoed", async () => {
    const res = await signupMode("MY");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ mode: "public", waitlistUrl: "https://join.rorasocial.com", available: true });
    expect(JSON.stringify(res.body)).not.toMatch(/MY/);
  });
  test("KE (2.2.19z.13, owner 27 Nov: 18+ only, decided at sign-up completion): available true, not echoed", async () => {
    const res = await signupMode("KE");
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ mode: "public", waitlistUrl: "https://join.rorasocial.com", available: true });
    expect(JSON.stringify(res.body)).not.toMatch(/KE/);
  });
  test("XX, T1 and an absent header still fail closed: available false + country_not_available", async () => {
    for (const country of ["XX", "T1", undefined]) {
      const res = await signupMode(country);
      expect(res.body, String(country)).toEqual({ mode: "public", waitlistUrl: "https://join.rorasocial.com", available: false, code: "country_not_available" });
    }
  });
  test("an existing approved country is unchanged (NZ available); a non-approved one (GB) is not", async () => {
    expect((await signupMode("NZ")).body.available).toBe(true);
    expect((await signupMode("GB")).body).toMatchObject({ available: false, code: "country_not_available" });
  });
});
