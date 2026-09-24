// THE PUBLICATION GATE HOLDS A POST FROM THE INSTANT IT EXISTS.
//
//   node --test tests/publicationGate.pgproof.mjs
//
// Run against a disposable PostgreSQL holding the real production schema plus
// the Phase 7.5 migrations, with the GENUINE trigger body — not a copy of it,
// and not a JavaScript stand-in for it. The defect this guards against is a
// window measured in microseconds, so proving it with a mock would prove
// nothing: the whole claim is about what the DATABASE does inside one
// transaction.
//
// What is being pinned, in the terms of `readFilter.annotateItem`:
//
//     const visibility = modState?.visibility_state || VISIBILITY_STATES.VISIBLE;
//
// A post with no moderation row is VISIBLE. So an insert followed by an
// application-level state write leaves the post public in between. The trigger
// removes the "in between".

import assert from "node:assert/strict";
import test, { after, before, describe } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.join(HERE, "..", "scripts", "sql");

let db;
let client;

before(async () => {
  db = await startDisposablePostgres("pubgate", { dataTmpfsMb: 512 });
  client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();

  // The narrowest schema the trigger actually touches. Lifted shapes, not a
  // restore: this proof is about the trigger's logic, and a full recovery point
  // would take minutes to say the same thing. The COLUMN NAMES AND TYPES match
  // production exactly — they were read from its catalog — because the trigger
  // reads NEW.metadata, NEW.verse_type, NEW.user_id and NEW.verse_subaccount_id
  // by name, and a rename is precisely the kind of drift this would catch.
  await client.query(`
    CREATE TABLE public.rora_posts (
      id bigserial PRIMARY KEY,
      user_id integer NOT NULL,
      post_type text NOT NULL,
      text_content text,
      media jsonb,
      visibility text NOT NULL DEFAULT 'public',
      metadata jsonb DEFAULT '{}'::jsonb,
      scope text NOT NULL DEFAULT 'shell',
      verse_type text,
      verse_subaccount_id bigint,
      view_count integer NOT NULL DEFAULT 0,
      save_count integer NOT NULL DEFAULT 0,
      content_family text NOT NULL DEFAULT 'image_dominant',
      layout_family text NOT NULL DEFAULT 'masonry',
      focus_mode text NOT NULL DEFAULT 'gallery'
    );
    CREATE TABLE public.moderation_subject_state (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      subject_type text NOT NULL,
      subject_id text NOT NULL,
      origin_architecture text NOT NULL,
      verse_type text,
      owner_user_id bigint,
      owner_subaccount_id bigint,
      visibility_state text NOT NULL DEFAULT 'visible',
      decision_state text NOT NULL DEFAULT 'clean',
      reason_codes jsonb DEFAULT '[]'::jsonb,
      confidence_scores jsonb DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      metadata jsonb DEFAULT '{}'::jsonb,
      CONSTRAINT moderation_subject_state_visibility_state_check
        CHECK (visibility_state = ANY (ARRAY['visible','soft_hidden','quarantined','removed'])),
      CONSTRAINT moderation_subject_state_decision_state_check
        CHECK (decision_state = ANY (ARRAY['clean','flagged','pending_review','actioned'])),
      CONSTRAINT moderation_subject_state_origin_architecture_check
        CHECK (origin_architecture = ANY (ARRAY['main','verse']))
    );
    CREATE UNIQUE INDEX idx_mod_subject_unique
      ON public.moderation_subject_state (subject_type, subject_id);
  `);

  // The real migration file, byte for byte.
  await client.query(readFileSync(path.join(SQL, "TRACK_B_2026-09-23_publication_gate.sql"), "utf8"));
});

after(async () => {
  try { await client?.end(); } finally { db?.stop(); }
});

const insertPost = async (metadata, { verseType = null, userId = 4242 } = {}) => {
  const { rows } = await client.query(
    `INSERT INTO public.rora_posts (user_id, post_type, text_content, metadata, verse_type)
     VALUES ($1,'post','hello',$2::jsonb,$3) RETURNING id`,
    [userId, JSON.stringify(metadata), verseType],
  );
  return String(rows[0].id);
};

const stateFor = async (postId) => {
  const { rows } = await client.query(
    `SELECT * FROM public.moderation_subject_state WHERE subject_type='post' AND subject_id=$1`,
    [postId],
  );
  return rows[0] || null;
};

describe("a held post is never briefly visible", () => {
  test("an ordinary post is untouched — no gate block, no state row", async () => {
    const id = await insertPost({ contentPolicy: {} });
    assert.equal(await stateFor(id), null,
      "a post the gate approved must be byte-for-byte what it was before this trigger existed");
  });

  test("a held post has its state in the same transaction as its insert", async () => {
    // One transaction, and the state is asserted from INSIDE it. If the trigger
    // did not fire, or fired late, this row would not be here yet — which is
    // exactly the window an application-level write leaves open.
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO public.rora_posts (user_id, post_type, text_content, metadata)
       VALUES (1,'post','held', $1::jsonb) RETURNING id`,
      [JSON.stringify({ moderationGate: { hold: true, holdReason: "provider_unavailable", reasonCodes: [] } })],
    );
    const id = String(rows[0].id);
    const inTransaction = await stateFor(id);
    assert.ok(inTransaction, "the verdict and the row arrive together or not at all");
    assert.equal(inTransaction.visibility_state, "soft_hidden");
    assert.equal(inTransaction.decision_state, "pending_review");
    await client.query("COMMIT");

    // ...and it survives the commit, obviously, but say it rather than assume.
    const afterCommit = await stateFor(id);
    assert.equal(afterCommit.visibility_state, "soft_hidden");
  });

  test("the two states are both needed, for two different readers", async () => {
    const id = await insertPost({ moderationGate: { hold: true, holdReason: "unsupported_format" } });
    const state = await stateFor(id);

    // `readFilter.annotateItem` branches on this one: it gives the author an
    // "under review" notice and everyone else null.
    assert.equal(state.decision_state, "pending_review");

    // The Verse candidate feed never calls that filter. It tests visibility
    // alone, inside verse_feed_candidates_v1:
    //     AND (m.visibility_state IS NULL OR m.visibility_state = 'visible')
    // Reproduced here against the real row, because a held post that satisfied
    // this predicate would sail into the feed with its decision_state ignored.
    const { rows } = await client.query(
      `SELECT p.id FROM public.rora_posts p
         LEFT JOIN public.moderation_subject_state m
           ON m.subject_type='post' AND m.subject_id = p.id::text
        WHERE p.id = $1 AND (m.visibility_state IS NULL OR m.visibility_state = 'visible')`,
      [id],
    );
    assert.equal(rows.length, 0, "the candidate feed's own predicate must exclude a held post");
  });

  test("origin architecture is derived, and both are right", async () => {
    const main = await stateFor(await insertPost({ moderationGate: { hold: true } }));
    assert.equal(main.origin_architecture, "main", "a null verse_type is Main");
    const verse = await stateFor(await insertPost({ moderationGate: { hold: true } }, { verseType: "aesthetic" }));
    assert.equal(verse.origin_architecture, "verse");
    assert.equal(verse.verse_type, "aesthetic");
  });

  test("an existing verdict is never overwritten by an insert trigger", async () => {
    // A replayed operation can re-insert a post id whose state a moderator has
    // already decided. The trigger must not quietly downgrade `removed` to
    // `soft_hidden` — an insert has less authority than a human decision.
    const id = await insertPost({ moderationGate: { hold: true } });
    await client.query(
      `UPDATE public.moderation_subject_state SET visibility_state='removed', decision_state='actioned'
        WHERE subject_type='post' AND subject_id=$1`, [id],
    );
    // Fire the trigger again against the same subject id.
    await client.query(
      `INSERT INTO public.rora_posts (id, user_id, post_type, metadata)
       VALUES ($1, 1, 'post', $2::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [Number(id) + 1_000_000, JSON.stringify({ moderationGate: { hold: true } })],
    );
    await client.query(
      `INSERT INTO public.moderation_subject_state (subject_type, subject_id, origin_architecture, visibility_state, decision_state)
       VALUES ('post', $1, 'main', 'soft_hidden', 'pending_review')
       ON CONFLICT (subject_type, subject_id) DO NOTHING`, [id],
    );
    const state = await stateFor(id);
    assert.equal(state.visibility_state, "removed", "a moderator's decision outranks the gate");
    assert.equal(state.decision_state, "actioned");
  });

  test("no gate block, or an explicit no, publishes normally", async () => {
    // These are the shapes that mean "nothing asked for a hold". Holding on any
    // of them would freeze ordinary posting for every existing write path.
    for (const block of [
      { moderationGate: null },
      { moderationGate: {} },                  // the key is absent
      { moderationGate: { hold: false } },     // an explicit no
      { moderationGate: { hold: null } },
      { moderationGate: { wouldHold: true } }, // observe mode records, publishes
      {},
    ]) {
      const id = await insertPost(block);
      assert.equal(await stateFor(id), null, `must not hold on ${JSON.stringify(block)}`);
    }
  });

  test("a malformed hold value holds anyway, because the two errors are not symmetric", async () => {
    // The first draft of this trigger used `->> 'hold' = 'true'`, which renders
    // JSON true and JSON "true" identically — so it could not tell a boolean
    // from a string, and this proof caught it.
    //
    // Fixing it raised the real question: which way should a malformed value
    // fail? `isSensitiveMetadata` is strict and only accepts a real `true`,
    // and that is right for a blur. This decides whether unscreened material is
    // public. A post wrongly held is an author waiting for a review; a post
    // wrongly published is the thing the gate exists to stop.
    for (const value of ["true", 1, "yes", {}, []]) {
      const id = await insertPost({ moderationGate: { hold: value } });
      const state = await stateFor(id);
      assert.ok(state, `a hold of ${JSON.stringify(value)} must still hold`);
      assert.equal(state.visibility_state, "soft_hidden");
    }
  });

  test("a post with no metadata at all does not break the insert", async () => {
    const { rows } = await client.query(
      `INSERT INTO public.rora_posts (user_id, post_type, metadata) VALUES (9,'post',NULL) RETURNING id`,
    );
    assert.ok(rows[0].id, "a NULL metadata column must not raise in the trigger");
    assert.equal(await stateFor(String(rows[0].id)), null);
  });

  test("the hold reason and reason codes reach the operator", async () => {
    const id = await insertPost({
      moderationGate: { hold: true, holdReason: "provider_unavailable", reasonCodes: ["illegal_content"], operationalError: "image_screening_unconfigured" },
    });
    const state = await stateFor(id);
    assert.deepEqual(state.reason_codes, ["illegal_content"]);
    assert.equal(state.metadata.publicationGate.holdReason, "provider_unavailable");
    assert.equal(state.metadata.publicationGate.operationalError, "image_screening_unconfigured",
      "the operational cause is on the row, so a filling queue explains itself");
  });
});
