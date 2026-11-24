// #2729: the embed worker sleeps between requests (Railway App Sleeping). An idle worker with both of its queues
// empty is healthy, observed now; any waiting job, or a queue read failure, keeps the stale verdict.
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x node --test tests/embedHeartbeatIdle.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { embedQueuesIdle, embedWorkerHeartbeatCollector } from "../observerArch/collectors/closureCollector.js";
import { buildHealthSnapshot } from "../observerArch/healthService.js";

const NOW = new Date("2026-11-24T03:00:00Z");
const ago = (s) => new Date(NOW.getTime() - s * 1000).toISOString();
const model = (lastRunStartedAt) => ({
  summaries: async () => ({ ok: true, summaries: lastRunStartedAt === null ? [] : [{ lastRun: { started_at: lastRunStartedAt, duration_ms: 130, rows_affected: 0, detail: { errors: 0 } } }] }),
});
const collect = async (lastRunStartedAt, queuesIdle) => {
  let probed = 0;
  const [obs] = await embedWorkerHeartbeatCollector.collect({ now: NOW, model: model(lastRunStartedAt), queuesIdle: async () => { probed += 1; return queuesIdle(); } });
  return { obs, probed };
};
const health = (obs) => buildHealthSnapshot({ observations: [obs], now: NOW }).systems.find((s) => s.system.systemId === "worker.embed")?.health?.state;

test("a recent batch is healthy and the queues are not read", async () => {
  const { obs, probed } = await collect(ago(60), () => { throw new Error("must not be read"); });
  assert.equal(obs.healthImplication, "healthy");
  assert.equal(new Date(obs.observedAt).toISOString(), ago(60));
  assert.equal(probed, 0);
  assert.equal(health(obs), "healthy");
});

test("asleep for hours with both queues empty: healthy, observed now, marked idle", async () => {
  const { obs, probed } = await collect(ago(6 * 3600), () => true);
  assert.equal(probed, 1);
  assert.equal(obs.healthImplication, "healthy");
  assert.equal(new Date(obs.observedAt).toISOString(), NOW.toISOString());
  assert.equal(obs.value.idleWithEmptyQueues, true);
  assert.equal(health(obs), "healthy");
});

test("asleep with a job waiting: stale, observed at the last batch", async () => {
  const { obs } = await collect(ago(6 * 3600), () => false);
  assert.equal(obs.healthImplication, "stale");
  assert.equal(new Date(obs.observedAt).toISOString(), ago(6 * 3600));
  assert.equal(obs.value.idleWithEmptyQueues, false);
  assert.equal(health(obs), "stale");
});

test("asleep and the queues can't be read: stale (a read failure never reads as healthy)", async () => {
  const { obs } = await collect(ago(6 * 3600), async () => { throw new Error("db down"); });
  assert.equal(obs.healthImplication, "stale");
});

test("never ran: never observed, the queues are not read", async () => {
  const { obs, probed } = await collect(null, () => true);
  assert.equal(obs.healthImplication, "never_observed");
  assert.equal(probed, 0);
});

// The probe itself: both queues, the right statuses, and an error is thrown, never swallowed as "idle".
const fakeDb = (counts, { failOn = null } = {}) => {
  const seen = [];
  return {
    seen,
    from(table) {
      return {
        select(_cols, opts) {
          assert.deepEqual(opts, { count: "exact", head: true });
          return {
            in: async (column, statuses) => {
              seen.push({ table, column, statuses });
              return table === failOn ? { count: null, error: { code: "x" } } : { count: counts[table], error: null };
            },
          };
        },
      };
    },
  };
};

test("embedQueuesIdle: true only when both queues are empty", async () => {
  const db = fakeDb({ verse_embedding_jobs: 0, moderation_media_jobs: 0 });
  assert.equal(await embedQueuesIdle({ db }), true);
  assert.deepEqual(db.seen.map((s) => [s.table, s.column, s.statuses]).sort(), [
    ["moderation_media_jobs", "status", ["pending", "claimed"]],
    ["verse_embedding_jobs", "status", ["pending", "locked"]],
  ]);
  assert.equal(await embedQueuesIdle({ db: fakeDb({ verse_embedding_jobs: 1, moderation_media_jobs: 0 }) }), false);
  assert.equal(await embedQueuesIdle({ db: fakeDb({ verse_embedding_jobs: 0, moderation_media_jobs: 2 }) }), false);
  await assert.rejects(() => embedQueuesIdle({ db: fakeDb({ verse_embedding_jobs: 0, moderation_media_jobs: 0 }, { failOn: "moderation_media_jobs" }) }));
});
