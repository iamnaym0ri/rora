/**
 * PHASE 2 (§22) — the dev proxy and the production allowlist are ONE catalog.
 *
 * The reconnaissance named drift between the frontend route, the backend mount,
 * the production allowlist, the dev proxy, the test mocks and the action policy
 * as a critical risk class, and the Support Services outage was one instance of
 * it: three of those six disagreed and nobody noticed until the screen was
 * unreachable in production.
 *
 * Phase 1 repaired the instance. This test removes the CLASS for one of the
 * pairs, by asserting that the Vite dev proxy is still literally derived from
 * `privPortalRouteAllowlist` rather than hand-maintained beside it. If someone
 * reintroduces a second regex, the source assertion below fails — which is the
 * check that works against this defect, because a behavioural test would pass
 * happily against a duplicate that happens to agree today.
 */

import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import { PRIV_PORTAL_API_PATTERNS, isPrivPortalApiPath } from "../moderationArch/privilege/privPortalRouteAllowlist.js";

const VITE_CONFIG = new URL("../../rora-admin-portal/vite.config.js", import.meta.url);

/** Rebuild the proxy pattern exactly as vite.config.js does. */
function derivedProxyPattern() {
  return new RegExp(
    `^/p/[^/]+(?:${PRIV_PORTAL_API_PATTERNS
      .map((pattern) => pattern.source.replace(/^\^/, "").replace(/\$$/, ""))
      .join("|")})$`,
  );
}

// One concrete path per allowlist pattern. Kept explicit rather than generated
// from the regexes: a generator would derive the expectation from the thing
// under test, and then agree with it whatever it said.
const CONCRETE_PATHS = [
  "/csrf",
  "/auth/login",
  "/auth/execution-intent/issue",
  "/stats",
  "/queue/pending",
  "/actions/remove",
  "/reports/transparency",
  "/audit",
  "/users/search",
  "/users/123/detail",
  "/users/123/erase",
  "/users/123/case-notes",
  "/accounts",
  "/accounts/abc/sessions",
  "/accounts/abc/ip-allowlist",
  "/sessions/abc/revoke",
  "/policy/active",
  "/emergency/state",
  "/emergency/full-lockdown",
  "/bug-reports",
  "/feedback",
  "/appeals",
  "/system-settings/signup-mode",
  "/mail/health",
  "/fulfillment/reservations",
  "/fulfillment/reservations/confirmation-blast/execute",
  "/fulfillment/backer-codes/generate",
  "/ops/reap-embed-jobs",
  "/platform/readiness",
  "/support-services",
  "/support-services/recommendation_engine/policy",
  "/control-plane/overview",
  "/control-plane/systems/postgres.primary",
  "/control-plane/operations/ops.embed_jobs.reap_stale/execute",
  "/control-plane/runs",
  "/control-plane/contracts",
];

describe("dev proxy / production allowlist parity", () => {
  test("the dev proxy is derived from the allowlist, not duplicated beside it", async () => {
    const source = await readFile(VITE_CONFIG, "utf8");
    expect(source).toContain("PRIV_PORTAL_API_PATTERNS");
    expect(source).toContain("privPortalRouteAllowlist.js");
    // A literal `/^\/p\/[^/]+\/(csrf|...` would be the second catalog coming back.
    expect(source).not.toMatch(/const PORTAL_API_PATTERN = \/\^/);
  });

  test("every path production admits is proxied in development", () => {
    const proxy = derivedProxyPattern();
    for (const path of CONCRETE_PATHS) {
      expect(isPrivPortalApiPath(path), `allowlist refuses ${path}`).toBe(true);
      expect(proxy.test(`/p/secrettoken${path}`), `dev proxy refuses ${path}`).toBe(true);
    }
  });

  test("neither catalog admits a path the other refuses", () => {
    const proxy = derivedProxyPattern();
    for (const path of ["/not-a-route", "/control-plane", "/control-plane/operations/x/delete",
      "/users/123/nuke", "/emergency", "/ops"]) {
      expect(isPrivPortalApiPath(path), `allowlist admits ${path}`).toBe(false);
      expect(proxy.test(`/p/secrettoken${path}`), `dev proxy admits ${path}`).toBe(false);
    }
  });

  test("the SPA shell is still served for a non-API portal path", () => {
    // The proxy must NOT swallow the portal's own client routes, or the console
    // would 404 on every navigation in development.
    const proxy = derivedProxyPattern();
    for (const path of ["/dashboard", "/control-plane", "/queue", "/settings"]) {
      expect(proxy.test(`/p/secrettoken${path}`), `dev proxy hijacks the SPA route ${path}`).toBe(false);
    }
  });
});
