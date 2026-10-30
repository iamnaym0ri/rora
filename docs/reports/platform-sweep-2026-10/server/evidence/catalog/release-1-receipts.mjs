// PLATFORM-SWEEP release 1 (R 662e3cf2) server-verify-release, read-only
// (§1.3: READ ONLY transaction, rolled back; names, enums and counts only).
// Reconciles the two phone receipts and the cancelled Android operation:
//   - Android #1243: DM upload 733c1dce (thread 2, account 30, slot 0) -> message 339, then unsent;
//   - iPhone #1247: post 3488 (account 28) with media object 8b2ec316, then deleted;
//   - cancelled Android operation 5d6d1532 (two 503 media_upload_transient holds
//     while Shield answered 401): must have left no stage, object, pending record or receipt.
// Registry keys use the product's derivation (mainMessageAttachments.binding):
// sha256(JSON [owner, 'owned', 'main/messages/<thread>/<owner>/staged-v1/<op>', 'slot:<n>']).
// No ids beyond the receipts' own, no keys, paths, bytes or personal fields are printed.
import crypto from "node:crypto";
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const sha = (v) => crypto.createHash("sha256").update(v).digest("hex");
const op = (id) => { const folder = `main/messages/2/30/staged-v1/${id}`; return { folder, key: sha(JSON.stringify([30, "owned", folder, "slot:0"])) }; };
const ANDROID_OK = op("733c1dce-9e70-41d1-9c82-0f06b7bd287d");
const ANDROID_CANCELLED = op("5d6d1532-5d68-4f86-bc34-35f5664b096d");
const CANCELLED_ID = "5d6d1532-5d68-4f86-bc34-35f5664b096d";
const MEDIA_IOS = "8b2ec316-9d51-4ba5-bf81-571552876a5f";

const out = await withReadOnly(async (q) => {
  const cols = async (table) => {
    const r = await q(`columns of ${table}`, `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [table]);
    return new Set((r.rows || []).map((x) => x.column_name));
  };
  const flagSql = (c, names) => names.filter((n) => c.has(n)).map((n) => `(${n} IS NOT NULL) AS has_${n}`).join(", ") || "true AS no_flag_columns";
  const r = {};

  // Android: message 339 (sent from upload 733c1dce), then unsent.
  const mm = await cols("main_messages");
  r.message339 = await q("message 339: exists, sender/thread match, deletion markers",
    `SELECT (sender_id = 30) AS sender_is_30, (thread_id::text = '2') AS thread_is_2, ${flagSql(mm, ["deleted_at", "unsent_at", "retracted_at"])}
       ${mm.has("status") ? ", status" : ""} FROM main_messages WHERE id = 339`);
  r.stage733 = await q("upload 733c1dce: its media_upload_stages row (status only)",
    `SELECT status, expires_at <= clock_timestamp() AS expired, object_id IS NOT NULL AS has_object FROM media_upload_stages WHERE request_key = $1`, [ANDROID_OK.key]);
  const om = await cols("owned_media_objects");
  const omFlags = ["deleted_at", "invalidated_at", "removed_at", "purged_at", "tombstoned_at"].filter((n) => om.has(n));
  r.object733 = await q("upload 733c1dce: its owned media object (state enums only)",
    `SELECT ${omFlags.map((n) => `(o.${n} IS NOT NULL) AS has_${n}`).join(", ") || "true AS no_flag_columns"}${om.has("status") ? ", o.status" : ""}${om.has("state") ? ", o.state" : ""}
       FROM media_upload_stages s JOIN owned_media_objects o ON o.id = s.object_id WHERE s.request_key = $1`, [ANDROID_OK.key]);
  r.storage733 = await q("upload 733c1dce: storage objects under its staged folder (count)",
    `SELECT count(*)::int n FROM storage.objects WHERE bucket_id = 'rora-media' AND name LIKE $1`, [`${ANDROID_OK.folder}/%`]);

  // Android: the cancelled operation 5d6d1532.
  r.stage5d6 = await q("cancelled 5d6d1532: media_upload_stages rows (count)",
    `SELECT count(*)::int n FROM media_upload_stages WHERE request_key = $1`, [ANDROID_CANCELLED.key]);
  r.storage5d6 = await q("cancelled 5d6d1532: storage objects under its staged folder, any bucket (count)",
    `SELECT count(*)::int n FROM storage.objects WHERE name LIKE $1`, [`${ANDROID_CANCELLED.folder}/%`]);
  r.receipt5d6 = await q("cancelled 5d6d1532: client operation receipts (count)",
    `SELECT count(*)::int n FROM client_operation_receipts WHERE operation_id::text = $1`, [CANCELLED_ID]);
  r.tombstone5d6 = await q("cancelled 5d6d1532: client operation tombstones (count)",
    `SELECT count(*)::int n FROM client_operation_tombstones WHERE operation_id::text = $1`, [CANCELLED_ID]);

  // Known-content: no match, so nothing pending or preserved anywhere.
  r.kcPending = await q("child_safety_known_content_pending rows (count)", `SELECT count(*)::int n FROM child_safety_known_content_pending`);
  r.kcEvidence = await q("child_safety_known_content_evidence rows (count)", `SELECT count(*)::int n FROM child_safety_known_content_evidence`);
  r.kcAlerts = await q("child_safety_known_content_alerts rows (count)", `SELECT count(*)::int n FROM child_safety_known_content_alerts`);
  r.kcBucket = await q("child-safety-evidence bucket objects, pending prefix and all (counts)",
    `SELECT count(*) FILTER (WHERE name LIKE 'known-content/pending/%')::int pending, count(*)::int total FROM storage.objects WHERE bucket_id = 'child-safety-evidence'`);

  // iPhone: post 3488 with media 8b2ec316, then deleted.
  const rp = await cols("rora_posts");
  r.post3488 = await q("post 3488: exists, owner match, deletion markers",
    `SELECT (user_id = 28) AS owner_is_28, ${flagSql(rp, ["deleted_at", "removed_at", "archived_at"])}${rp.has("status") ? ", status" : ""} FROM rora_posts WHERE id = 3488`);
  r.media8b2 = await q("media 8b2ec316: owned media object (state enums only)",
    `SELECT (owner_user_id = 28) AS owner_is_28, ${omFlags.map((n) => `(${n} IS NOT NULL) AS has_${n}`).join(", ") || "true AS no_flag_columns"}${om.has("status") ? ", status" : ""}${om.has("state") ? ", state" : ""}
       FROM owned_media_objects WHERE id::text = $1`, [MEDIA_IOS]);
  r.storage8b2 = await q("media 8b2ec316: its storage object still present (count)",
    `SELECT count(*)::int n FROM owned_media_objects o JOIN storage.objects s ON s.bucket_id = o.bucket AND s.name = o.object_key WHERE o.id::text = $1`, [MEDIA_IOS]);
  r.ownedCols = { label: "owned_media_objects state columns present", ok: true, rows: [...om].filter((c) => /status|state|_at$/.test(c)).sort() };
  return r;
});
const strip = (v) => (v && typeof v === "object" && "ok" in v ? (v.ok ? { label: v.label, rowCount: v.rowCount, rows: v.rows } : { label: v.label, error: v.code }) : v);
const result = Object.fromEntries(Object.entries(out.result).map(([k, v]) => [k, strip(v)]));
fs.writeFileSync(new URL("./release-1-receipts-results.json", import.meta.url), JSON.stringify({ startedAt: out.startedAt, readOnly: out.readOnly, result }, null, 1) + "\n");
console.log(JSON.stringify({ readOnly: out.readOnly, result }, null, 1));
