import { describe, expect, test } from "vitest";
import { isPrivPortalApiPath } from "../moderationArch/privilege/privPortalRouteAllowlist.js";

describe("privilege portal route allowlist", () => {
  test.each([
    "/system-settings/signup-mode",
    "/system-settings/waitlist-url",
    "/system-settings/backer-claim-mode",
    "/system-settings/email-sender-mode",
    "/mail/test-send",
    "/fulfillment/reservations/confirmation-blast/execute",
    "/fulfillment/reservations/reopen-blast/execute",
    "/fulfillment/backer-codes/generate",
    "/policy/create",
    "/policy/42/activate",
    "/emergency/writes-disabled",
    "/emergency/full-lockdown",
    "/emergency/deactivate",
    "/emergency/mass-revoke-sessions",
    "/accounts/33333333-3333-4333-8333-333333333333/reset-credentials",
    "/accounts/33333333-3333-4333-8333-333333333333/ip-allowlist",
    "/accounts/33333333-3333-4333-8333-333333333333/sessions",
    "/sessions/44444444-4444-4444-8444-444444444444/revoke",
    "/users/123/erase",
    "/users/123/purge-records",
    "/users/123/case-notes",
    "/users/123/case-notes/9",
    "/users/123/case-notes/9/pin",
    "/ops/reap-embed-jobs",
    "/ops/cleanup-auth-onboarding",
    "/platform/readiness",
    "/platform/audience",
    "/platform/growth",
    "/platform/growth/recent",
    "/platform/uptime",
    "/support-services",
    "/support-services/recommendation_engine",
    "/support-services/recommendation_engine/policy",
  ])("allows mounted admin portal API path %s", (pathname) => {
    expect(isPrivPortalApiPath(pathname)).toBe(true);
  });

  test.each([
    "",
    "/",
    "/assets/index.js",
    "/index.html",
    "/unknown",
    "/accounts/1/not-a-route",
    "/ops/raw-script",
    "/emergency",
    "/system-settings",
    "/policy/42/delete",
  ])("rejects non-API or unsupported portal path %s", (pathname) => {
    expect(isPrivPortalApiPath(pathname)).toBe(false);
  });
});
