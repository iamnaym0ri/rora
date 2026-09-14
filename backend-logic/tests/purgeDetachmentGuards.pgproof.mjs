// CONTENT-FREE DETACHMENT RULE — boundaries on the current full schema, inside
// one rolled-back transaction. Run against an isolated clone:
//
//   RORA_PROOF_DATABASE_URL=postgres://postgres@<host>:5432/legal_full_schema node tests/purgeDetachmentGuards.pgproof.mjs
//
// A block still refuses a new comment, an edit, a new DM reply and a re-link;
// removing a link (to NULL, nothing else changed) passes both guards, including
// for a writer who is in their own deletion window.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

if (!process.env.RORA_PROOF_DATABASE_URL) throw new Error("RORA_PROOF_DATABASE_URL (an isolated clone) is required");
const db = new pg.Client({ connectionString: process.env.RORA_PROOF_DATABASE_URL });
await db.connect();
const q = async (text, params = []) => (await db.query(text, params)).rows;
const checks = [];
async function check(name, fn) { await fn(); checks.push(name); console.log(`PASS ${name}`); }
async function refused(text, params, pattern) {
  await q("SAVEPOINT refused"); await assert.rejects(q(text, params), pattern); await q("ROLLBACK TO SAVEPOINT refused");
}

await q("BEGIN");
try {
  const A = 9_200_001, B = 9_200_002, C = 9_200_003;
  for (const [id, name] of [[A, "detach-a"], [B, "detach-b"], [C, "detach-c"]]) await q("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES($1,$2,$3,$4,'x','1990-01-01')", [id, name, name, `${name}@example.invalid`]);
  const [pA] = await q("INSERT INTO rora_posts(user_id, post_type, visibility, text_content) VALUES($1,'post','public','A post') RETURNING id", [A]);
  const [pC] = await q("INSERT INTO rora_posts(user_id, post_type, visibility, text_content) VALUES($1,'post','public','C post') RETURNING id", [C]);
  const [cA] = await q("INSERT INTO rora_comments(user_id, post_id, text) VALUES($1,$2,'A comment on C') RETURNING id", [A, pC.id]);
  const [cB] = await q("INSERT INTO rora_comments(user_id, post_id, text) VALUES($1,$2,'B on A post') RETURNING id", [B, pA.id]);
  const [cB2] = await q("INSERT INTO rora_comments(user_id, post_id, parent_comment_id, text) VALUES($1,$2,$3,'B replying to A on C post') RETURNING id", [B, pC.id, cA.id]);
  const [sA] = await q("INSERT INTO verse_sub_accounts(user_id, versetype) VALUES($1,'aesthetics') RETURNING id", [A]);
  const [sB] = await q("INSERT INTO verse_sub_accounts(user_id, versetype) VALUES($1,'aesthetics') RETURNING id", [B]);
  const [t] = await q("INSERT INTO dm_threads(verse_type) VALUES('aesthetics') RETURNING id");
  await q("INSERT INTO dm_members(thread_id, subaccount_id) VALUES($1,$2),($1,$3)", [t.id, sA.id, sB.id]);
  const mA = randomUUID(), mA2 = randomUUID(), mB = randomUUID(), mB2 = randomUUID();
  await q("INSERT INTO dm_messages(id, thread_id, sender_subaccount_id, content) VALUES($1,$2,$3,'from A'),($4,$2,$3,'second from A')", [mA, t.id, sA.id, mA2]);
  await q("INSERT INTO dm_messages(id, thread_id, sender_subaccount_id, content, reply_to_message_id) VALUES($1,$2,$3,'reply from B',$4),($5,$2,$3,'second reply from B',$4)", [mB, t.id, sB.id, mA, mB2]);
  await q("INSERT INTO user_blocks(user_id, blocked_user_id, kind) VALUES($1,$2,'block')", [B, A]);

  await check("a block still refuses a new comment on the blocked person's post and an edit of an existing one", async () => {
    await refused("INSERT INTO rora_comments(user_id, post_id, text) VALUES($1,$2,'new after block')", [B, pA.id], /blocked_contact/);
    await refused("UPDATE rora_comments SET text='edited after block' WHERE id=$1", [cB.id], /blocked_contact/);
  });
  await check("a block still refuses a new DM message, a DM edit and re-linking a reply to other content", async () => {
    await refused("INSERT INTO dm_messages(thread_id, sender_subaccount_id, content) VALUES($1,$2,'new after block')", [t.id, sB.id], /blocked_contact/);
    await refused("UPDATE dm_messages SET content='edited after block' WHERE id=$1", [mB], /blocked_contact/);
    await refused("UPDATE dm_messages SET reply_to_message_id=$2 WHERE id=$1", [mB, mA2], /blocked_contact/);
  });
  await check("removing a link passes: the comment's post link and the DM reply link can be set to NULL", async () => {
    await q("UPDATE rora_comments SET post_id=NULL WHERE id=$1", [cB.id]);
    await q("UPDATE dm_messages SET reply_to_message_id=NULL WHERE id=$1", [mB]);
    assert.equal((await q("SELECT post_id FROM rora_comments WHERE id=$1", [cB.id]))[0].post_id, null);
  });
  await check("a detachment that also changes content is a content write and is refused in the blocked thread", async () => {
    await refused("UPDATE dm_messages SET reply_to_message_id=NULL, content='changed while detaching' WHERE id=$1", [mB2], /blocked_contact/);
    await q("UPDATE dm_messages SET reply_to_message_id=NULL WHERE id=$1", [mB2]);
  });
  await check("a partial detachment passes the deletion-window guard for a writer in their own deletion window", async () => {
    await q("SELECT * FROM request_account_deletion_v2($1)", [B]);
    await refused("UPDATE rora_comments SET text='writer in deletion window' WHERE id=$1", [cB2.id], /account_pending_deletion/);
    await q("UPDATE rora_comments SET parent_comment_id=NULL WHERE id=$1", [cB2.id]);
    const row = (await q("SELECT post_id, parent_comment_id FROM rora_comments WHERE id=$1", [cB2.id]))[0];
    assert.equal(Number(row.post_id), Number(pC.id)); assert.equal(row.parent_comment_id, null);
  });
} finally {
  await q("ROLLBACK"); await db.end();
}
console.log(`${checks.length} detachment boundary checks passed`);
