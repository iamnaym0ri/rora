// Operator's independent disposable-PostgreSQL proof, on the REAL rows, of the two files applied
// under owner grant 2 (2026-10-17):
//   - reader-228-members-visibility.sql (+ rollback) as committed in 94bb4a99;
//   - reader-303-members-visibility.sql (+ rollback) exactly as in aee2b9a5 (read with git show).
// Each is run with psql, ON_ERROR_STOP, as production runs it. Uses
// backend-logic/tests/helpers/disposablePostgres.mjs: PostgreSQL 17.6 (the data plane's image),
// internal network, destroyed at the end. The server's own proof (reader-visibility-pgproof.mjs)
// uses synthetic rows; this one loads the seven production rows themselves.
//
// Table: public.rora_posts with production's 29 columns, types, NOT NULLs, defaults and visibility
// CHECK (read-only catalog query, see members-visibility-application.md). Rows: production rows
// 2932-2934 and 3449-3452 exported read-only as to_jsonb(row); the fixture is pinned by sha256 and
// not committed, since it carries the works' titles. Production triggers are not modelled.
//
//   node members-visibility-pgproof.mjs <fixture-rows.json>
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../../../../../..");
const { startDisposablePostgres } = await import(path.join(ROOT, "backend-logic/tests/helpers/disposablePostgres.mjs"));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const FR = "docs/reports/main-batch4/server/fix-round";
const gitShow = (rev, file) => execFileSync("git", ["-C", ROOT, "show", `${rev}:${FR}/${file}`]);

const FIXTURE_SHA256 = "3cc8202b6d3cf71e6f1af5b739f83bb85b8252dbffc23dc8426fea73aa3c027f";
// md5 of each row minus visibility and the five counters, read from production before the change.
const PROD_FINGERPRINTS = { 2932: "4d18dc9e2afa385a5041114d9fe50a2d", 2933: "65bbec454e366dd993a8bb610165c121", 2934: "88fd4ec5b8003bcb0a010da3fd22a2c8",
  3449: "2b881a98d197d2e2c81b22547f4b309a", 3450: "d580be060b7a9b08e9bdde0a19872e4b", 3451: "64c94c728b90d7235d7d9e049f469c0e", 3452: "e865f967f7182f23c10df1f6510b1191" };
const FILES = {
  apply228: { bytes: gitShow("94bb4a99", "reader-228-members-visibility.sql"), sha256: "98a5488c264bd931dbbb53934aa7735ffc14d12f827cd5eef1bdebbf43cbfc4a" },
  rollback228: { bytes: gitShow("94bb4a99", "reader-228-members-visibility-rollback.sql"), sha256: "60534ef26bb0cac5df9c767efe745140dccf28f4605b2b74b2b8b6c171b9c5bc" },
  apply303: { bytes: gitShow("aee2b9a5", "reader-303-members-visibility.sql"), sha256: "1267fd38ffca64139ed3b519cdb7de456a6e89887eb5c943394f38db01aec6a0" },
  rollback303: { bytes: gitShow("aee2b9a5", "reader-303-members-visibility-rollback.sql"), sha256: "745282f34f4d146783da86c811fd711ccf9d995f27670344446774923de9d472" },
};
for (const [k, f] of Object.entries(FILES)) if (sha(f.bytes) !== f.sha256) throw new Error(`${k} sha256 mismatch`);
const fixtureBytes = readFileSync(process.argv[2]);
if (sha(fixtureBytes) !== FIXTURE_SHA256) throw new Error("fixture sha256 mismatch");
const rows = JSON.parse(fixtureBytes);
// One unrelated private Reader work in another Verse, to prove it is untouched.
const other = { ...rows.find((r) => r.id === 2932), id: 9001, verse_id: "227", user_id: 51, verse_subaccount_id: 901 };

const SCHEMA = `
CREATE TABLE public.rora_posts (
  id bigint PRIMARY KEY, user_id integer NOT NULL, verse_subaccount_id integer, post_type text NOT NULL,
  text_content text, media jsonb, hashtags text[], mentions integer[], post_location jsonb,
  visibility text NOT NULL DEFAULT 'public', metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP, updated_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
  like_count bigint DEFAULT 0, comment_count bigint DEFAULT 0, share_count bigint DEFAULT 0, scope text NOT NULL DEFAULT 'shell',
  verse_type text, verse_id text, view_count integer NOT NULL DEFAULT 0, save_count integer NOT NULL DEFAULT 0,
  content_family text NOT NULL DEFAULT 'image_dominant', layout_family text NOT NULL DEFAULT 'masonry', focus_mode text NOT NULL DEFAULT 'gallery',
  composition_mode text, video_duration_class text, recipe_instance_id uuid, client_operation_id uuid, client_request_hash text,
  CONSTRAINT rora_posts_visibility_check CHECK ((visibility = ANY (ARRAY['public'::text, 'followers'::text, 'verse_only'::text, 'private'::text]))));`;
const FP = `md5((to_jsonb(p) - ARRAY['visibility','like_count','comment_count','share_count','view_count','save_count'])::text)`;

const pg = await startDisposablePostgres("members-visibility");
let pass = 0; let fail = 0;
const out = (o) => console.log(JSON.stringify(o));
const check = (name, ok, detail) => { ok ? pass++ : fail++; out({ case: name, result: ok ? "PASS" : "FAIL", ...detail }); };
// spawnSync keeps stderr on success too: psql prints the NOTICE receipt there.
const psql = (file) => {
  const r = spawnSync("docker", ["exec", "-i", pg.name, "psql", "-X", "-q", "-h", "127.0.0.1", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-f", "-"],
    { input: FILES[file].bytes, encoding: "utf8" });
  return { exit: r.status, text: `${r.stdout || ""}${r.stderr || ""}` };
};
const brief = (r) => r.text.split("\n").filter((l) => /NOTICE|ERROR/.test(l)).map((l) => l.replace(/^psql:[^:]*:\d+: /, "")).join(" | ");
const reset = async () => {
  await pg.query("TRUNCATE public.rora_posts");
  await pg.query("INSERT INTO public.rora_posts SELECT * FROM jsonb_populate_recordset(NULL::public.rora_posts, $1::jsonb)", [JSON.stringify([...rows, other])]);
};
const state = async () => Object.fromEntries((await pg.query(`SELECT id, visibility, ${FP} AS fp, to_jsonb(p)::text AS j FROM public.rora_posts p ORDER BY id`)).rows.map((r) => [r.id, r]));
const vis = (s, ids) => ids.map((id) => s[id]?.visibility ?? "missing").join(",");
const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((id) => b[id]?.j === a[id].j);
const ids228 = ["2932", "2933", "2934"]; const ids303 = ["3449", "3450", "3451", "3452"];

try {
  await pg.query(SCHEMA);
  await reset();
  const s0 = await state();
  check("fixture fidelity: disposable fingerprints equal production", Object.entries(PROD_FINGERPRINTS).every(([id, fp]) => s0[id].fp === fp), { ids: Object.keys(PROD_FINGERPRINTS) });

  // 228 (94bb4a99): apply, replay, rollback, rollback replay, on the real rows.
  let r = psql("apply228"); let s = await state();
  check("228 apply on the exact real rows", r.exit === 0 && /APPLIED, 3 rows/.test(brief(r)) && vis(s, ids228) === "followers,followers,followers"
    && ids228.every((id) => s[id].fp === s0[id].fp) && [...ids303, "9001"].every((id) => s[id].j === s0[id].j),
    { exit: r.exit, notice: brief(r), visibility: vis(s, ids228), onlyVisibilityChanged: true, untouched: [...ids303, "9001"] });
  r = psql("apply228"); const s1 = await state();
  check("228 genuine replay verifies and changes nothing", r.exit === 0 && /REPLAY, all 3/.test(brief(r)) && same(s, s1), { exit: r.exit, notice: brief(r) });
  r = psql("rollback228"); s = await state();
  check("228 rollback restores the exact rows", r.exit === 0 && /APPLIED, 3 rows followers -> private/.test(brief(r)) && same(s0, s), { exit: r.exit, notice: brief(r), byteExact: true });
  r = psql("rollback228");
  check("228 rollback replay verifies and changes nothing", r.exit === 0 && /REPLAY, all 3 rows already private/.test(brief(r)), { exit: r.exit, notice: brief(r) });

  // 228 drift before apply: each refuses the whole run and leaves every row as it was.
  const drift = [
    ["owner private-content edit on 2933 (body + updated_at)", "UPDATE public.rora_posts SET text_content='a real private draft', updated_at=now() WHERE id=2933"],
    ["metadata-only edit on 2932, updated_at unchanged", "UPDATE public.rora_posts SET metadata=jsonb_set(metadata,'{reader,title}','\"Renamed\"') WHERE id=2932"],
    ["media added to 2932, updated_at unchanged", "UPDATE public.rora_posts SET media='[{\"url\":\"x\"}]' WHERE id=2932"],
    ["Reader resource added to 2934", "UPDATE public.rora_posts SET metadata=jsonb_set(metadata,'{reader,resourceIds}','[\"r1\"]') WHERE id=2934"],
    ["2933 archived", "UPDATE public.rora_posts SET metadata=jsonb_set(metadata,'{reader,archivedAt}','\"2026-10-17T00:00:00Z\"') WHERE id=2933"],
    ["2932 persona changed", "UPDATE public.rora_posts SET verse_subaccount_id=999 WHERE id=2932"],
    ["mixed: 2932 already members-only", "UPDATE public.rora_posts SET visibility='followers' WHERE id=2932"],
    ["2934 missing", "DELETE FROM public.rora_posts WHERE id=2934"],
    ["all three public (zero match is not a replay)", "UPDATE public.rora_posts SET visibility='public' WHERE id IN (2932,2933,2934)"],
    ["fake replay: all three members-only but 2933 edited", "UPDATE public.rora_posts SET visibility='followers' WHERE id IN (2932,2933,2934); UPDATE public.rora_posts SET text_content='edited', updated_at=now() WHERE id=2933"],
  ];
  for (const [name, sql] of drift) {
    await reset(); await pg.query(sql); const before = await state();
    r = psql("apply228"); const after = await state();
    check(`228 refuses drift: ${name}`, r.exit !== 0 && /ERROR/.test(r.text) && same(before, after), { exit: r.exit, error: brief(r), unchanged: true });
  }
  // 228 rollback after later changes: refuses, nothing changed (the file's strict rollback).
  for (const [name, sql] of [
    ["rollback after owner made 2934 public", "UPDATE public.rora_posts SET visibility='public' WHERE id=2934"],
    ["rollback after an edit to 2933 while members-only", "UPDATE public.rora_posts SET text_content='added after', updated_at=now() WHERE id=2933"],
    ["rollback after 2932's persona changed", "UPDATE public.rora_posts SET verse_subaccount_id=999 WHERE id=2932"],
  ]) {
    await reset(); psql("apply228"); await pg.query(sql); const before = await state();
    r = psql("rollback228"); const after = await state();
    check(`228 refuses ${name}`, r.exit !== 0 && /ERROR/.test(r.text) && same(before, after), { exit: r.exit, error: brief(r), unchanged: true });
  }
  // Coverage note: columns the 228 file does not pin. App edits move updated_at (pinned); production
  // additionally gates the run on full-row fingerprints read immediately before and after it.
  await reset(); await pg.query("UPDATE public.rora_posts SET hashtags=ARRAY['x'] WHERE id=2933");
  r = psql("apply228");
  check("coverage note: a hashtags-only edit with unchanged updated_at is not pinned by the 228 file (production gate covers it)", r.exit === 0, { exit: r.exit, notice: brief(r) });

  // 303: the exact aee2b9a5 file on the real rows.
  await reset();
  r = psql("apply303"); s = await state();
  check("303 (aee2b9a5) apply on the exact real rows", r.exit === 0 && /: 4 \(/.test(brief(r)) && vis(s, ids303) === "followers,followers,followers,followers"
    && ids303.every((id) => s[id].fp === s0[id].fp) && [...ids228, "9001"].every((id) => s[id].j === s0[id].j),
    { exit: r.exit, notice: brief(r), visibility: vis(s, ids303), onlyVisibilityChanged: true });
  r = psql("apply303");
  check("303 (aee2b9a5) replay changes nothing", r.exit === 0 && /: 0 \(/.test(brief(r)), { exit: r.exit, notice: brief(r) });
  r = psql("rollback303"); s = await state();
  check("303 (aee2b9a5) rollback restores the exact rows", r.exit === 0 && same(s0, s), { exit: r.exit, visibility: vis(s, ids303), byteExact: true });
  // B4-S21-R1, reproduced: this file does not bind content, so a private edit made before it runs
  // would be made members-only too. Production therefore gates the 303 run on the exact fingerprints.
  await reset(); await pg.query("UPDATE public.rora_posts SET text_content='a real private draft', updated_at=now() WHERE id=3450");
  r = psql("apply303"); s = await state();
  check("303 (aee2b9a5) B4-S21-R1 reproduced: an edited private work is also made members-only", r.exit === 0 && s["3450"].visibility === "followers" && s["3450"].fp !== s0["3450"].fp,
    { exit: r.exit, notice: brief(r), note: "why production gates the 303 run on the exact fingerprints" });
} finally {
  pg.stop();
}
out({ summary: `${pass} passed, ${fail} failed`, container: "removed" });
process.exit(fail ? 1 : 0);
