// PS-SAFE-API-002 (owner, 29 Oct): "re-create missing jobs for held subjects;
// refuse RORA_PUBLICATION_GATE=observe in production". Fixture proof; no database.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/publicationHoldRecovery.test.mjs

import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";

const { gateMode, GATE_MODES } = await import("../moderationArch/moderation/publicationGate.js");
const { recreateMissingMediaJobs, runModerationMediaMaintenance } = await import("../moderationArch/moderation/mediaReviewRecovery.js");
const { essentialJobs } = await import("../roraArch/services/accountLifecycleScheduler.js");

describe("observe is refused in production", () => {
  test("production enforces even when observe is requested; observe works only outside production", () => {
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: "observe", NODE_ENV: "production" } })).toBe(GATE_MODES.ENFORCE);
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: " OBSERVE ", NODE_ENV: "Production" } })).toBe(GATE_MODES.ENFORCE);
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: "observe", NODE_ENV: "test" } })).toBe(GATE_MODES.OBSERVE);
    expect(gateMode({ env: { NODE_ENV: "production" } })).toBe(GATE_MODES.ENFORCE);
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: "off", NODE_ENV: "development" } })).toBe(GATE_MODES.ENFORCE);
  });
});

// `fn: false` models the database BEFORE migration 08 (PGRST202); `fn: true`
// emulates held_subjects_missing_media_jobs_v1: held subjects with no job,
// keyset order, strictly after the cursor, limited. The real SQL is proven on
// postgres:17 in tests/missingMediaJobs.pgproof.mjs.
function fakeDb({ held = [], jobs = [], heldError = null, fn = false } = {}) {
  const calls = [];
  const rpcCalls = [];
  const key = (r) => `${r.subject_type}\u0000${r.subject_id}`;
  return {
    calls,
    rpcCalls,
    jobs,
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      if (!fn) return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
      if (heldError) return { data: null, error: heldError };
      const withJob = new Set(jobs.map(key));
      const after = args.p_after_type == null ? null : `${args.p_after_type}\u0000${args.p_after_id ?? ""}`;
      const rows = [...held].sort((a, b) => (key(a) < key(b) ? -1 : 1))
        .filter((r) => !withJob.has(key(r)) && (after === null || key(r) > after));
      return { data: rows.slice(0, args.p_limit).map(({ subject_type, subject_id }) => ({ subject_type, subject_id })), error: null };
    },
    from(table) {
      const q = { table, filters: [], range: null };
      const chain = {
        select: () => chain,
        eq: (c, v) => { q.filters.push(["eq", c, v]); return chain; },
        in: (c, v) => { q.filters.push(["in", c, v]); return chain; },
        order: () => chain,
        range: (a, b) => { q.range = [a, b]; return chain; },
        then: (resolve, reject) => {
          calls.push(q);
          if (table === "moderation_subject_state") {
            if (heldError) return Promise.resolve({ data: null, error: heldError }).then(resolve, reject);
            const [a, b] = q.range; return Promise.resolve({ data: held.slice(a, b + 1), error: null }).then(resolve, reject);
          }
          const ids = new Set(q.filters.find((f) => f[0] === "in")?.[2] || []);
          return Promise.resolve({ data: jobs.filter((j) => ids.has(String(j.subject_id))), error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };
}

describe("missing review jobs are re-created for gate-held subjects", () => {
  test("only held subjects WITHOUT a job are rebuilt and queued; the query is the gate's media hold", async () => {
    const db = fakeDb({ held: [{ subject_type: "post", subject_id: "1" }, { subject_type: "post", subject_id: "2" }, { subject_type: "verse_post", subject_id: "1" }],
      jobs: [{ subject_type: "post", subject_id: "1" }] });
    const normalize = vi.fn(async (type, id) => ({ subject_type: type, subject_id: id, media_payload: ["https://x.test/a.png"] }));
    const queue = vi.fn(async () => {});
    const result = await recreateMissingMediaJobs({ db, normalize, queue, cursor: { after: null, page: 0 } });
    expect(result).toEqual({ checked: 3, recreated: 2 });
    expect(normalize.mock.calls).toEqual([["post", "2"], ["verse_post", "1"]]);
    expect(queue.mock.calls.every(([, opts]) => opts.throwOnError === true)).toBe(true);
    expect(db.calls[0].filters).toEqual([["eq", "decision_state", "pending_review"], ["eq", "metadata->publicationGate->checks->media->>required", "true"]]);
  });

  test("a subject gone since is skipped; a failed re-queue is reported (the job run fails), the others still go", async () => {
    const db = fakeDb({ held: [{ subject_type: "post", subject_id: "3" }, { subject_type: "post", subject_id: "4" }, { subject_type: "post", subject_id: "5" }] });
    const normalize = vi.fn(async (type, id) => (id === "3" ? null : { subject_type: type, subject_id: id }));
    const queue = vi.fn(async (s) => { if (s.subject_id === "4") throw Object.assign(new Error("db down"), { code: "enqueue_failed" }); });
    await expect(recreateMissingMediaJobs({ db, normalize, queue, cursor: { after: null, page: 0 } })).rejects.toMatchObject({ code: "missing_media_jobs_not_recreated", recreated: 1, failures: 1 });
    expect(queue).toHaveBeenCalledTimes(2);
  });

  test("bounded paging; an unreadable state table fails the run", async () => {
    const held = Array.from({ length: 5 }, (_, i) => ({ subject_type: "post", subject_id: String(i + 10) }));
    const db = fakeDb({ held, jobs: held });
    const cursor = { after: null, page: 0 };
    expect(await recreateMissingMediaJobs({ db, normalize: vi.fn(), queue: vi.fn(), pageSize: 2, maxPages: 2, cursor })).toEqual({ checked: 4, recreated: 0 });
    // The scan's page carries to the next tick and wraps at the end of the set.
    expect(cursor.page).toBe(2);
    expect(await recreateMissingMediaJobs({ db, normalize: vi.fn(), queue: vi.fn(), pageSize: 2, maxPages: 2, cursor })).toEqual({ checked: 1, recreated: 0 });
    expect(cursor.page).toBe(0);
    await expect(recreateMissingMediaJobs({ db: fakeDb({ heldError: { message: "x" } }), cursor: { after: null, page: 0 } })).rejects.toBeTruthy();
    await expect(recreateMissingMediaJobs({ db: fakeDb({ fn: true, heldError: { code: "57014", message: "timeout" } }), cursor: { after: null, page: 0 } })).rejects.toBeTruthy();
  });

  test("the essential moderation_media job is runModerationMediaMaintenance (re-create, then wake the worker)", () => {
    expect(essentialJobs().some((j) => j.name === "moderation_media")).toBe(true);
    const source = readFileSync(new URL("../roraArch/services/accountLifecycleScheduler.js", import.meta.url), "utf8");
    const line = source.split("\n").find((l) => l.includes("name:'moderation_media'"));
    expect(line).toMatch(/run:\(\)=>runModerationMediaMaintenance\(\)/);
  });
});

// The iMac's review of bd51af75: eventual coverage across bounded ticks, and
// one subject's failure never stalls the dispatch of healthy existing jobs.
describe("002: bounded ticks reach every missing subject (migration 08's function)", () => {
  const normalize = vi.fn(async (type, id) => ({ subject_type: type, subject_id: id, media_payload: ["https://x.test/a.png"] }));

  test("the 'no job' filter applies BEFORE the limit: held subjects with jobs never fill the page", async () => {
    // The review's scenario, scaled: a stable first block of held subjects WITH
    // jobs, and one missing subject after them.
    const held = Array.from({ length: 7 }, (_, i) => ({ subject_type: "post", subject_id: `s${i}` }));
    const db = fakeDb({ fn: true, held, jobs: held.slice(0, 6) });
    const queue = vi.fn(async (subject) => { db.jobs.push({ subject_type: subject.subject_type, subject_id: subject.subject_id }); });
    const cursor = { after: null, page: 0 };
    expect(await recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 2, cursor })).toEqual({ checked: 1, recreated: 1 });
    expect(queue.mock.calls.map(([s]) => s.subject_id)).toEqual(["s6"]);
    expect(db.calls).toEqual([], "no unfiltered scan when the function exists");
    // The next tick finds nothing left to do.
    expect(await recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 2, cursor })).toEqual({ checked: 0, recreated: 0 });
  });

  test("subjects that keep failing never hold later ones back: the cursor carries across ticks and wraps", async () => {
    const held = ["a", "b", "c", "d", "e"].map((id) => ({ subject_type: "post", subject_id: id }));
    const db = fakeDb({ fn: true, held });
    const failing = new Set(["a", "b", "c", "d"]);
    const queue = vi.fn(async (s) => {
      if (failing.has(s.subject_id)) throw Object.assign(new Error("x"), { code: "enqueue_failed" });
      db.jobs.push({ subject_type: s.subject_type, subject_id: s.subject_id });
    });
    const cursor = { after: null, page: 0 };
    await expect(recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 2, cursor })).rejects.toMatchObject({ failures: 4, recreated: 0 });
    expect(cursor.after).toEqual({ subjectType: "post", subjectId: "d" });
    // Tick 2 starts after "d": "e" is recreated; the end resets the cursor.
    expect(await recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 2, cursor })).toEqual({ checked: 1, recreated: 1 });
    expect(cursor.after).toBe(null);
    // Tick 3 retries the failing ones from the start (still reported, never swallowed).
    failing.clear();
    expect(await recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 2, cursor })).toEqual({ checked: 4, recreated: 4 });
    expect(db.rpcCalls.every((c) => c.name === "held_subjects_missing_media_jobs_v1" && c.args.p_limit === 2)).toBe(true);
  });

  test("before migration 08 the rotating scan still reaches a subject behind a stable block of held-with-job subjects", async () => {
    const held = Array.from({ length: 5 }, (_, i) => ({ subject_type: "post", subject_id: `s${i}` }));
    const db = fakeDb({ fn: false, held, jobs: held.slice(0, 4) });
    const queue = vi.fn(async () => {});
    const cursor = { after: null, page: 0 };
    const results = [];
    for (let tick = 0; tick < 3; tick += 1) results.push(await recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 1, cursor }));
    expect(results.map((r) => r.recreated)).toEqual([0, 0, 1]);
    expect(queue.mock.calls.map(([s]) => s.subject_id)).toEqual(["s4"]);
    expect(cursor.page).toBe(0);
  });
});

describe("002: the moderation_media run dispatches existing jobs even when re-creation fails", () => {
  test("re-creation fails: the dispatch still runs, and the run still fails truthfully with the re-creation error", async () => {
    const recover = vi.fn(async () => ({ completed: 1 }));
    const failure = Object.assign(new Error("missing_media_jobs_not_recreated"), { code: "missing_media_jobs_not_recreated", recreated: 2, failures: 1 });
    await expect(runModerationMediaMaintenance({ recreate: async () => { throw failure; }, recover })).rejects.toBe(failure);
    expect(recover).toHaveBeenCalledOnce();
  });
  test("the dispatch failing is reported too; success merges the counts", async () => {
    await expect(runModerationMediaMaintenance({ recreate: async () => ({ checked: 1, recreated: 1 }),
      recover: async () => { throw Object.assign(new Error("x"), { code: "media_worker_unavailable" }); } })).rejects.toMatchObject({ code: "media_worker_unavailable" });
    expect(await runModerationMediaMaintenance({ recreate: async () => ({ checked: 3, recreated: 2 }), recover: async () => ({ completed: 4 }) }))
      .toEqual({ completed: 4, recreated: 2 });
  });
});
