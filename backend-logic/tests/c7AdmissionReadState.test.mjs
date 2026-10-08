// C7: retry exhaustion updates media_admissions, leaving the moderation marker stale.
import { beforeEach, describe, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ moderation: [], admissions: [], reads: [], ledgerError: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from(table) {
  let columns = "*", single = false;
  const predicates = [];
  const q = {
    select(v) { columns = v; return q; }, eq(k, v) { predicates.push(r => r[k] === v); return q; },
    in(k, v) { predicates.push(r => v.includes(r[k])); return q; }, order() { return q; },
    maybeSingle() { single = true; return q; },
    then(resolve, reject) {
      h.reads.push({ table, columns });
      const source = table === "moderation_subject_state" ? h.moderation : table === "media_admissions" ? h.admissions : [];
      const rows = source.filter(r => predicates.every(p => p(r))).map(r => columns === "*" ? { ...r }
        : Object.fromEntries(columns.split(",").map(k => [k.trim(), r[k.trim()]])));
      return Promise.resolve({ data: single ? rows[0] || null : rows, error: table === "media_admissions" ? h.ledgerError : null }).then(resolve, reject);
    },
  }; return q;
} } }));
vi.mock("../shared/logger.js", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("../roraArch/services/contactBoundary.js", () => ({ filterContactContent: async items => items }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ filterLifecycleContent: async items => items }));
const { filterContentList, filterSingleItem } = await import("../moderationArch/moderation/readFilter.js");
const OWNER = 28, RECIPIENT = 30, ADMITTED = "2026-10-08T01:00:00Z", DECIDED = "2026-10-08T01:00:30Z";
function seed(type = "main_dm_message", id = "288") {
  h.moderation.push({ subject_type: type, subject_id: id, owner_user_id: OWNER,
    visibility_state: "soft_hidden", decision_state: "pending_review", reason_codes: [], actioned_by: null,
    created_at: ADMITTED, updated_at: ADMITTED,
    metadata: { admission: { admissionId: `admission-${id}`, revision: `revision-${id}`, state: "checking", heldAt: ADMITTED } } });
  h.admissions.push({ id: `admission-${id}`, subject_type: type, subject_id: id, revision: `revision-${id}`,
    owner_user_id: OWNER, state: "awaiting_review", hold_reason: "screening_unavailable", human_decision: null,
    admitted_at: ADMITTED, decided_at: DECIDED, released_at: null });
  return { id, sender_id: OWNER, body: "synthetic harmless caption", media: [], visibleAt: null };
}
const options = (subjectType = "main_dm_message", viewerUserId = OWNER) => ({ subjectType, viewerUserId });
const ledgerReads = () => h.reads.filter(r => r.table === "media_admissions");
beforeEach(() => { h.moderation = []; h.admissions = []; h.reads = []; h.ledgerError = null; });
describe("C7 current owner admission reads", () => {
  it.each(["main_dm_message", "verse_dm_message", "verse_chat_message"])("%s list and single use the ledger after exhaustion", async type => {
    const item = seed(type);
    for (const read of [async () => (await filterContentList([item], options(type)))[0], () => filterSingleItem(item, options(type))]) {
      const own = await read();
      expect(own._moderation).toMatchObject({ viewerVisibility: "under_review_notice",
        admission: { state: "awaiting_review", since: DECIDED, reasonCode: "screening_unavailable" }, review: { stage: "human" } });
      expect(JSON.stringify(own)).not.toContain("revision-");
      expect(JSON.stringify(own)).not.toContain("admission-");
    }
  });
  it("batches owner rows once and never looks up recipient admission details", async () => {
    const items = [seed(), seed("main_dm_message", "289")];
    await filterContentList(items, options());
    expect(ledgerReads()).toHaveLength(1);
    h.reads = [];
    expect(await filterContentList(items, options("main_dm_message", RECIPIENT))).toEqual([]);
    expect(ledgerReads()).toHaveLength(0);
  });
  it("an authorized reviewer gets the current state without exposing ledger internals", async () => {
    const item = seed();
    const own = await filterSingleItem(item, { ...options("main_dm_message", RECIPIENT), viewerTier: "mod" });
    expect(own._moderation).toMatchObject({ viewerVisibility: "full_audit", admission: { state: "awaiting_review" } });
    expect(JSON.stringify(own)).not.toContain("revision-");
    expect(ledgerReads()).toHaveLength(1);
  });
  it.each(["missing", "id", "revision", "owner_user_id", "subject_id", "subject_type", "state", "error", "missing_table", "marker"])("%s ledger cannot supply stale status or expose held content", async mismatch => {
    const item = seed();
    if (mismatch === "missing") h.admissions = [];
    else if (mismatch === "error") h.ledgerError = new Error("synthetic unavailable");
    else if (mismatch === "missing_table") h.ledgerError = { code: "42P01", message: "relation media_admissions does not exist" };
    else if (mismatch === "marker") delete h.moderation[0].metadata.admission.revision;
    else h.admissions[0][mismatch] = mismatch === "owner_user_id" ? 99 : "mismatch";
    const [own] = await filterContentList([item], options());
    expect(own._moderation.viewerVisibility).toBe("under_review_notice");
    expect(own._moderation.admission).toBeUndefined();
    expect(await filterSingleItem(item, options("main_dm_message", RECIPIENT))).toBeNull();
  });
  it.each(["quarantined", "removed"])("human %s decision wins over a racing released ledger", async visibility => {
    const item = seed();
    Object.assign(h.moderation[0], { visibility_state: visibility, actioned_by: "reviewer", reason_codes: ["human_hold"] });
    Object.assign(h.admissions[0], { state: "released", released_at: DECIDED });
    const own = await filterSingleItem(item, options());
    expect(own._moderation.admission.state).toBe(visibility === "removed" ? "refused" : "awaiting_review");
    expect(own._moderation.admission.reasonCode).toBe("human_hold");
    expect(own._moderation.review.stage).toBe("human");
  });
  it("a ledger release racing an older automatic hold does not announce release", async () => {
    const item = seed();
    Object.assign(h.admissions[0], { state: "released", released_at: DECIDED });
    const own = await filterSingleItem(item, options());
    expect(own._moderation.admission).toBeUndefined();
    expect(await filterSingleItem(item, options("main_dm_message", RECIPIENT))).toBeNull();
  });
  it("confirmed release shares the send-path timestamp and human stage", async () => {
    const item = seed();
    Object.assign(h.moderation[0], { visibility_state: "visible", decision_state: "clean" });
    Object.assign(h.admissions[0], { state: "released", released_at: DECIDED, human_decision: { actor: "reviewer" } });
    const own = await filterSingleItem(item, options());
    expect(own._moderation.admission).toEqual({ state: "released", since: DECIDED });
    expect(own._moderation.review).toEqual({ stage: "human" });
    expect((await filterSingleItem(item, options("main_dm_message", RECIPIENT)))._moderation.admission).toBeUndefined();
  });
  it("text and legacy holds need no admission query", async () => {
    const item = seed(); h.moderation[0].metadata = {};
    await filterContentList([item, { id: "text", sender_id: OWNER }], options());
    expect(ledgerReads()).toHaveLength(0);
  });
});
