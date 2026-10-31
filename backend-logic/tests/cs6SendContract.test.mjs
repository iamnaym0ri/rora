// CS-6 item 2 (PS-SAFE-API-912): the cs6-send contract's examples are what the server's own projection produces
// (docs/reports/platform-sweep-2026-10/server/contracts/cs6-send-contract.json). The 'failed' state is G2
// (PLATFORM-SWEEP 20): produced by the projection since cs6-send-2026-10-31.3, with no reason shown.
import fs from "node:fs";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const { ownerAdmissionView } = await import("../shared/mediaAdmission.js");
const contract = JSON.parse(fs.readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-send-contract.json", import.meta.url), "utf8"));
const T = "2026-10-31T10:00:00.000Z";
const view = (example) => ({ admission: example._moderation.admission, review: example._moderation.review });

describe("cs6-send contract examples", () => {
  test("checking, awaiting_review, released, refused and a child-safety refusal match the owner projection", () => {
    const ex = contract.examples;
    expect(contract.version).toBe("cs6-send-2026-10-31.3");
    expect(ownerAdmissionView({ state: "checking", admitted_at: T })).toEqual(view(ex.checking));
    expect(ownerAdmissionView({ state: "awaiting_review", admitted_at: T, decided_at: T, hold_reason: "adult_policy_violation" })).toEqual(view(ex.awaitingReview));
    expect(ownerAdmissionView({ state: "released", admitted_at: T, released_at: T })).toEqual(view(ex.released));
    expect(ownerAdmissionView({ state: "refused", admitted_at: T, decided_at: T, hold_reason: "adult_policy_violation" })).toEqual(view(ex.refused));
    // A child-safety reason is never shown to the owner.
    expect(ownerAdmissionView({ state: "refused", admitted_at: T, decided_at: T, hold_reason: "csam_match" })).toEqual(view(ex.refusedChildSafety));
  });

  test("'failed' (G2, migration 20) is what the projection produces: no reason, automated stage", () => {
    expect(contract.examples.failed.status).toMatch(/G2/);
    expect(ownerAdmissionView({ state: "failed", admitted_at: T, decided_at: T, hold_reason: "screening_unavailable" })).toEqual(view(contract.examples.failed));
  });

  test("the read filter's owner views the contract relies on: removed_notice for a removal, under_review_notice for a hold", () => {
    const src = fs.readFileSync(new URL("../moderationArch/moderation/readFilter.js", import.meta.url), "utf8");
    expect(src).toMatch(/if \(isOwner\) \{[\s\S]{0,200}viewerVisibility: "removed_notice"/);
    expect(src).toMatch(/if \(isOwner\) \{\s*return addModerationFields\(item, modState, \{[^}]*viewerVisibility: "under_review_notice"/);
  });
});
