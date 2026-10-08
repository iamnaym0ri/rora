// F-MW2: exercise the real repository projection and read filter together.
// The fake database honors select() rather than handing the filter full rows.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rows: [], reads: [], unavailable: false }));
vi.mock("../shared/db.js", () => ({ supabase: { from(table) {
  let columns = "*";
  const predicates = [];
  const q = {
    select(value) { columns = value; return q; },
    eq(key, value) { predicates.push((row) => row[key] === value); return q; },
    in(key, values) { predicates.push((row) => values.includes(row[key])); return q; },
    order() { return q; },
    then(resolve, reject) {
      h.reads.push({ table, columns });
      const rows = table === "moderation_subject_state" ? h.rows
        : table === "media_admissions" ? h.rows.filter((r) => r.metadata?.admission).map((r) => ({
          id: r.metadata.admission.admissionId, revision: r.metadata.admission.revision,
          subject_type: r.subject_type, subject_id: r.subject_id, owner_user_id: r.owner_user_id,
          state: r.visibility_state === "visible" ? "released" : r.visibility_state === "removed" ? "refused" : r.metadata.admission.state,
          admitted_at: r.created_at, hold_reason: r.reason_codes?.[0], human_decision: r.actioned_by ? { actor: r.actioned_by } : null,
        })) : [];
      const data = rows.filter((row) => predicates.every((p) => p(row))).map((row) =>
        columns === "*" ? { ...row } : Object.fromEntries(columns.split(",").map((key) => [key.trim(), row[key.trim()]])));
      return Promise.resolve({ data, error: h.unavailable ? new Error("store unavailable") : null }).then(resolve, reject);
    },
  };
  return q;
} } }));
vi.mock("../shared/logger.js", () => ({ logger: { error: vi.fn() } }));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async (items) => items }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async (items) => items }));

const { filterContentList, annotateContentPackets } = await import("../moderationArch/moderation/readFilter.js");
const OWNER = 28, RECIPIENT = 30, SINCE = "2026-10-07T23:11:00.953Z";
function state(subjectType, overrides = {}) {
  return {
    subject_type: subjectType, subject_id: "288", owner_user_id: OWNER,
    visibility_state: "soft_hidden", decision_state: "pending_review", reason_codes: [],
    actioned_by: null, created_at: SINCE, updated_at: SINCE,
    metadata: { admission: { state: "checking", heldAt: SINCE, admissionId: "internal-admission", revision: "internal-digest" }, privateAudit: "internal-audit" },
    ...overrides,
  };
}
const message = { id: 288, body: "synthetic message", visibleAt: null };
beforeEach(() => { h.rows = []; h.reads = []; h.unavailable = false; });

describe("message admission survives the database read projection", () => {
  for (const subjectType of ["main_dm_message", "verse_dm_message", "verse_chat_message"]) {
    it(`${subjectType}: checking is owner-only, with its original timestamp`, async () => {
      h.rows = [state(subjectType)];
      const [own] = await filterContentList([message], { subjectType, viewerUserId: OWNER });
      expect(own._moderation).toMatchObject({ viewerVisibility: "under_review_notice",
        admission: { state: "checking", since: SINCE }, review: { stage: "automated" } });
      expect(JSON.stringify(own)).not.toContain("internal-");
      expect(h.reads.filter((r) => r.table === "moderation_subject_state")).toHaveLength(1);
      expect(await filterContentList([message], { subjectType, viewerUserId: RECIPIENT })).toEqual([]);
    });
  }

  it("a real human hold remains awaiting_review even with an earlier checking marker", async () => {
    h.rows = [state("main_dm_message", { visibility_state: "quarantined", reason_codes: ["coverage_incomplete"] })];
    const [own] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(own._moderation).toMatchObject({ admission: { state: "awaiting_review", reasonCode: "coverage_incomplete" }, review: { stage: "human" } });
  });

  it.each([null, "reviewer"])("refused media remains redacted and reports the correct decision actor (%s)", async (actor) => {
    h.rows = [state("main_dm_message", { visibility_state: "removed", decision_state: "actioned", actioned_by: actor,
      reason_codes: ["adult_policy_violation"] })];
    const [own] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(own.body).toBe("[This message has been removed]");
    expect(own._moderation).toMatchObject({ viewerVisibility: "removed_notice", admission: { state: "refused" },
      review: { stage: actor ? "human" : "automated" } });
    expect(JSON.stringify(own)).not.toContain("reviewer");
    const [other] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: RECIPIENT });
    expect(other.body).toBeNull();
    expect(other._moderation.admission).toBeUndefined();
  });

  it.each([null, "reviewer"])("released media has owner status without disclosing admission metadata to recipients (%s)", async (actor) => {
    h.rows = [state("main_dm_message", { visibility_state: "visible", decision_state: "clean", actioned_by: actor })];
    const [own] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(own._moderation).toMatchObject({ admission: { state: "released" }, review: { stage: actor ? "human" : "automated" } });
    const [other] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: RECIPIENT });
    expect(other.body).toBe(message.body);
    expect(other._moderation.admission).toBeUndefined();
    expect(other._moderation.review).toBeUndefined();
    expect(JSON.stringify(other)).not.toContain("internal-");
  });

  it("legacy holds and ordinary messages do not acquire invented admission states", async () => {
    h.rows = [state("main_dm_message", { metadata: {}, visibility_state: "quarantined" })];
    const [legacy] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(legacy._moderation.viewerVisibility).toBe("under_review_notice");
    expect(legacy._moderation.admission).toBeUndefined();
    h.rows = [];
    const [text] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(text._moderation.admission).toBeUndefined();
  });

  it("a missing marker timestamp uses the matching ledger admission timestamp", async () => {
    h.rows = [state("main_dm_message", { metadata: { admission: { state: "checking", admissionId: "internal-admission", revision: "internal-digest" } } })];
    const [own] = await filterContentList([message], { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(own._moderation.admission.since).toBe(SINCE);
  });

  it("reads are batched and a failed suppression read still withholds every message", async () => {
    h.rows = [state("main_dm_message"), state("main_dm_message", { subject_id: "290" })];
    const messages = [message, { ...message, id: 290 }];
    const own = await filterContentList(messages, { subjectType: "main_dm_message", viewerUserId: OWNER });
    expect(own.map((m) => m._moderation.admission.state)).toEqual(["checking", "checking"]);
    expect(h.reads.filter((r) => r.table === "moderation_subject_state")).toHaveLength(1);
    h.unavailable = true;
    expect(await filterContentList(messages, { subjectType: "main_dm_message", viewerUserId: OWNER })).toEqual([]);
  });

  it("the shared projection also preserves publication-gate status for feed owners only", async () => {
    h.rows = [state("post", { metadata: { publicationGate: { hold: true, heldAt: SINCE, holdReason: "uncertain_result" } } })];
    const packets = [{ content: { contentId: 288 }, meta: { authorUserId: OWNER } }];
    const [own] = await annotateContentPackets(packets, { viewerUserId: OWNER });
    expect(own.moderation.admission).toEqual({ state: "checking", since: SINCE });
    expect(await annotateContentPackets(packets, { viewerUserId: RECIPIENT })).toEqual([]);
  });
});
