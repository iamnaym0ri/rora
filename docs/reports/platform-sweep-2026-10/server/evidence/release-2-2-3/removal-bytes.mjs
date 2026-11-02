// PLATFORM-SWEEP release 2.2.3 (exec server-mvyw2q0i-htwhd), PS-FUNC-API-070: do the 3 open Reader resource removals'
// bytes remain? Audit role, ONE READ ONLY transaction, windowed row counts only (no ids, no values).
//   owned_media_objects.deleted_at is set by begin_media_storage_removal_v1 before the bytes are removed; media object
//   cleanup completions are the non-resource removals in the same windows.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const W = { grant: "2026-11-02T04:29:00Z", phones: "2026-11-02T05:30:00Z", androidReader: "2026-11-02T06:00:00Z" };
const rc = (q, label, table, col, since) => q(label, "SELECT sweep_audit.row_count($1::regclass, $2::name, $3::timestamptz) AS n", [table, col, since]);
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const [k, since] of Object.entries(W)) {
    r[k] = {
      owned_objects_deleted: await rc(q, `${k}.ood`, "public.owned_media_objects", "deleted_at", since),
      object_cleanup_completed: await rc(q, `${k}.occ`, "public.media_object_cleanup", "completed_at", since),
      removal_steps_requested: await rc(q, `${k}.rsr`, "public.media_removal_steps", "requested_at", since),
      removal_steps_completed: await rc(q, `${k}.rsc`, "public.media_removal_steps", "completed_at", since),
      storage_fences_updated: await rc(q, `${k}.sfu`, "public.media_storage_fences", "updated_at", since),
    };
  }
  return r;
});
fs.writeFileSync(new URL("./removal-bytes-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
const flat = (x) => x.ok ? Number(x.rows[0].n) : `ERR ${x.code} ${x.message}`;
for (const [k, v] of Object.entries(out.result)) console.log(k, JSON.stringify(Object.fromEntries(Object.entries(v).map(([a, b]) => [a, flat(b)]))));
console.log(out.sessionRole, out.readOnly, out.startedAt);
