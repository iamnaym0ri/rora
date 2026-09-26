// RORA'S OWN CURATED CONTENT CAN BE REPORTED.
//
//   node --test tests/seedAssetReports.pgproof.mjs
//
// The gap was in two places and only one of them was ever written down. The
// closure report named `reportSchema`, the Zod enum. The database CHECK behind
// it was missing `seed_asset` too — read off the live catalog on 2026-09-23 —
// so even a client that bypassed validation could not have filed one.
//
// That is why this is a database proof and not a schema unit test: a Zod enum
// can say `seed_asset` while the column refuses it, which is precisely the
// state this repository was in.

import assert from "node:assert/strict";
import test, { after, before, describe } from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { ALL_SUBJECT_TYPES } from "../moderationArch/shared/contracts.js";
import { reportSchema } from "../roraArch/schemas/reportSchema.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.join(HERE, "..", "scripts", "sql");

let db;
let client;

// The constraint exactly as production carried it on 2026-09-23.
const PRODUCTION_CHECK = `CHECK (subject_type = ANY (ARRAY[
  'post','comment','main_dm_message','verse_dm_message',
  'verse_chat_message','user_profile','verse_profile']))`;

before(async () => {
  db = await startDisposablePostgres("seedreports", { dataTmpfsMb: 256 });
  client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  await client.query(`
    CREATE TABLE public.content_reports (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      reporter_user_id bigint,
      reporter_subaccount_id bigint,
      subject_type text NOT NULL,
      subject_id text NOT NULL,
      origin_architecture text NOT NULL,
      verse_type text,
      reason_code text NOT NULL,
      details text,
      status text NOT NULL DEFAULT 'open',
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT content_reports_subject_type_check ${PRODUCTION_CHECK},
      CONSTRAINT content_reports_origin_architecture_check
        CHECK (origin_architecture = ANY (ARRAY['main','verse']))
    );
  `);
});

after(async () => {
  try { await client?.end(); } finally { db?.stop(); }
});

const fileReport = (subjectType, origin = "verse") => client.query(
  `INSERT INTO public.content_reports (reporter_user_id, subject_type, subject_id, origin_architecture, reason_code)
   VALUES (7, $1, 'sa-1', $2, 'illegal_content') RETURNING id`,
  [subjectType, origin],
);

describe("seed_asset reporting", () => {
  test("production refused a seed_asset report at the column, not only in Zod", async () => {
    await assert.rejects(() => fileReport("seed_asset"), (error) => {
      assert.equal(error.code, "23514", "a CHECK violation, from the database itself");
      assert.match(error.constraint, /subject_type/);
      return true;
    });
  });

  test("the migration widens it, and a report files", async () => {
    await client.query(readFileSync(path.join(SQL, "TRACK_B_2026-09-23_seed_asset_reports.sql"), "utf8"));
    const { rows } = await fileReport("seed_asset");
    assert.ok(rows[0].id, "a user can now report Rora's own curated content");
  });

  test("every type that worked before still works", async () => {
    // A widening must widen. Replacing a constraint is the easiest way to
    // quietly drop a value nobody was testing for.
    for (const type of ["post", "comment", "main_dm_message", "verse_dm_message",
      "verse_chat_message", "user_profile", "verse_profile"]) {
      const { rows } = await fileReport(type, "main");
      assert.ok(rows[0].id, `${type} must still be reportable`);
    }
  });

  test("and nothing else is accepted", async () => {
    for (const bogus of ["verse", "resource", "message", "", "POST"]) {
      await assert.rejects(() => fileReport(bogus), (error) => error.code === "23514",
        `${bogus} is not a subject type`);
    }
  });

  test("the three lists that must agree, agree", async () => {
    // The whole defect was three descriptions of one vocabulary drifting: the
    // application contract, the request schema and the column constraint.
    // Nothing compared them, so nothing noticed.
    const { rows } = await client.query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid='public.content_reports'::regclass AND conname='content_reports_subject_type_check'`,
    );
    const inColumn = [...rows[0].def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1]).sort();

    const inSchema = [...reportSchema.shape.subject_type.options].sort();
    const inContract = [...ALL_SUBJECT_TYPES].sort();

    assert.deepEqual(inColumn, inContract, "the column and the application contract");
    assert.deepEqual(inSchema, inContract, "the request schema and the application contract");
    assert.ok(inContract.includes("seed_asset"));
  });
});
