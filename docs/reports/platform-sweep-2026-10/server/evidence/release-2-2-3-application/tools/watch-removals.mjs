// Release 2.2.3 §3.3 29's D-066: the API's own scheduler completes the 3 open resource removal steps (no manual write).
// Privileged READ ONLY counts and ids only, every 20 s, up to 20 minutes or until all 3 complete.
import fs from "node:fs";
import { priv } from "/home/iamnaym0ri/rora-ps-release222/smoke/smoke-db.mjs";
const IDS = ["c51ea882-0965-5ad6-a0ce-51f90633e169", "44838202-05a9-51d7-b465-a419df5ee0d2", "46b2756c-a178-5375-88db-97596f84b2bf"];
const out = "/home/iamnaym0ri/rora-ps-release223/apply/removal-steps-watch.jsonl";
const end = Date.now() + 20 * 60 * 1000; let last = "";
while (Date.now() < end) {
  const r = await priv(async (q) => ({
    steps: await q("SELECT entity_id, (completed_at IS NOT NULL) done, completed_at, attempts, last_error_code, next_attempt_at FROM public.media_removal_steps WHERE kind = 'resource' AND entity_id = ANY($1) ORDER BY entity_id", [IDS]),
    openAll: Number((await q("SELECT count(*) n FROM public.media_removal_steps WHERE kind = 'resource' AND completed_at IS NULL"))[0].n),
    rows: await q("SELECT id, status, title, (storage_object_key IS NULL) key_null, (url IS NULL) url_null, (description IS NULL) desc_null, metadata ? 'cleanupStatus' has_cleanup FROM public.verse_resources WHERE id = ANY($1::uuid[]) ORDER BY id", [IDS]),
  }));
  const row = { at: new Date().toISOString(), openResourceSteps: r.openAll, steps: r.steps.map((s) => ({ id: s.entity_id.slice(0, 8), done: s.done, attempts: s.attempts, err: s.last_error_code, next: s.next_attempt_at })), rows: r.rows.map((x) => ({ id: x.id.slice(0, 8), status: x.status, scrubbed: x.key_null && x.url_null && x.desc_null && x.title === "[deleted]", cleanupStatus: x.has_cleanup })) };
  const k = JSON.stringify([row.openResourceSteps, row.steps.map((s) => [s.done, s.attempts]), row.rows]);
  if (k !== last) { fs.appendFileSync(out, JSON.stringify(row) + "\n"); console.log(JSON.stringify(row)); last = k; }
  if (r.openAll === 0) break;
  await new Promise((x) => setTimeout(x, 20000));
}
