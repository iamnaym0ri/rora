// Reviewer harness derived from publicationHoldRecovery.test.mjs @ bd51af75259bda440e1f469b8e3637b13f1587bf; imports only rewritten. Run reviewer tests only.
// PS-SAFE-API-002 (owner, 29 Oct): "re-create missing jobs for held subjects;
// refuse RORA_PUBLICATION_GATE=observe in production". Fixture proof; no database.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/publicationHoldRecovery.test.mjs

import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";

test("reviewer: repeated bounded ticks never reach a missing job beyond the first page budget", async () => {
  const held = Array.from({ length: 5 }, (_, i) => ({ subject_type: "post", subject_id: String(i + 10) }));
  const db = fakeDb({ held, jobs: held.slice(0, 4) });
  const normalize = vi.fn(async (type, id) => ({ subject_type: type, subject_id: id }));
  const queue = vi.fn();
  for (let tick = 0; tick < 3; tick += 1) {
    expect(await recreateMissingMediaJobs({ db, normalize, queue, pageSize: 2, maxPages: 2 })).toEqual({ checked: 4, recreated: 0 });
  }
  expect(normalize).not.toHaveBeenCalled();
  expect(queue).not.toHaveBeenCalled();
});

test("reviewer: one requeue failure prevents the existing-job worker wakeup", async () => {
  const sourcePath = new URL("../../../../../../.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/roraArch/services/accountLifecycleScheduler.js", import.meta.url);
  const line = readFileSync(sourcePath, "utf8").split("\n").find((s) => s.includes("name:'moderation_media'"));
  const db = fakeDb({ held: [{ subject_type: "post", subject_id: "14" }] });
  const recreate = () => recreateMissingMediaJobs({ db, normalize: async () => ({ subject_type: "post", subject_id: "14" }), queue: async () => { throw new Error("fixture requeue failed"); } });
  const recover = vi.fn(async () => ({ completed: 1 }));
  const job = new Function("recreateMissingMediaJobs", "recoverMediaReview", "return (" + line.trim().replace(/,$/, "") + ");")(recreate, recover);
  await expect(job.run()).rejects.toMatchObject({ code: "missing_media_jobs_not_recreated" });
  expect(recover).not.toHaveBeenCalled();
});

const { gateMode, GATE_MODES } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/moderationArch/moderation/publicationGate.js");
const { recreateMissingMediaJobs } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/moderationArch/moderation/mediaReviewRecovery.js");
const { essentialJobs } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/roraArch/services/accountLifecycleScheduler.js");

describe("observe is refused in production", () => {
  test("production enforces even when observe is requested; observe works only outside production", () => {
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: "observe", NODE_ENV: "production" } })).toBe(GATE_MODES.ENFORCE);
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: " OBSERVE ", NODE_ENV: "Production" } })).toBe(GATE_MODES.ENFORCE);
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: "observe", NODE_ENV: "test" } })).toBe(GATE_MODES.OBSERVE);
    expect(gateMode({ env: { NODE_ENV: "production" } })).toBe(GATE_MODES.ENFORCE);
    expect(gateMode({ env: { RORA_PUBLICATION_GATE: "off", NODE_ENV: "development" } })).toBe(GATE_MODES.ENFORCE);
  });
});

function fakeDb({ held = [], jobs = [], heldError = null } = {}) {
  const calls = [];
  return {
    calls,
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
    const result = await recreateMissingMediaJobs({ db, normalize, queue });
    expect(result).toEqual({ checked: 3, recreated: 2 });
    expect(normalize.mock.calls).toEqual([["post", "2"], ["verse_post", "1"]]);
    expect(queue.mock.calls.every(([, opts]) => opts.throwOnError === true)).toBe(true);
    expect(db.calls[0].filters).toEqual([["eq", "decision_state", "pending_review"], ["eq", "metadata->publicationGate->checks->media->>required", "true"]]);
  });

  test("a subject gone since is skipped; a failed re-queue is reported (the job run fails), the others still go", async () => {
    const db = fakeDb({ held: [{ subject_type: "post", subject_id: "3" }, { subject_type: "post", subject_id: "4" }, { subject_type: "post", subject_id: "5" }] });
    const normalize = vi.fn(async (type, id) => (id === "3" ? null : { subject_type: type, subject_id: id }));
    const queue = vi.fn(async (s) => { if (s.subject_id === "4") throw Object.assign(new Error("db down"), { code: "enqueue_failed" }); });
    await expect(recreateMissingMediaJobs({ db, normalize, queue })).rejects.toMatchObject({ code: "missing_media_jobs_not_recreated", recreated: 1, failures: 1 });
    expect(queue).toHaveBeenCalledTimes(2);
  });

  test("bounded paging; an unreadable state table fails the run", async () => {
    const held = Array.from({ length: 5 }, (_, i) => ({ subject_type: "post", subject_id: String(i + 10) }));
    const db = fakeDb({ held, jobs: held });
    expect(await recreateMissingMediaJobs({ db, normalize: vi.fn(), queue: vi.fn(), pageSize: 2, maxPages: 2 })).toEqual({ checked: 4, recreated: 0 });
    await expect(recreateMissingMediaJobs({ db: fakeDb({ heldError: { message: "x" } }) })).rejects.toBeTruthy();
  });

  test("the essential moderation_media job re-creates before it wakes the worker", () => {
    expect(essentialJobs().some((j) => j.name === "moderation_media")).toBe(true);
    const source = readFileSync(new URL("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/roraArch/services/accountLifecycleScheduler.js", import.meta.url), "utf8");
    const line = source.split("\n").find((l) => l.includes("name:'moderation_media'"));
    expect(line).toMatch(/recreateMissingMediaJobs\(\)[^\n]*recoverMediaReview\(\)/);
  });
});
