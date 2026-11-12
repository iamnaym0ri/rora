// Free-emails brief, W1 container steps (railway ssh, inside the live API container; keys stay on Railway).
//   --capture --verse-ids=1,2,…        READ-ONLY. Before the wipe: the members to tell (every member of a Verse still
//                                      owned by 28 or 30, other than its owner; the deleted E4 holder's Verses were
//                                      already announced by its account deletion) and the pre-registry files (Resource
//                                      Core and Channel Hub) these Verses hold. Saved to /tmp/fe/w1-capture.json in the
//                                      container only; prints counts with recipients as 28 / 30 / other.
//   --send-notices=closed-notices      After the wipe: the ordinary "A Verse you joined has closed" inbox notice, the
//                                      same text deliverLifecycleNotices sends, one per (Verse, member), idempotent.
//   --remove-bytes=legacy-files        After the wipe: removeFencedMediaObject per captured file (kept if anything
//                                      still references it; refused under any hold), then the CDN invalidation.
import { readFileSync, writeFileSync } from "node:fs";
const BASE = "file:///app/backend-logic/";
const { supabase } = await import(BASE + "shared/db.js");
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}`))?.split("=")[1];
const ok = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data || []; };
const who = (id) => (Number(id) === 28 || Number(id) === 30 ? String(Number(id)) : "other");
const FILE = "/tmp/fe/w1-capture.json";
const out = { at: new Date().toISOString() };

if (process.argv.includes("--capture")) {
  const ids = String(arg("verse-ids") || "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const verses = ok(await supabase.from("verses").select("verse_id, owner_user_id").in("verse_id", ids));
  const owned = new Map(verses.filter((v) => [28, 30].includes(Number(v.owner_user_id))).map((v) => [Number(v.verse_id), Number(v.owner_user_id)]));
  const members = ok(await supabase.from("verse_memberships").select("verse_id, user_id, status").in("verse_id", [...owned.keys()]))
    .filter((m) => m.status !== "inactive" && Number(m.user_id) !== owned.get(Number(m.verse_id)))
    .map((m) => ({ verseId: Number(m.verse_id), recipientId: Number(m.user_id) }));
  const resources = ok(await supabase.from("verse_resources").select("storage_bucket, storage_object_key").in("verse_id", ids)).filter((r) => r.storage_bucket && r.storage_object_key);
  const stages = ok(await supabase.from("channel_hub_attachment_stages").select("storage_bucket, storage_object_key").in("verse_id", ids)).filter((r) => r.storage_bucket && r.storage_object_key);
  const files = [...new Map([...resources, ...stages].map((r) => [`${r.storage_bucket}\n${r.storage_object_key}`, { bucket: r.storage_bucket, objectKey: r.storage_object_key }])).values()];
  if (files.some((f) => f.bucket === "photodna-runtime")) throw new Error("refusing: photodna-runtime is never touched");
  writeFileSync(FILE, JSON.stringify({ capturedAt: out.at, verseIds: ids, members, files }));
  out.capture = { verses: verses.length, ownedBy28or30: owned.size, notices: members.length,
    recipients: members.reduce((a, m) => ({ ...a, [who(m.recipientId)]: (a[who(m.recipientId)] || 0) + 1 }), {}),
    files: files.length, byBucket: files.reduce((a, f) => ({ ...a, [f.bucket]: (a[f.bucket] || 0) + 1 }), {}) };
}
if (arg("send-notices") === "closed-notices") {
  const { members } = JSON.parse(readFileSync(FILE, "utf8"));
  const { emitPlatformNotice } = await import(BASE + "roraArch/services/inboxService.js");
  let sent = 0;
  for (const n of members) {
    await emitPlatformNotice({ recipientId: n.recipientId, title: "A Verse you joined has closed",
      body: `Verse ${n.verseId} is closed to participation. For help or requests about your contributions, contact rora-contact@rorasocial.com.`,
      targetType: "verse", targetId: n.verseId, navTarget: { route: "verse", id: n.verseId },
      idempotencyKey: `free-emails-2026-11-13:${n.verseId}:${n.recipientId}:closed` });
    sent += 1;
  }
  out.notices = { sent, recipients: members.reduce((a, m) => ({ ...a, [who(m.recipientId)]: (a[who(m.recipientId)] || 0) + 1 }), {}) };
}
if (arg("remove-bytes") === "legacy-files") {
  const { files } = JSON.parse(readFileSync(FILE, "utf8"));
  const { removeFencedMediaObject, dispatchMediaInvalidation } = await import(BASE + "mediaArch/mediaInvalidation.js");
  const result = { removed: 0, retained: 0, failed: 0, codes: {} };
  for (const f of files) {
    try {
      const r = await removeFencedMediaObject({ bucket: f.bucket, objectKey: f.objectKey });
      if (r.disposition === "removed") result.removed += 1; else result.retained += 1;
    } catch (error) { result.failed += 1; result.codes[error?.code || "error"] = (result.codes[error?.code || "error"] || 0) + 1; }
  }
  result.invalidation = await dispatchMediaInvalidation();
  out.bytes = result;
}
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
