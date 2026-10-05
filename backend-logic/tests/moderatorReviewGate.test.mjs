/**
 * Phase 8B follow-up (§5.2, §5.3) — the tier gate and the portal mount for the
 * two moderator tools, through modules that exist on both the old and the new
 * code, so this file fails on the old code by behaviour rather than by a
 * missing import.
 *
 *   node --test tests/moderatorReviewGate.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL ||= "http://gate-tests.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "gate-tests-not-a-real-key";
process.env.LOG_LEVEL ||= "silent";

const { canDo, getAvailableActions } = await import("../moderationArch/privilege/privilegePolicyGate.js");
const { isPrivPortalApiPath } = await import("../moderationArch/privilege/privPortalRouteAllowlist.js");
const { classifyPortalRequest } = await import("../moderationArch/privilege/privPortalRequestClass.js");

const mod = { id: "m", tier: "mod" };
const admin = { id: "a", tier: "admin" };
const root = { id: "r", tier: "root" };

test("§5.2 raising an enforced classification is a mod action; lowering it is admin", () => {
  assert.equal(canDo(mod, "classify_content"), true, "a moderator can classify (the safe direction)");
  assert.equal(canDo(mod, "declassify_content"), false, "a moderator cannot lower a classification");
  assert.equal(canDo(admin, "declassify_content"), true);
  assert.equal(canDo(root, "declassify_content"), true);
  assert.ok(getAvailableActions("mod").includes("classify_content"));
  assert.ok(!getAvailableActions("mod").includes("declassify_content"));
});

test("§5.3 viewing a subject's media under review is a mod action (the first of several gates)", () => {
  assert.equal(canDo(mod, "review_subject_media"), true);
  assert.equal(canDo({ id: "x", tier: "user" }, "review_subject_media"), false, "no ordinary tier exists in the gate");
  assert.ok(getAvailableActions("mod").includes("review_subject_media"));
});

test("§5.3 the review byte path reaches the privilege router, and only its exact shape does", () => {
  for (const path of ["/queue/item/post/3469/media/0", "/queue/item/verse_chat_message/0f2b8a6e-4c1d-4e5f-9a7b-1c2d3e4f5a6b/media/12"]) {
    assert.equal(isPrivPortalApiPath(path), true, path);
    // An <img>/<video> request: not a document, not a static asset.
    assert.equal(classifyPortalRequest({ method: "GET", portalPath: path, accept: "image/avif,image/webp,*/*", secFetchDest: "image" }), "api", path);
    assert.equal(classifyPortalRequest({ method: "GET", portalPath: path, accept: "*/*", secFetchDest: "video" }), "api", path);
  }
  for (const path of ["/queue/item/post/1/media/0.jpg", "/queue/item/post/1/media/123", "/queue/item/post/1/media", "/queue/item/post/1/media/0/x",
    "/queue/item/POST!/1/media/0", "/queue/item/post/1/media/-1"]) {
    assert.notEqual(classifyPortalRequest({ method: "GET", portalPath: path, accept: "image/*", secFetchDest: "image" }), "api", path);
  }
  // The classify action rides the existing /actions/* pattern.
  assert.equal(isPrivPortalApiPath("/actions/classify"), true);
});
