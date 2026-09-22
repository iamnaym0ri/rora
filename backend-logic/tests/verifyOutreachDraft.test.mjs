/**
 * The A2a verification harness, tested against mocks (Track A / A2c, P0).
 *
 * The harness itself writes product data, so it is never run here. What is
 * tested is the logic that decides what it sends, what it accepts as a pass,
 * and — above all — what it refuses to touch.
 */
import { describe, expect, it } from "vitest";

import {
  BUILD_PATH, DRAFT_BLUEPRINTS, RESULT, SURFACES, collectVerseRows, draftFromBuildResponse,
  isRunId, makeVerifier, newRunId, newRunState, readRunState, rowMatchesDraft, runOwnsDraft,
  summarise, verificationCommunityName,
} from "../scripts/lib/outreachVerification.mjs";

const RUN_ID = "ovd-20260922-101500-ab12";
const TOKEN = "Ab3dEf6hIj9lMn2pQr5tUv8xYz1bCd4fGh7jKl0nPq_";

function draft(overrides = {}) {
  return {
    draftId: 41,
    recipeKey: "editorial_journal.reader",
    recipeLabel: "Reader",
    communityName: "A2a check Reader ab12",
    verseId: 9001,
    verseSlug: "d-bcdfghjk",
    previewPath: `/p/${TOKEN}`,
    expiresAt: "2026-10-22T00:00:00.000Z",
    status: "active",
    ...overrides,
  };
}

function buildResponse(overrides = {}) {
  return {
    verseId: 9001,
    slug: "d-bcdfghjk",
    draft: {
      id: 41,
      communityName: "A2a check Reader ab12",
      recipeKey: "editorial_journal.reader",
      recipeLabel: "Reader",
      expiresAt: "2026-10-22T00:00:00.000Z",
      status: "active",
      previewPath: `/p/${TOKEN}`,
      ...overrides,
    },
  };
}

/** A recording HTTP mock: every call is captured, answers are scripted per path. */
function mockHttp(answers = {}, { identities = ["operator", "anon"] } = {}) {
  const calls = [];
  const caller = (as) => async (method, path, body) => {
    calls.push({ as, method, path, body });
    // Most specific pattern wins, so a generic "/" fallback cannot shadow a path.
    const key = Object.keys(answers).sort((a, b) => b.length - a.length).find((pattern) => path.startsWith(pattern));
    const answer = key ? answers[key] : { status: 200, json: {} };
    return typeof answer === "function" ? answer({ method, path, body }) : answer;
  };
  const http = {};
  for (const id of identities) http[id] = caller(id);
  return { http, calls, writes: () => calls.filter((c) => c.method !== "GET") };
}

describe("run identity and the run file", () => {
  it("mints a recognisable run id and refuses a malformed one", () => {
    const id = newRunId(new Date("2026-09-22T10:15:00Z"), "ab12");
    expect(id).toBe(RUN_ID);
    expect(isRunId(id)).toBe(true);
    expect(isRunId("outreach-run-1")).toBe(false);
    expect(() => newRunState("nope")).toThrow(/malformed run id/);
  });

  it("reads back a run file it wrote, and rejects one it cannot trust", () => {
    const state = newRunState(RUN_ID, new Date("2026-09-22T10:15:00Z"));
    state.drafts.push(draft());
    const back = readRunState(JSON.stringify(state));
    expect(back.runId).toBe(RUN_ID);
    expect(back.drafts).toHaveLength(1);
    expect(() => readRunState(JSON.stringify({ ...state, version: 99 }))).toThrow(/wrong version/);
    expect(() => readRunState(JSON.stringify({ ...state, runId: "x" }))).toThrow(/no run id/);
    expect(() => readRunState(JSON.stringify({ ...state, drafts: null }))).toThrow(/no drafts/);
  });

  it("names each draft for what it is, per recipe", () => {
    expect(DRAFT_BLUEPRINTS).toHaveLength(3);
    expect(DRAFT_BLUEPRINTS.map((b) => b.recipeKey)).toEqual([
      "editorial_journal.reader", "gallery_showcase.showcase_wall", "chat_community.channel_hub",
    ]);
    expect(verificationCommunityName(DRAFT_BLUEPRINTS[0], RUN_ID)).toBe("A2a check Reader ab12");
    for (const blueprint of DRAFT_BLUEPRINTS) {
      expect(verificationCommunityName(blueprint, RUN_ID).length).toBeLessThanOrEqual(40);
      expect(blueprint.description.trim().length).toBeGreaterThanOrEqual(20);
    }
  });
});

describe("ONLY ITS OWN ROWS", () => {
  it("owns exactly the drafts in its run file, and nothing else", () => {
    const state = newRunState(RUN_ID);
    state.drafts.push(draft({ draftId: 41 }));
    expect(runOwnsDraft(state, 41)).toBe(true);
    expect(runOwnsDraft(state, "41")).toBe(true);
    for (const foreign of [42, 0, -1, null, undefined, "41abc", Number.NaN]) {
      expect(runOwnsDraft(state, foreign)).toBe(false);
    }
    expect(runOwnsDraft(newRunState(RUN_ID), 41)).toBe(false);
  });

  it("refuses a run-file entry whose id it cannot trust, and sends no request for it", async () => {
    const state = newRunState(RUN_ID);
    state.drafts.push(draft({ draftId: "41; drop" }), draft({ draftId: 0 }), draft({ draftId: 41 }));
    const { http, calls } = mockHttp({
      "/verses/outreach-drafts/41/discard": { status: 200, json: { changed: true, draft: { status: "discarded" } } },
      [`/verses/draft-preview/${TOKEN}`]: { status: 404, json: {} },
    });
    const results = await makeVerifier({ http, state }).cleanup();
    const refused = results.filter((r) => r.detail === "refused: not created by this run");
    expect(refused).toHaveLength(2);
    expect(refused.every((r) => r.result === RESULT.FAIL)).toBe(true);
    // Only the trustworthy id was ever sent.
    const discards = calls.filter((c) => c.method === "POST");
    expect(discards).toHaveLength(1);
    expect(discards[0].path).toBe("/verses/outreach-drafts/41/discard");
  });
});

describe("reading the build response", () => {
  it("accepts a well-formed draft and keeps the identifiers the run file needs", () => {
    const parsed = draftFromBuildResponse(buildResponse(), DRAFT_BLUEPRINTS[0]);
    expect(parsed).toMatchObject({
      draftId: 41, verseId: 9001, verseSlug: "d-bcdfghjk", previewPath: `/p/${TOKEN}`, recipeLabel: "Reader",
    });
  });

  it("rejects a response with no draft, no id or no preview link", () => {
    expect(draftFromBuildResponse({}, DRAFT_BLUEPRINTS[0])).toBeNull();
    expect(draftFromBuildResponse(buildResponse({ id: 0 }), DRAFT_BLUEPRINTS[0])).toBeNull();
    expect(draftFromBuildResponse(buildResponse({ previewPath: "https://evil/p/x" }), DRAFT_BLUEPRINTS[0])).toBeNull();
  });
});

describe("finding a draft in any response shape", () => {
  it("matches by verse id or by slug, wherever the row sits", () => {
    const d = draft();
    expect(rowMatchesDraft({ verseId: 9001 }, d)).toBe(true);
    expect(rowMatchesDraft({ verse_id: 9001 }, d)).toBe(true);
    expect(rowMatchesDraft({ slug: "d-bcdfghjk" }, d)).toBe(true);
    expect(rowMatchesDraft({ verseName: "d-bcdfghjk" }, d)).toBe(true);
    expect(rowMatchesDraft({ verseId: 9002, slug: "other" }, d)).toBe(false);
  });

  it("walks nested bodies, so a draft cannot hide inside a sub-list", () => {
    const body = {
      buckets: { likelyNext: [{ verseId: 1 }], trending: [{ nested: { verse_id: 9001, slug: "d-bcdfghjk" } }] },
      settingsContext: { pinnedVerses: [{ slug: "d-bcdfghjk" }] },
    };
    const rows = collectVerseRows(body);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.some((row) => rowMatchesDraft(row, draft()))).toBe(true);
  });

  it("survives cycles and stops at a bounded depth", () => {
    const body = { verseId: 1 };
    body.self = body;
    expect(() => collectVerseRows(body)).not.toThrow();
  });
});

describe("build", () => {
  function buildMock() {
    let index = -1;
    return mockHttp({
      [BUILD_PATH]: ({ body }) => {
        index = DRAFT_BLUEPRINTS.findIndex((b) => b.recipeKey === body.recipeHint);
        return { status: 201, json: buildResponse({ id: 41 + index, recipeKey: body.recipeHint, communityName: body.name }) };
      },
      "/verses/draft-preview/": () => ({
        status: 200,
        json: {
          draft: {
            recipeKey: DRAFT_BLUEPRINTS[index].recipeKey,
            communityName: verificationCommunityName(DRAFT_BLUEPRINTS[index], RUN_ID),
          },
          presentation: { layoutKey: "ink_archive" },
        },
      }),
    });
  }

  it("posts one draft per recipe, as JSON, with no image fields", async () => {
    const { http, calls } = buildMock();
    const state = newRunState(RUN_ID);
    const results = await makeVerifier({ http, state }).build();
    expect(results.every((r) => r.result === RESULT.PASS)).toBe(true);
    expect(state.drafts).toHaveLength(3);
    const posts = calls.filter((c) => c.method === "POST");
    expect(posts).toHaveLength(3);
    for (const call of posts) {
      expect(call.path).toBe(BUILD_PATH);
      expect(call.body.mode).toBe("outreach_draft");
      expect(Object.keys(call.body).sort()).toEqual(["description", "mode", "name", "recipeHint"]);
    }
  });

  it("proves each new link opens signed out and serves that draft", async () => {
    const { http, calls } = buildMock();
    const results = await makeVerifier({ http, state: newRunState(RUN_ID) }).build();
    const previewRows = results.filter((r) => r.label.includes("preview opens signed out"));
    expect(previewRows).toHaveLength(3);
    expect(previewRows.every((r) => r.result === RESULT.PASS)).toBe(true);
    // It asks the API route, never the frontend /p/ path, and asks it signed out.
    const previews = calls.filter((c) => c.path.startsWith("/verses/draft-preview/"));
    expect(previews).toHaveLength(3);
    expect(previews.every((c) => c.as === "anon")).toBe(true);
    expect(calls.some((c) => c.path.startsWith("/p/"))).toBe(false);
  });

  it("fails when the new link does not serve the draft it just built", async () => {
    const { http } = mockHttp({
      [BUILD_PATH]: { status: 201, json: buildResponse() },
      "/verses/draft-preview/": { status: 404, json: { code: "preview_unavailable" } },
    });
    const results = await makeVerifier({ http, state: newRunState(RUN_ID) }).build();
    const previewRow = results.find((r) => r.label.includes("preview opens signed out"));
    expect(previewRow.result).toBe(RESULT.FAIL);
    expect(previewRow.detail).toContain("did not serve this draft");
  });

  it("reports a refused build as a failure and records nothing", async () => {
    const { http } = mockHttp({ [BUILD_PATH]: { status: 403, json: { code: "outreach_drafts_forbidden" } } });
    const state = newRunState(RUN_ID);
    const results = await makeVerifier({ http, state }).build();
    expect(results.every((r) => r.result === RESULT.FAIL)).toBe(true);
    expect(results[0].detail).toContain("outreach_drafts_forbidden");
    expect(state.drafts).toHaveLength(0);
  });
});

describe("check", () => {
  function stateWithDraft() {
    const state = newRunState(RUN_ID);
    state.drafts.push(draft());
    return state;
  }

  it("passes when no surface shows the draft", async () => {
    const { http } = mockHttp({
      "/": { status: 200, json: { verses: [{ verseId: 5, slug: "other" }] } },
      "/verses/9001/referrals": { status: 403, json: { code: "VERSE_NOT_PUBLIC" } },
    }, { identities: ["operator", "visitor", "anon"] });
    const results = await makeVerifier({ http, state: stateWithDraft() }).check();
    expect(results.some((r) => r.result === RESULT.FAIL)).toBe(false);
    expect(results.length).toBeGreaterThanOrEqual(SURFACES.length);
  });

  it("FAILS the surface that leaks the draft, naming it", async () => {
    const leaky = SURFACES.find((s) => s.as === "operator" && s.method === "GET");
    const { http } = mockHttp({
      "/": { status: 200, json: { verses: [{ verseId: 5, slug: "other" }] } },
      "/verses/9001/referrals": { status: 403, json: { code: "VERSE_NOT_PUBLIC" } },
      [leaky.path({ drafts: [draft()], draft: draft() })]: { status: 200, json: { verses: [{ verseId: 9001, slug: "d-bcdfghjk" }] } },
    }, { identities: ["operator", "visitor", "anon"] });
    const results = await makeVerifier({ http, state: stateWithDraft() }).check();
    const failed = results.filter((r) => r.result === RESULT.FAIL);
    expect(failed.length).toBeGreaterThan(0);
    expect(failed[0].label).toContain(leaky.label);
  });

  it("FAILS, never passes, a surface it could not read", async () => {
    const { http } = mockHttp({ "/": { status: 500, json: { error: "boom" } } },
      { identities: ["operator", "visitor", "anon"] });
    const results = await makeVerifier({ http, state: stateWithDraft() }).check();
    expect(results.every((r) => r.result !== RESULT.PASS)).toBe(true);
    expect(results.some((r) => r.result === RESULT.FAIL)).toBe(true);
  });

  it("SKIPS visitor surfaces when no visitor session is configured, and never calls them", async () => {
    const { http, calls } = mockHttp({
      "/": { status: 200, json: {} },
      "/verses/9001/referrals": { status: 403, json: {} },
    }, { identities: ["operator", "anon"] });
    const results = await makeVerifier({ http, state: stateWithDraft() }).check();
    const visitorSurfaces = SURFACES.filter((s) => s.as === "visitor");
    expect(visitorSurfaces.length).toBeGreaterThan(0);
    for (const surface of visitorSurfaces) {
      const row = results.find((r) => r.label.startsWith(surface.label));
      expect(row.result).toBe(RESULT.SKIP);
      expect(row.detail).toContain("not verified");
    }
    expect(calls.some((c) => c.as === "visitor")).toBe(false);
  });

  it("reads the recommendation surface twice, so the cached snapshot is covered too", async () => {
    const { http, calls } = mockHttp({
      "/": { status: 200, json: {} },
      "/verses/9001/referrals": { status: 403, json: {} },
    }, { identities: ["operator", "visitor", "anon"] });
    await makeVerifier({ http, state: stateWithDraft() }).check();
    const repeated = SURFACES.filter((s) => s.repeat);
    expect(repeated.length).toBeGreaterThan(0);
    for (const surface of repeated) {
      const path = surface.path({ drafts: [draft()], draft: draft() });
      expect(calls.filter((c) => c.path === path)).toHaveLength(2);
    }
  });

  it("fails loudly when the run built nothing, rather than reporting an empty pass", async () => {
    const { http } = mockHttp();
    const results = await makeVerifier({ http, state: newRunState(RUN_ID) }).check();
    expect(results).toEqual([expect.objectContaining({ result: RESULT.FAIL })]);
  });
});

describe("cleanup", () => {
  it("discards each draft and proves its link returns 404", async () => {
    const state = newRunState(RUN_ID);
    state.drafts.push(draft());
    const { http, calls } = mockHttp({
      "/verses/outreach-drafts/41/discard": { status: 200, json: { ok: true, changed: true, draft: { id: 41, status: "discarded" } } },
      [`/verses/draft-preview/${TOKEN}`]: { status: 404, json: { code: "preview_unavailable" } },
    });
    const results = await makeVerifier({ http, state }).cleanup();
    expect(results.map((r) => r.result)).toEqual([RESULT.PASS, RESULT.PASS]);
    expect(calls.find((c) => c.method === "POST").path).toBe("/verses/outreach-drafts/41/discard");
  });

  it("fails when the link still answers after a discard", async () => {
    const state = newRunState(RUN_ID);
    state.drafts.push(draft());
    const { http } = mockHttp({
      "/verses/outreach-drafts/41/discard": { status: 200, json: { changed: true, draft: { status: "discarded" } } },
      [`/verses/draft-preview/${TOKEN}`]: { status: 200, json: { ok: true } },
    });
    const results = await makeVerifier({ http, state }).cleanup();
    expect(results[1].result).toBe(RESULT.FAIL);
    expect(results[1].label).toContain("404");
  });
});

describe("--dry-run", () => {
  it("writes nothing at all: no POST, no state change", async () => {
    const state = newRunState(RUN_ID);
    state.drafts.push(draft());
    const { http, calls, writes } = mockHttp({ "/": { status: 200, json: {} } },
      { identities: ["operator", "visitor", "anon"] });
    const verifier = makeVerifier({ http, state, dryRun: true });
    const results = [...await verifier.build(), ...await verifier.check(), ...await verifier.cleanup()];
    expect(writes()).toHaveLength(0);
    expect(calls).toHaveLength(0);
    expect(state.drafts).toHaveLength(1); // unchanged: the one it was given
    expect(results.every((r) => r.result === RESULT.SKIP)).toBe(true);
    expect(results[0].detail).toContain("dry run");
  });
});

describe("the surface table", () => {
  it("covers every surface the brief names, each with a real path and identity", () => {
    const keys = SURFACES.map((s) => s.key);
    for (const required of [
      "discovery", "recommendations", "search", "joined-feed", "hub-joined", "hub-mine",
      "profile-verses", "friend-activity", "referral",
    ]) {
      expect(keys).toContain(required);
    }
    for (const surface of SURFACES) {
      expect(typeof surface.label).toBe("string");
      expect(["operator", "visitor", "anon"]).toContain(surface.as);
      expect(surface.path({ drafts: [draft()], draft: draft() })).toMatch(/^\//);
      expect(typeof surface.assert).toBe("function");
    }
  });

  it("summarises results for the exit code", () => {
    expect(summarise([
      { result: RESULT.PASS }, { result: RESULT.FAIL, label: "x" }, { result: RESULT.SKIP },
    ])).toEqual({ pass: 1, fail: 1, skip: 1, failed: ["x"] });
  });
});
