// Proof for the session half of W4 (sessionEmailPatch.mjs) on a disposable PostgreSQL, with the deployed store's own
// codec (roraArch/services/protectedSessionStore.js) under throwaway test keys. Nothing touches production.
//   S1 read-only mode writes nothing
//   S2 every live session of the account gets the new address; everything else in the session is unchanged;
//      expired sessions and other accounts' sessions are untouched; the rows still decode with the store's codec
//   S3 a concurrent write between the read and the update is never overwritten (compare-and-swap, re-read, retry)
//   S4 a re-run finds every session current and writes nothing
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { startDisposablePostgres } from "../../../../backend-logic/tests/helpers/disposablePostgres.mjs";
import { decodeSessionRow, encodeSessionRow, sessionRowKey } from "../../../../backend-logic/roraArch/services/protectedSessionStore.js";
import { patchSessionEmails } from "./sessionEmailPatch.mjs";

const env = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: randomBytes(32).toString("base64"),
  RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: randomBytes(32).toString("base64") };
Object.assign(process.env, env);
const decode = (raw, sid) => decodeSessionRow(raw, sid, { env, legacyReads: false });
const encode = (sess, sid) => encodeSessionRow(sess, sid, env);
const normalize = (v) => String(v ?? "").normalize("NFKC").trim().toLowerCase();
const db = await startDisposablePostgres("fe-w4s", { image: "postgres:17", dataTmpfsMb: 64 });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
try {
  await db.query(`CREATE TABLE session (sid character varying NOT NULL PRIMARY KEY, sess json NOT NULL, expire timestamp(6) without time zone NOT NULL)`);
  const pool = { query: (sql, p) => db.query(sql, p) };
  const put = async (sidRaw, sess, live = true) => {
    const key = sessionRowKey(sidRaw);
    await db.query(`INSERT INTO session(sid, sess, expire) VALUES ($1, $2::json, now() + $3::interval)`, [key, JSON.stringify(encode(sess, key)), live ? "7 days" : "-1 day"]);
    return key;
  };
  const read = async (key) => decode((await db.query(`SELECT sess::text raw FROM session WHERE sid=$1`, [key])).rows[0].raw, key);
  const base = (id, email, extra = {}) => ({ cookie: { maxAge: 1000, httpOnly: true }, lastActivity: 1789300000000, user: { id, username: `u${id}`, email, name: "n" }, ...extra });
  const k28 = [await put("s28a", base(28, "old28@example.test")), await put("s28b", base(28, "old28@example.test", { pushInstallationId: "p1" })), await put("s28c", base(28, "OLD28@example.test"))];
  const k28dead = await put("s28dead", base(28, "old28@example.test"), false);
  const k99 = await put("s99", base(99, "other@example.test"));
  const snapshot = async () => (await db.query(`SELECT sid, sess::text raw FROM session ORDER BY sid`)).rows;

  await check("S1 read-only mode writes nothing", async () => {
    const before = await snapshot();
    const r = await patchSessionEmails({ pool, userId: 28, address: "new28@example.test", decode, encode, normalize, write: false });
    assert.equal(r.live, 3); assert.equal(r.updated, 0);
    assert.deepEqual(await snapshot(), before);
  });
  await check("S2 every live session of the account gets the new address; nothing else changes", async () => {
    const before = await Promise.all(k28.map(read));
    const r = await patchSessionEmails({ pool, userId: 28, address: "new28@example.test", decode, encode, normalize, write: true });
    assert.deepEqual([r.live, r.updated, r.gaveUp], [3, 3, 0]);
    for (const [i, key] of k28.entries()) {
      const { sess } = await read(key);
      assert.equal(sess.user.email, "new28@example.test");
      assert.deepEqual({ ...sess, user: { ...sess.user, email: null } }, { ...before[i].sess, user: { ...before[i].sess.user, email: null } });
    }
    assert.equal((await read(k28dead)).sess.user.email, "old28@example.test");
    assert.equal((await read(k99)).sess.user.email, "other@example.test");
  });
  await check("S3 a concurrent write is never overwritten (compare-and-swap, retry)", async () => {
    const key = await put("s30race", base(30, "old30@example.test"));
    let raced = false;
    const racingPool = { query: async (sql, p) => {
      if (!raced && sql.startsWith("UPDATE session")) {
        raced = true; // another request saves the session (new lastActivity) between our read and our update
        const { sess } = await read(key);
        await db.query(`UPDATE session SET sess=$2::json WHERE sid=$1`, [key, JSON.stringify(encode({ ...sess, lastActivity: 1789400000000 }, key))]);
      }
      return db.query(sql, p);
    } };
    const r = await patchSessionEmails({ pool: racingPool, userId: 30, address: "new30@example.test", decode, encode, normalize, write: true });
    assert.deepEqual([r.updated, r.retriedAfterRace, r.gaveUp], [1, 1, 0]);
    const { sess } = await read(key);
    assert.equal(sess.user.email, "new30@example.test");
    assert.equal(sess.lastActivity, 1789400000000);
  });
  await check("S4 a re-run finds every session current and writes nothing", async () => {
    const before = await snapshot();
    const r = await patchSessionEmails({ pool, userId: 28, address: "new28@example.test", decode, encode, normalize, write: true });
    assert.deepEqual([r.updated, r.alreadyCurrent], [0, 3]);
    assert.deepEqual(await snapshot(), before);
  });
  process.stdout.write(`${cells.length}/4 PASS\n`);
} finally { db.stop(); }
