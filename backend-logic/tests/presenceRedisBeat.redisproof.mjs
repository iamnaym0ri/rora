// REFINEMENT list 04: the presence beat cache against a real, disposable Redis 7.4 (docker redis:7.4-alpine).
//   node --test tests/presenceRedisBeat.redisproof.mjs
// Proves the Redis commands as production runs them: one Postgres write per interval (SET NX PX), the held beat read
// back (MGET) with its TTL, the marker released by an explicit status, and a hung Redis answering "write Postgres"
// within the command timeout without waiting on it again for the interval. Synthetic account ids only.
import assert from "node:assert/strict";
import test from "node:test";
import Redis from "ioredis";
import { startDisposableRedis } from "./helpers/disposableRedis.mjs";
import { PresenceCache, PRESENCE_BEAT_TTL_MS, withHeldBeats } from "../roraArch/services/presenceCache.js";

test("presence beat cache on a real Redis", async (t) => {
  const redis = await startDisposableRedis("presence");
  t.after(() => redis.stop());
  const client = new Redis(redis.url, { enableOfflineQueue: false, commandTimeout: 250, maxRetriesPerRequest: 1, lazyConnect: true });
  client.on("error", () => {});
  await client.connect();
  t.after(() => client.disconnect());
  const cache = new PresenceCache({ client, writeIntervalMs: 1_500, log: () => {} });

  await t.test("one Postgres write per interval; the beat is held with its TTL", async () => {
    const answers = [];
    for (let i = 0; i < 4; i += 1) answers.push(await cache.beat(900001, 1_000 + i));
    assert.deepEqual(answers, [true, false, false, false]);
    const held = await cache.lastBeats([900001, 900002]);
    assert.deepEqual([...held], [[900001, 1003]], "the latest beat, and nothing for an account that never beat");
    const ttl = await client.pttl("rora:presence:b:900001");
    assert.ok(ttl > PRESENCE_BEAT_TTL_MS - 5_000 && ttl <= PRESENCE_BEAT_TTL_MS, `beat ttl ${ttl}`);
    await new Promise((r) => setTimeout(r, 1_600));
    assert.equal(await cache.beat(900001, 2_000), true, "the next interval writes again");
  });

  await t.test("an explicit status releases the marker", async () => {
    assert.equal(await cache.beat(900003, 1), true);
    assert.equal(await cache.beat(900003, 2), false);
    await cache.releaseWrite(900003);
    assert.equal(await cache.beat(900003, 3), true);
  });

  await t.test("the overlay takes the newer of the row and the held beat", async () => {
    const rows = [{ user_id: 900001, last_heartbeat_at: new Date(5_000).toISOString(), last_active_at: new Date(5_000).toISOString(), status: "active" }];
    assert.equal(withHeldBeats(rows, new Map([[900001, 2_000]]))[0].last_heartbeat_at, new Date(5_000).toISOString());
    assert.equal(withHeldBeats(rows, new Map([[900001, 9_000]]))[0].last_active_at, new Date(9_000).toISOString());
  });

  await t.test("Redis hung: write Postgres within the command timeout, then without asking Redis for the interval", async () => {
    redis.pause();
    try {
      const started = Date.now();
      assert.equal(await cache.beat(900004, 1), true);
      assert.ok(Date.now() - started < 1_000, `answered in ${Date.now() - started} ms`);
      assert.equal(cache.usable(), false);
      const again = Date.now();
      assert.equal(await cache.beat(900004, 2), true);
      assert.equal(await cache.lastBeats([900004]), null, "reads use Postgres only");
      assert.ok(Date.now() - again < 50, "no Redis wait while unusable");
    } finally {
      redis.unpause();
    }
  });
});
