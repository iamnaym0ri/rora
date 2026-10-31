// PS-FUNC-IOS-717 (server half, owner Part 4 "reconcile upload ca58256e"):
// read-only. Where did the iMac's ambiguous Showcase work-image upload (account
// 28, owner test Verse 215, client uploadId ca58256e-…) end up? The staged
// Resource id is deterministic (verseResourceService.profileIntakeResourceId:
// sha256 over authority, Verse, user, member persona and the upload key), so
// the exact row can be checked without listing anything. Output: existence and
// status enums only. No bytes, keys, URLs or personal fields.
import crypto from "node:crypto";
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const VERSE = 215, USER = 28, KEY = "ca58256e-0edb-4d0f-9c3c-009accc9efe6", AUTHORITY = "gallery_showcase.work";
function intakeId(subaccountId) {
  const hex = crypto.createHash("sha256").update(`${AUTHORITY}\0${VERSE}\0${USER}\0${subaccountId}\0${KEY}`, "utf8").digest("hex").slice(0, 32).split("");
  hex[12] = "5"; hex[16] = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const v = hex.join(""); return `${v.slice(0, 8)}-${v.slice(8, 12)}-${v.slice(12, 16)}-${v.slice(16, 20)}-${v.slice(20)}`;
}
const out = await withReadOnly(async (q) => {
  const membership = await q("active membership persona of the test account in the test Verse",
    `SELECT subaccount_id FROM verse_memberships WHERE verse_id=$1 AND user_id=$2 AND status='active'`, [VERSE, USER]);
  const candidates = (membership.rows || []).map((r) => r.subaccount_id).filter((v) => v != null);
  const ids = candidates.map((s) => intakeId(s));
  const row = ids.length ? await q("the deterministic staged Resource for that upload key (status enums only)",
    `SELECT (id::text = ANY($2::text[])) AS matched, status, moderation_status, metadata->>'bindingStatus' AS binding_status,
            metadata->>'authority' AS authority, deleted_at IS NOT NULL AS deleted, archived_at IS NOT NULL AS archived
       FROM verse_resources WHERE verse_id=$1 AND id::text = ANY($2::text[])`, [VERSE, ids]) : null;
  const works = await q("Showcase works in the test Verse whose image is that Resource (count only)",
    `SELECT count(*)::int n FROM rora_posts WHERE verse_id=$1::text AND metadata::text LIKE ANY($2::text[])`, [VERSE, ids.map((id) => `%${id}%`)]);
  const stagedByAccount = await q("staged work images by the test account in the test Verse (count only)",
    `SELECT count(*)::int n FROM verse_resources WHERE verse_id=$1 AND created_by_user_id=$2 AND metadata->>'authority'=$3 AND metadata->>'bindingStatus'='staged' AND deleted_at IS NULL`, [VERSE, USER, AUTHORITY]);
  // stagedMediaUpload: the registry key is sha256(JSON [owner, authority, folder, upload key]);
  // uploadResourceObject stages under authority "resource" in verse/<id>/resources/showcase.
  const registryKey = crypto.createHash("sha256").update(JSON.stringify([USER, "resource", `verse/${VERSE}/resources/showcase`, KEY])).digest("hex");
  const stage = await q("the media upload registry stage for that upload (status only)",
    `SELECT status, expires_at <= clock_timestamp() AS expired FROM media_upload_stages WHERE request_key=$1`, [registryKey]);
  return { registry: stage.ok ? { rowCount: stage.rowCount, rows: stage.rows } : { code: stage.code }, personaRows: candidates.length, resource: row && { ok: row.ok, rowCount: row.rowCount, rows: row.rows, code: row.code }, works: works.ok ? works.rows[0] : { code: works.code }, stagedByAccount: stagedByAccount.ok ? stagedByAccount.rows[0] : { code: stagedByAccount.code } };
});
fs.writeFileSync(new URL("./r717-upload-reconcile-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out.result));
