// CS-3 (PS-SAFE-API-908, owner 31 Oct): the child_grooming report reason. The contract
// (docs/reports/platform-sweep-2026-10/server/contracts/report-reasons-contract.json) is pinned to the code, and the
// one restricted child-safety set is the same in all four places that hold it: the API, the database (migration 18),
// the portal and the media worker. The database's reason constraint equals the API's reportable vocabulary exactly.
import fs from "node:fs";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const C = await import("../moderationArch/shared/contracts.js");
const portal = await import("../../rora-admin-portal/src/lib/constants.js");
const portalSafety = await import("../../rora-admin-portal/src/lib/mediaSafety.js");
const { childSafetyReasonCodes } = await import("../moderationArch/moderation/reportContext.js");
const verseCs = await import("../verseArch/services/verseChildSafetyReport.js");
const verseSchema = await import("../verseArch/schemas/verseModerationReportCreateSchema.js");
const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const contract = JSON.parse(read("../../docs/reports/platform-sweep-2026-10/server/contracts/report-reasons-contract.json"));
const m18 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.sql");
const worker = read("../../embed-worker/media_policy.py");
const quoted = (text) => [...text.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);

describe("report-reasons contract (child_grooming)", () => {
  test("the Report overlay lists it after csam with the owner's label, no details required", () => {
    expect(contract.version).toBe("report-reasons-2026-10-31.2");
    expect(C.MAIN_REPORT_REASONS.map((r) => r.code)).toEqual(contract.listOrder);
    expect(C.MAIN_REPORT_REASONS.find((r) => r.code === "child_grooming")).toEqual({
      code: "child_grooming", label: "A child is being groomed or exploited", detailsRequired: false });
    expect(C.ALL_REASON_CODES).toContain("child_grooming");
  });

  test("it is a child-safety report: restricted (owner never told), pinned in the child-safety queue, not hard policy", () => {
    expect(C.CHILD_SAFETY_RESTRICTED_CODES.has("child_grooming")).toBe(true);
    expect(C.ownerSafeReasonCode("child_grooming")).toBeNull();
    expect(childSafetyReasonCodes()).toContain("child_grooming");
    expect(C.HARD_POLICY_REASONS.has("child_grooming")).toBe(false);
  });

  test("the restricted set is the same in the database, the portal and the worker", () => {
    const db = m18.match(/AS \$function\$ SELECT ARRAY\[([^\]]+)\]::text\[\] \$function\$\$def\$/);
    expect(db).not.toBeNull();
    const dbSet = new Set(quoted(db[1]));
    expect(dbSet.has("child_grooming")).toBe(true);
    // The API set also holds the L1 system code child_safety_match (written beside csam_match); the database list
    // has never carried it (unchanged here), so compare without it.
    const api = new Set([...C.CHILD_SAFETY_RESTRICTED_CODES].filter((c) => c !== "child_safety_match"));
    expect(dbSet).toEqual(api);
    expect(portalSafety.CHILD_SAFETY_RESTRICTED_CODES).toEqual(C.CHILD_SAFETY_RESTRICTED_CODES);
    const py = worker.match(/CHILD_SAFETY_RESTRICTED_CODES = frozenset\(\{([\s\S]*?)\}\)/);
    expect(new Set([...py[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]))).toEqual(api);
  });

  test("the database's reason constraint (migration 18) equals the API's reportable vocabulary; the portal lists it", () => {
    const check = m18.match(/ADD CONSTRAINT content_reports_reason_code_check CHECK \(reason_code IN \(([\s\S]*?)\)\) NOT VALID/);
    expect(check).not.toBeNull();
    expect(new Set(quoted(check[1]))).toEqual(new Set(C.ALL_REASON_CODES));
    expect(portal.REASON_CODES).toEqual(expect.arrayContaining(C.ALL_REASON_CODES));
    expect(portal.REPORT_REASON_LABELS.child_grooming).toBe("A child is being groomed or exploited");
  });

  test("a child_grooming report starts the same preservation as csam (both the trigger and the function)", () => {
    expect(m18).toMatch(/WHEN \(NEW\.reason_code IN \('csam', 'child_grooming'\) AND NEW\.subject_type IN/);
    expect(m18).toMatch(/r\.reason_code IS NULL OR r\.reason_code NOT IN \('csam', 'child_grooming'\)/);
  });

  test("Verse-local (.2): the child-safety reasons are routed away from Verse moderators, with the global labels and mapping", () => {
    const v = contract.verseLocal;
    expect([...verseCs.CHILD_SAFETY_VERSE_REASONS]).toEqual(["csam", "child_grooming"]);
    expect(verseCs.CHILD_SAFETY_VERSE_REASONS.every((c) => C.CHILD_SAFETY_RESTRICTED_CODES.has(c))).toBe(true);
    // Not Verse moderation reasons: Verse moderators' vocabulary is unchanged and never holds them.
    expect(verseSchema.VERSE_MODERATION_REASONS.some((c) => verseCs.isChildSafetyVerseReason(c))).toBe(false);
    expect(v.mapping.map((m) => [m.target_type, m.subjectType])).toEqual([["message", "verse_chat_message"], ["post", "post"], ["user", "verse_profile"]]);
    expect(v.mapping.map((m) => m.target_type)).toEqual([...verseCs.CHILD_SAFETY_VERSE_TARGETS]);
    expect(v.mapping.every((m) => C.ALL_SUBJECT_TYPES.includes(m.subjectType))).toBe(true);
    for (const code of verseCs.CHILD_SAFETY_VERSE_REASONS) expect(v.labels[code]).toBe(C.MAIN_REPORT_REASONS.find((r) => r.code === code).label);
    expect([v.copy.intro, v.copy.detailsPlaceholder, v.copy.success].join(" ")).not.toMatch(/moderator/i);
    expect(m18).toMatch(/NEW\.subject_type IN \([^)]*'verse_profile'/);
  });
});
