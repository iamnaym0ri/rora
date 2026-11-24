// REFINEMENT #2692 (owner, 23 Nov 2026): privacy r18 and terms r11 take effect by themselves at 00:00 UTC on 2 December
// 2026. Pinned here: the readiness rule (shared/legal/releaseGuard.mjs inspectScheduledActivation), which pairs the API
// may present before and after the boundary (contracts/legalCatalog.js), the job's compare-and-swap
// (services/legalActivationService.js), the job's registration, and the two request paths that follow the database
// selection (services/legalConsentService.js). The disposable-stack dry run is tests/legalScheduledActivation.pgproof.mjs.
// Release 2.2.19z.3 (owner O7, 24 Nov): restated to the successor pair, privacy r19 + terms r12 (legalR19Correction.test.mjs;
// step L19 repoints the notice record). Release 2.2.19z.5 (#2780): restated again, to privacy r20 + terms r13
// (legalR20Correction.test.mjs; step L20). The "r13 + r20" labels below were "r13 + r20", before that "r11 + r18".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";

const h = vi.hoisted(() => ({ tables: {}, errors: {}, updates: [], armed: null }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../mediaArch/knownContent/photoDnaNotice.js", () => ({ publicInterimNotices: (notices) => notices }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q,
    maybeSingle: async () => ({ data: h.tables[table] ?? null, error: h.errors[table] ?? null }),
    single: async () => ({ data: h.tables[table] ?? null, error: h.errors[table] ?? null }),
    then: (resolve) => resolve({ data: h.tables[table] ?? [], error: null }) };
  return q; } } }));

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";

const read = (p) => JSON.parse(fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8"));
const catalog = read("shared/legal/catalog.json");
const release = read("shared/legal/release.json");
// The release as it must read on 1 December: every recorded prerequisite true. Nothing else differs.
const armed = { ...release, activationAllowed: true, requirements: Object.fromEntries(Object.keys(release.requirements).map((k) => [k, true])) };
// Since 2.2.19z.6 (#2807) today's release IS armed; the fail-closed cases below use the release as it read before that.
const unarmed = { ...release, activationAllowed: false };
const OLD = { terms: "terms:2026-03-12:0fd2e027afe65b6a", privacy: "privacy:2026-09-05:067c5d437baa43d7" };
const NEW = { terms: "terms:2026-11-24.r13:83469c3a9122a890", privacy: "privacy:2026-11-24.r20:11fe6c6431bf82a6" };
const row = (pair) => ({ terms_id: pair.terms, privacy_id: pair.privacy });
// The live notice record (read 23 Nov): r13 + r20, /legal/upcoming, 31 days, the 31 Oct events, 2 December.
const NOTICE = { ...row(NEW), effective_date: "2026-12-02" };
const BEFORE = new Date("2026-12-01T23:59:59.999Z"), AT = new Date("2026-12-02T00:00:00.000Z");

const { inspectScheduledActivation } = await import("../../shared/legal/releaseGuard.mjs");
const legalCatalogModule = await import("../roraArch/contracts/legalCatalog.js");
const { createLegalSelection, validateShownLegal } = legalCatalogModule;
const { runScheduledLegalActivation } = await import("../roraArch/services/legalActivationService.js");

// A fake PostgREST client for the job: reads per table, and the one update with its filters.
function fakeDb({ notice = NOTICE, selected = row(OLD), updateRows } = {}) {
  const state = { selected: { ...selected }, updates: [] };
  return { state, from: (table) => {
    const filters = []; let patch = null;
    const q = { select: () => q, eq: (column, value) => { filters.push([column, value]); return q; },
      update: (values) => { patch = values; return q; },
      maybeSingle: async () => ({ data: table === "legal_upcoming_notice" ? notice : { ...state.selected }, error: null }),
      then: (resolve) => {
        state.updates.push({ table, patch, filters });
        const hit = filters.every(([c, v]) => c === "singleton" ? v === true : state.selected[c] === v);
        if (updateRows !== undefined) return resolve({ data: updateRows(state), error: null });
        if (hit) Object.assign(state.selected, patch);
        return resolve({ data: hit ? [{ ...state.selected }] : [], error: null });
      } };
    return q; } };
}

describe("the readiness rule: 00:00 UTC on the effective date, and only with every prerequisite recorded", () => {
  it("today's release is armed (2.2.19z.6, #2807): not due before 00:00 UTC on 2 December, due at it with no issues", () => {
    expect(release).toEqual(armed);
    expect(inspectScheduledActivation(catalog, release, { notice: NOTICE, now: BEFORE })).toMatchObject({ due: false, issues: [] });
    const r = inspectScheduledActivation(catalog, release, { notice: NOTICE, now: AT });
    expect(r).toMatchObject({ due: true, effectiveDate: "2026-12-02", selection: NEW, issues: [] });
    // Unarmed, only the switch would block: every prerequisite is recorded (14 of 14, #2804).
    expect(inspectScheduledActivation(catalog, unarmed, { notice: NOTICE, now: AT }).issues).toEqual(["release_prerequisites_unresolved"]);
  });
  it("armed: not due one millisecond before 00:00 UTC on 2 December, due at it, no issues", () => {
    expect(inspectScheduledActivation(catalog, armed, { notice: NOTICE, now: BEFORE })).toMatchObject({ due: false, issues: [] });
    expect(inspectScheduledActivation(catalog, armed, { notice: NOTICE, now: AT })).toMatchObject({ due: true, issues: [] });
    // 1 December 18:00 in Chicago is already 2 December 00:00 UTC: the zone is UTC, not the operator's.
    expect(inspectScheduledActivation(catalog, armed, { now: new Date("2026-12-01T18:00:00-06:00") }).due).toBe(true);
  });
  it("one prerequisite false, a notice naming another pair or date, or a changed document each block it", () => {
    const one = { ...armed, requirements: { ...armed.requirements, mailbox_delivery: false } };
    expect(inspectScheduledActivation(catalog, one, { now: AT }).issues).toEqual(["release_evidence_incomplete"]);
    expect(inspectScheduledActivation(catalog, armed, { notice: { ...NOTICE, privacy_id: "privacy:2026-11-21.r17:1f7635730ad0538c" }, now: AT }).issues)
      .toEqual(["notice_privacy_mismatch"]);
    expect(inspectScheduledActivation(catalog, armed, { notice: { ...NOTICE, effective_date: "2026-12-09" }, now: AT }).issues)
      .toEqual(["notice_effective_date_mismatch"]);
    const changed = structuredClone(catalog); changed.documents[NEW.privacy].contentText += " ";
    expect(inspectScheduledActivation(changed, armed, { now: AT }).issues).toEqual(["upcoming_privacy_content_mismatch"]);
  });
});

describe("which pairs the API may present", () => {
  it("armed: the bundled pair always; the upcoming pair only from 00:00 UTC on 2 December", () => {
    const s = createLegalSelection(catalog, armed);
    expect(s.presentableLegalPairs({ now: BEFORE })).toEqual([OLD]);
    expect(s.presentableLegalPairs({ now: AT })).toEqual([OLD, NEW]);
    expect(s.servedLegalPair(row(NEW), { now: BEFORE })).toBeNull();
    expect(s.servedLegalPair(row(NEW), { now: AT })).toEqual(NEW);
    expect(s.servedLegalPair(row(OLD), { now: AT })).toEqual(OLD);
  });
  it("an unarmed release: the upcoming pair is never presentable, even after the date (fail closed)", () => {
    const s = createLegalSelection(catalog, unarmed);
    expect(s.presentableLegalPairs({ now: new Date("2027-01-01T00:00:00Z") })).toEqual([OLD]);
    const shown = (pair) => ({ shownLegal: { idempotencyKey: "0b7c6a2e-8f1d-4c3b-9a5e-1d2c3b4a5f60",
      terms: { id: pair.terms, sha256: catalog.documents[pair.terms].sha256 }, privacy: { id: pair.privacy, sha256: catalog.documents[pair.privacy].sha256 } } });
    // The deployed module reads today's (armed, 2.2.19z.6) release: r13 + r20 is refused as stale before 00:00 UTC on
    // 2 December and accepted from it; the bundled pair is accepted throughout.
    expect(validateShownLegal(shown(OLD), { now: AT }).terms.id).toBe(OLD.terms);
    expect(() => validateShownLegal(shown(NEW), { now: BEFORE })).toThrow(expect.objectContaining({ code: "legal_version_stale", status: 409 }));
    expect(validateShownLegal(shown(NEW), { now: AT }).terms.id).toBe(NEW.terms);
  });
});

describe("the job (essential.legal_activation)", () => {
  const log = () => ({ info: vi.fn(), error: vi.fn() });
  it("is registered with the essential scheduler", async () => {
    const { essentialJobs } = await import("../roraArch/services/accountLifecycleScheduler.js");
    expect(essentialJobs().map((j) => j.name)).toContain("legal_activation");
  });
  it("before 00:00 UTC on 2 December: reads only, writes nothing", async () => {
    const db = fakeDb();
    expect(await runScheduledLegalActivation({ now: BEFORE, db, release: armed, log: log() })).toEqual({ activated: 0 });
    expect(db.state.updates).toEqual([]);
  });
  it("at 00:00 UTC, armed: one compare-and-swap from the bundled pair to r13 + r20", async () => {
    const db = fakeDb(), l = log();
    expect(await runScheduledLegalActivation({ now: AT, db, release: armed, log: l })).toEqual({ activated: 1 });
    expect(db.state.updates).toEqual([{ table: "legal_current_documents", patch: row(NEW),
      filters: [["singleton", true], ["terms_id", OLD.terms], ["privacy_id", OLD.privacy]] }]);
    expect(db.state.selected).toEqual(row(NEW));
    expect(l.info).toHaveBeenCalledOnce();
  });
  it("then does nothing: already in force", async () => {
    const db = fakeDb({ selected: row(NEW) });
    expect(await runScheduledLegalActivation({ now: AT, db, release: armed, log: log() })).toEqual({ activated: 0 });
    expect(db.state.updates).toEqual([]);
  });
  it("due but not armed: fails with legal_activation_blocked, writes nothing, names the issues", async () => {
    const db = fakeDb(), l = log();
    await expect(runScheduledLegalActivation({ now: AT, db, release: unarmed, log: l })).rejects.toMatchObject({ code: "legal_activation_blocked" });
    expect(db.state.updates).toEqual([]);
    expect(l.error.mock.calls[0][0].issues).toEqual(["release_prerequisites_unresolved"]); // 14 of 14 since #2804
  });
  it("a selection it did not expect is never overwritten; a lost race to the same pair is fine", async () => {
    const other = fakeDb({ selected: { terms_id: OLD.terms, privacy_id: "privacy:2026-09-08.r5:846bdf702679b580" } });
    await expect(runScheduledLegalActivation({ now: AT, db: other, release: armed, log: log() })).rejects.toMatchObject({ code: "legal_activation_selection_unexpected" });
    expect(other.state.updates).toEqual([]);
    const raced = fakeDb({ updateRows: (state) => { Object.assign(state.selected, row(NEW)); return []; } });
    expect(await runScheduledLegalActivation({ now: AT, db: raced, release: armed, log: log() })).toEqual({ activated: 0 });
  });
});

describe("request paths follow the database selection", () => {
  let consent;
  beforeEach(async () => {
    vi.resetModules();
    h.tables = {}; h.errors = {};
    vi.doMock("../roraArch/contracts/legalCatalog.js", async (importOriginal) => {
      const original = await importOriginal();
      return { ...original, ...original.createLegalSelection(original.legalCatalog, h.armed ? armed : unarmed) };
    });
    vi.doMock("../roraArch/models/settingsModel.js", () => ({ getSettingsRow: async () => ({ settings: {} }) }));
    vi.doMock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: async () => null }));
  });
  afterEach(() => { vi.useRealTimers(); vi.doUnmock("../roraArch/contracts/legalCatalog.js"); });
  const catalogResponse = async () => {
    consent = await import("../roraArch/services/legalConsentService.js");
    let body; const res = { set() { return this; }, json(b) { body = b; return this; } };
    await consent.getPublicLegalCatalog({}, res); return body;
  };
  it("GET /legal/catalog before the switch: current = the bundled pair, upcoming = r13 + r20 on 2 December (unchanged answer)", async () => {
    h.armed = true; vi.useFakeTimers({ now: BEFORE, toFake: ["Date"] });
    h.tables = { legal_current_documents: row(OLD), legal_upcoming_notice: { ...NOTICE, notice_path: "/legal/upcoming" } };
    const body = await catalogResponse();
    expect(body.current).toEqual(OLD);
    expect(body.upcoming).toMatchObject({ terms: NEW.terms, privacy: NEW.privacy, effectiveDate: "2026-12-02" });
  });
  it("after the switch: current = r13 + r20 and nothing is upcoming", async () => {
    h.armed = true; vi.useFakeTimers({ now: new Date("2026-12-02T00:01:00Z"), toFake: ["Date"] });
    h.tables = { legal_current_documents: row(NEW), legal_upcoming_notice: NOTICE };
    const body = await catalogResponse();
    expect(body.current).toEqual(NEW);
    expect(body.upcoming).toBeNull();
  });
  it("legal status after the switch: the new pair is required, and an older acceptance does not satisfy it", async () => {
    h.armed = true; vi.useFakeTimers({ now: new Date("2026-12-02T00:01:00Z"), toFake: ["Date"] });
    h.tables = { legal_current_documents: row(NEW), legal_acceptance_events: [{ id: "e1", ...row(OLD), accepted_at: "2026-11-01T00:00:00Z", action: "existing_user" }],
      rora: { created_at: "2026-01-01T00:00:00Z" } };
    consent = await import("../roraArch/services/legalConsentService.js");
    const status = await consent.getLegalStatusForUser(28);
    expect(status).toMatchObject({ acceptedAll: false, requiredVersions: { terms: "2026-11-24.r13", privacy: "2026-11-24.r20" } });
    h.tables.legal_acceptance_events.unshift({ id: "e2", ...row(NEW), accepted_at: "2026-12-02T00:02:00Z", action: "existing_user" });
    expect((await consent.getLegalStatusForUser(28)).acceptedAll).toBe(true);
  });
  it("not armed: a database naming r13 + r20 is refused as stale (the build cannot present it)", async () => {
    h.armed = false; vi.useFakeTimers({ now: new Date("2026-12-02T00:01:00Z"), toFake: ["Date"] });
    h.tables = { legal_current_documents: row(NEW), legal_acceptance_events: [], rora: { created_at: "2026-01-01T00:00:00Z" } };
    consent = await import("../roraArch/services/legalConsentService.js");
    await expect(consent.getLegalStatusForUser(28)).rejects.toMatchObject({ code: "legal_version_stale" });
  });
});

describe("the birthday routes' shown-privacy header", () => {
  it("accepts the bundled privacy always and r20 only once the scheduled pair is presentable", async () => {
    const { createLegalReleaseBoundary } = await import("../middlewares/legalReleaseBoundary.js");
    const call = (boundary, header) => { let status = 200; const res = { status(c) { status = c; return this; }, set() { return this; }, json() { return this; } };
      let passed = false; boundary({ method: "POST", path: "/rora/main/auth/complete-birthday", get: () => header }, res, () => { passed = true; }); return passed ? 200 : status; };
    const serving = () => ({ shown: { ...OLD } });
    const before = createLegalReleaseBoundary(serving, () => null), after = createLegalReleaseBoundary(serving, () => ({ ...NEW }));
    expect([call(before, OLD.privacy), call(before, NEW.privacy), call(before, undefined)]).toEqual([200, 409, 409]);
    expect([call(after, OLD.privacy), call(after, NEW.privacy), call(after, "privacy:x")]).toEqual([200, 200, 409]);
  });
});
