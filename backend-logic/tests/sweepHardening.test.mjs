/**
 * PLATFORM-SWEEP Round 2 small hardening (source facts; behaviour where cheap):
 *   PS-SEC-API-015 dev CORS origins only outside production;
 *   PS-SEC-API-023 legacy plaintext session reads off unless explicitly enabled;
 *   PS-SEC-API-032 the legacy POST /upload shares the create rate limit;
 *   PS-SEC-API-022 the plaintext test-codes file is gone from the tree.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/sweepHardening.test.mjs
 */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { decodeSessionRow } from "../roraArch/services/protectedSessionStore.js";

const server = readFileSync(new URL("../server.js", import.meta.url), "utf8");
const controller = readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");

describe("015: the Vite dev origins never reach production CORS", () => {
  test("the two dev origins appear only in the non-production branch, and the allow list spreads that branch", () => {
    const lines = server.split("\n").filter((l) => /localhost:5173|100\.70\.158\.44/.test(l));
    expect(lines).toEqual(['const DEV_ORIGINS = isProduction ? [] : ["http://localhost:5173", "http://100.70.158.44:5173"];']);
    expect(server).toContain("...DEV_ORIGINS.map((origin) => normalizeOrigin(origin)),");
    expect(server.indexOf("const isProduction =")).toBeLessThan(server.indexOf("const DEV_ORIGINS"));
  });
});

describe("023: legacy plaintext session reads", () => {
  test("default off; only an explicit 'true' enables them", () => {
    expect(server).toContain('String(process.env.RORA_SESSION_LEGACY_READS || "false").trim().toLowerCase() === "true"');
  });
  test("the store refuses a plaintext row when legacy reads are off", () => {
    expect(() => decodeSessionRow(JSON.stringify({ cookie: {}, user: { id: 1 } }), "sid-fixture", { env: {}, legacyReads: false })).toThrow(/no longer read|legacy/i);
  });
});

describe("032: the legacy upload route is rate limited", () => {
  test("POST /upload uses the same create bucket as /content/create, before the multipart parser", () => {
    const line = controller.split("\n").find((l) => l.startsWith('router.post("/upload",'));
    expect(line).toMatch(/requireAuth, rateLimit\("create", 60, 10\), upload\.array\("media"\)/);
    expect(controller).toMatch(/router\.post\("\/content\/create", requireAuth, rateLimit\("create", 60, 10\)/);
  });
});

test("022: backend-logic/test-codes.csv is no longer in the tree", () => {
  expect(existsSync(new URL("../test-codes.csv", import.meta.url))).toBe(false);
});
