// The attestation policy file and the decision it produces (A4R, R1b).
//
// The database function is proved against a real Postgres in
// `accountCopyReview.pgproof.mjs`. What is proved here is the part that decides
// what gets SENT to it: which facts may be standing, which must be said every
// time, and what happens when the retention window behind the default review
// date was never actually verified.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const { OUTCOMES, buildDecision, composeReason, readPolicy, verifiedRetentionDays } =
  await import("../scripts/recordAccountCopyReview.mjs");

const POLICY = {
  storesCovered: ["recovery points", "storage objects"],
  ownershipBasis: "owner_user_id and created_by_*",
  backupRestoreControl: { control: "erasures reapplied from a ledger held outside the point", verifiedRetentionWindowDays: 7 },
  thirdPartyCopies: "CDN cache only, expired within an hour",
  evidenceReference: "restricted-ops://copy-review/2026",
};

let dir;
beforeEach(() => { dir = mkdtempSync(path.join(os.tmpdir(), "a4r-policy-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function writePolicy(body, mode = 0o600, name = "policy.json") {
  const file = path.join(dir, name);
  writeFileSync(file, typeof body === "string" ? body : JSON.stringify(body, null, 2));
  chmodSync(file, mode);
  return file;
}

describe("the policy file", () => {
  it("refuses a missing, relative, unreadable or world-readable file — there is no implicit fallback", async () => {
    await expect(readPolicy(path.join(dir, "absent.json"))).rejects.toThrow("policy_file_required");
    await expect(readPolicy("policy.json")).rejects.toThrow("policy_path_must_be_absolute");
    await expect(readPolicy(writePolicy("{not json"))).rejects.toThrow("policy_file_unreadable");
    await expect(readPolicy(writePolicy(POLICY, 0o644))).rejects.toThrow("policy_file_must_be_private_0600");
    await expect(readPolicy(writePolicy(POLICY, 0o640))).rejects.toThrow("policy_file_must_be_private_0600");
  });

  it("refuses a policy that tries to supply the decision", async () => {
    await expect(readPolicy(writePolicy({ ...POLICY, outcome: "copies_cleared" })))
      .rejects.toThrow("policy_may_not_supply_outcome");
    await expect(readPolicy(writePolicy({ ...POLICY, requestId: 12 })))
      .rejects.toThrow("policy_may_not_supply_requestId");
  });

  it("refuses an incomplete policy and names what is missing", async () => {
    const { ownershipBasis, ...rest } = POLICY;
    await expect(readPolicy(writePolicy(rest))).rejects.toThrow("policy_incomplete");
    await expect(readPolicy(writePolicy({ ...POLICY, thirdPartyCopies: "" }))).rejects.toThrow("policy_incomplete");
  });

  it("hashes the bytes it read, not a re-serialisation of them", async () => {
    const text = `${JSON.stringify(POLICY, null, 2)}`;
    const file = writePolicy(text);
    const { policy, sha256 } = await readPolicy(file);
    expect(sha256).toBe(createHash("sha256").update(text).digest("hex"));
    expect(policy.evidenceReference).toBe(POLICY.evidenceReference);
    // Whitespace alone changes the signature, because the signature names text.
    const spaced = await readPolicy(writePolicy(`${text}\n`, 0o600, "spaced.json"));
    expect(spaced.sha256).not.toBe(sha256);
  });

  it("the shipped example is a template that cannot silently unblock anything", async () => {
    // The checked-in file is world-readable, as a repository file must be; the
    // operator copies it to a private path. Copy it the same way to read it.
    const source = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../scripts/copy-review-policy.example.json");
    const example = await readPolicy(writePolicy(readFileSync(source, "utf8"), 0o600, "example.json"));
    expect(verifiedRetentionDays(example.policy)).toBe(null);
    expect(() => buildDecision({
      policy: example.policy, policySha256: example.sha256,
      run: { outcome: OUTCOMES.CLEARED }, purgeAfter: "2026-10-23T00:00:00.000Z",
    })).toThrow("next_review_at_required_without_verified_retention_window");
  });
});

describe("the decision", () => {
  const base = { policy: POLICY, policySha256: "a".repeat(64), purgeAfter: "2026-10-23T00:00:00.000Z" };

  it("requires an outcome, every time, with no default", () => {
    expect(() => buildDecision({ ...base, run: {} })).toThrow("outcome_required");
    expect(() => buildDecision({ ...base, run: { outcome: "" } })).toThrow("outcome_required");
    expect(() => buildDecision({ ...base, run: { outcome: "fine" } })).toThrow("outcome_required");
  });

  it("composes the cleared reason from the policy, so the words cannot drift from it", () => {
    const decision = buildDecision({ ...base, run: { outcome: OUTCOMES.CLEARED } });
    expect(decision.reason).toContain("recovery points; storage objects");
    expect(decision.reason).toContain("owner_user_id and created_by_*");
    expect(decision.reason).toContain("verified backup retention: 7 days");
    expect(decision.reason).toContain("CDN cache only");
    expect(decision.policySha256).toBe("a".repeat(64));
  });

  it("will not compose a standing reason for an outstanding outcome", () => {
    // Saying "everything is covered" while recording that it is not is the
    // exact false attestation this surface exists to prevent.
    expect(() => buildDecision({ ...base, run: { outcome: OUTCOMES.OUTSTANDING } }))
      .toThrow("reason_required_for_outstanding_outcome");
    const decision = buildDecision({
      ...base, run: { outcome: OUTCOMES.OUTSTANDING, reason: "a provider copy is still outstanding" },
    });
    expect(decision.reason).toBe("a provider copy is still outstanding");
    expect(decision.outcome).toBe(OUTCOMES.OUTSTANDING);
  });

  it("lets any policy field be overridden per run, and shows the override in the reason", () => {
    const decision = buildDecision({
      ...base,
      run: { outcome: OUTCOMES.CLEARED, thirdPartyCopies: "a processor copy was removed under ticket 41" },
    });
    expect(decision.reason).toContain("a processor copy was removed under ticket 41");
    expect(decision.reason).not.toContain("CDN cache only");
  });

  it("defaults the review date to the deadline plus the verified window plus a week", () => {
    const decision = buildDecision({ ...base, run: { outcome: OUTCOMES.CLEARED } });
    // 2026-10-23 + 7 days retention + 7 days = 2026-11-06.
    expect(decision.nextReviewAt).toBe("2026-11-06T00:00:00.000Z");
  });

  it("refuses to invent a review date when the retention window was never verified", () => {
    const unverified = { ...POLICY, backupRestoreControl: { control: "c", verifiedRetentionWindowDays: null } };
    expect(() => buildDecision({ ...base, policy: unverified, run: { outcome: OUTCOMES.CLEARED } }))
      .toThrow("next_review_at_required_without_verified_retention_window");
    // …and says so in the permanent record when the run names its own date.
    const decision = buildDecision({
      ...base, policy: unverified,
      run: { outcome: OUTCOMES.CLEARED, nextReviewAt: "2026-12-01T00:00:00.000Z" },
    });
    expect(decision.reason).toContain("verified backup retention: NOT VERIFIED");
    expect(decision.nextReviewAt).toBe("2026-12-01T00:00:00.000Z");
  });

  it("treats a zero or nonsense retention window as unverified rather than as a number", () => {
    for (const value of [0, -3, "thirty", null, undefined]) {
      expect(verifiedRetentionDays({ backupRestoreControl: { verifiedRetentionWindowDays: value } })).toBe(null);
    }
    expect(composeReason({ ...POLICY, backupRestoreControl: { verifiedRetentionWindowDays: 0 } }))
      .toContain("NOT VERIFIED");
  });

  it("carries exceptions through as an array and defaults to none", () => {
    expect(buildDecision({ ...base, run: { outcome: OUTCOMES.CLEARED } }).exceptions).toEqual([]);
    const held = [{ kind: "note", key: "7", hash: "f".repeat(64), assessmentReference: "a", reason: "a narrow hold" }];
    expect(buildDecision({ ...base, run: { outcome: OUTCOMES.CLEARED, exceptions: held } }).exceptions).toEqual(held);
  });
});
