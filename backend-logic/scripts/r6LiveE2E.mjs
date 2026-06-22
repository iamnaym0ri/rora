// =====================================================================
// R6 LIVE multi-member E2E — runs against the REAL Supabase in .env.
// =====================================================================
// Explicitly authorized by the user to write to production. To keep the
// production footprint minimal and FULLY REVERSIBLE, it:
//   * uses a single isolated throwaway verse (verse_id in the 9xx,xxx,xxx test
//     band) + SYNTHETIC user ids (verse_memberships.user_id has no FK), so NO
//     real users/verses are touched;
//   * tracks every created row + uploaded storage object;
//   * deletes everything in a guaranteed `finally` and then VERIFIES zero
//     residue for the test verse_id across every table it wrote.
//
// It exercises the real private-storage path: real uploads to
// rora-resource-private, real signed URLs, an HTTP fetch proving the signed URL
// works AND that the equivalent public URL is blocked, the permission gate, and
// report → remove → restore → channel-cleanup.
//
// Run from backend-logic/:  node scripts/r6LiveE2E.mjs
import dotenv from "dotenv"; dotenv.config();
import { createClient } from "@supabase/supabase-js";
import { supabase } from "../shared/db.js";
import * as resourceService from "../verseArch/resources/verseResourceService.js";
import * as moderationService from "../verseArch/services/verseModerationService.js";
import * as model from "../verseArch/resources/verseResourceModel.js";
import { RESOURCE_SIGNED_URL_TTL_SECONDS } from "../shared/resourceStorage.js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const admin = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// ── Isolated test identity (test band; clearly not real data) ──
const TESTV = 900000000 + (Date.now() % 90000000); // 900,000,000 .. 989,999,999
if (TESTV < 900000000) { console.error("refusing to run: bad TESTV"); process.exit(1); }
const OWNER = { verseId: TESTV, userId: 900000010 };
const MEMBER = { verseId: TESTV, userId: 900000011 };
const VISITOR = { verseId: TESTV, userId: 900000013 }; // authenticated, NOT a member
const CHANNEL = "9001";

const steps = [];
const ok = (label, cond, detail = "") => { steps.push({ label, pass: !!cond, detail }); console.log(`${cond ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`); };
const objectsToRemove = []; // { bucket, key }

// Keep audit/recipe side-effects out of production tables; storage + signing are REAL.
resourceService.__deps.resolveRecipeInstance = async () => null;
resourceService.__deps.recordAudit = async () => ({ recorded: true });

function pdf(name) { return { mimetype: "application/pdf", size: 16, originalname: name, buffer: Buffer.from("%PDF-1.4 r6e2e") }; }

async function fetchStatus(url) {
  try { const r = await fetch(url, { method: "GET" }); return r.status; }
  catch (e) { return `ERR ${e?.message || e}`; }
}

async function main() {
  // ── Seed: isolated verse + owner/member memberships (synthetic ids) ──
  {
    const { error } = await admin.from("verses").insert([{ verse_id: TESTV, slug: `r6-e2e-${TESTV}`, visibility: "invite_only", compiled_payload: {} }]);
    if (error) throw new Error(`seed verse failed: ${error.message}`);
    const { error: mErr } = await admin.from("verse_memberships").insert([
      { verse_id: TESTV, user_id: OWNER.userId, role: "owner", status: "active" },
      { verse_id: TESTV, user_id: MEMBER.userId, role: "member", status: "active" },
    ]);
    if (mErr) throw new Error(`seed memberships failed: ${mErr.message}`);
    ok("seed: isolated test verse + owner/member memberships created", true, `verse_id=${TESTV}`);
  }

  // ── 1. owner creates a members PRIVATE file resource (real upload) ──
  const membersRes = await resourceService.createResource(OWNER, { resource_type: "pdf", title: "R6 members handbook", visibility: "members" }, pdf("members.pdf"), supabase);
  ok("1. owner creates members private file", membersRes.ok && membersRes.resource?.storage?.accessMode === "private",
    membersRes.ok ? `mode=${membersRes.resource.storage.accessMode}, publicUrl=${membersRes.resource.storage.publicUrl}` : JSON.stringify(membersRes));
  if (!membersRes.ok) throw new Error("cannot continue: members create failed");
  const membersId = membersRes.resource.id;
  if (membersRes.resource.storage.bucket && membersRes.resource.storage.objectKey) objectsToRemove.push({ bucket: membersRes.resource.storage.bucket, key: membersRes.resource.storage.objectKey });

  // verify the stored row truly holds NO public url + private bucket
  {
    const row = await model.getResourceById({ resourceId: membersId, verseId: TESTV }, supabase);
    ok("1a. stored members row: private bucket + NULL public url", row && row.storage_access_mode === "private" && row.storage_public_url == null && /private/.test(row.storage_bucket || ""),
      `bucket=${row?.storage_bucket}, access_mode=${row?.storage_access_mode}, public_url=${row?.storage_public_url}`);
  }

  // ── 2. owner creates an owner_only PRIVATE file resource ──
  const ownerOnlyRes = await resourceService.createResource(OWNER, { resource_type: "pdf", title: "R6 owner-only draft", visibility: "owner_only" }, pdf("owner.pdf"), supabase);
  ok("2. owner creates owner_only private file", ownerOnlyRes.ok && ownerOnlyRes.resource?.storage?.accessMode === "private");
  const ownerOnlyId = ownerOnlyRes.ok ? ownerOnlyRes.resource.id : null;
  if (ownerOnlyRes.ok && ownerOnlyRes.resource.storage.objectKey) objectsToRemove.push({ bucket: ownerOnlyRes.resource.storage.bucket, key: ownerOnlyRes.resource.storage.objectKey });

  // ── 3. owner attaches the members resource to a channel ──
  const attached = await resourceService.attachResource(OWNER, membersId, { scope_type: "channel", scope_id: CHANNEL }, supabase);
  ok("3. owner attaches members resource to channel", attached.ok);
  if (ownerOnlyId) await resourceService.attachResource(OWNER, ownerOnlyId, { scope_type: "channel", scope_id: CHANNEL }, supabase);

  // ── 4. member sees the members resource (and NOT owner_only) on the channel shelf ──
  const memberShelf = await resourceService.listScopeResources(MEMBER, "channel", CHANNEL, supabase);
  const memberTitles = memberShelf.ok ? memberShelf.items.map((e) => e.resource.title) : [];
  ok("4. member sees ONLY the members resource on the channel shelf", memberShelf.ok && memberTitles.length === 1 && memberTitles[0] === "R6 members handbook", JSON.stringify(memberTitles));

  // ── 5. member opens the members file through a REAL signed URL ──
  const memberAccess = await resourceService.getResourceAccess(MEMBER, membersId, supabase);
  const signedUrlRaw = memberAccess.ok ? memberAccess.access.url : null;
  ok("5. member gets a private signed URL", memberAccess.ok && memberAccess.access.mode === "private" && !!signedUrlRaw && /\/sign\//.test(signedUrlRaw),
    memberAccess.ok ? `ttl=${memberAccess.access.expiresInSeconds}s, expiresAt=${memberAccess.access.expiresAt}` : JSON.stringify(memberAccess));
  if (signedUrlRaw) {
    const signedUrl = signedUrlRaw.startsWith("http") ? signedUrlRaw : new URL(signedUrlRaw, SUPABASE_URL).toString();
    const sStatus = await fetchStatus(signedUrl);
    ok("5a. the signed URL actually downloads the bytes (HTTP 200)", sStatus === 200, `GET sign → ${sStatus}`);
    // prove the equivalent PUBLIC url is blocked (bucket is private)
    const row = await model.getResourceById({ resourceId: membersId, verseId: TESTV }, supabase);
    const publicUrl = `${SUPABASE_URL}/storage/v1/object/public/${row.storage_bucket}/${row.storage_object_key}`;
    const pStatus = await fetchStatus(publicUrl);
    ok("5b. the equivalent PUBLIC url is BLOCKED (bytes are private)", typeof pStatus === "number" && pStatus >= 400, `GET public → ${pStatus}`);
  }

  // ── 6. member cannot open the owner_only file ──
  if (ownerOnlyId) {
    const denied = await resourceService.getResourceAccess(MEMBER, ownerOnlyId, supabase);
    ok("6. member DENIED the owner_only file (404, no signed url)", denied.ok === false && denied.httpStatus === 404 && !denied.access);
  }

  // ── 7. visitor (non-member) cannot open the members file ──
  const visitorDenied = await resourceService.getResourceAccess(VISITOR, membersId, supabase);
  ok("7. visitor DENIED the members file (404)", visitorDenied.ok === false && visitorDenied.httpStatus === 404);

  // ── 8. member reports the members resource (real report row + private-safe snapshot) ──
  const report = await moderationService.createReport({
    verseId: TESTV, reporterUserId: MEMBER.userId, reporterRole: "member",
    body: { target_type: "resource", message_id: membersId, reason: "r6-e2e-test",
      context: { link_id: attached.ok ? attached.link.id : null, scope_type: "channel", scope_id: CHANNEL, channel_id: 9001, surface: "channel_resource_shelf" } },
    db: supabase, auditRecorder: async () => ({ recorded: true }),
  });
  const snapClean = report.ok && report.snapshot && !/signed|private[_-]?url|secure/i.test(JSON.stringify(report.snapshot).replace(/"storage_access_mode":"private"/g, ""));
  ok("8. member reports resource; snapshot is private-safe (no url, accurate mode)",
    report.ok && report.snapshot?.storage?.storage_access_mode === "private" && report.snapshot?.storage?.storage_public_safe === false && snapClean,
    report.ok ? `report_id=${report.report.id}` : JSON.stringify(report));
  const reportId = report.ok ? report.report.id : null;

  // ── 9. owner/mod removes the resource through moderation ──
  if (reportId) {
    const removed = await moderationService.patchReport({
      verseId: TESTV, reportId, actorUserId: OWNER.userId, isOwner: true,
      body: { status: "resolved", resolution_action: "remove_target" },
      db: supabase, auditRecorder: async () => ({ recorded: true }),
    });
    ok("9. owner removes the resource via moderation", removed.ok && removed.resourceModeration?.newModerationStatus === "removed");
  }

  // ── 10. member no longer sees / can open the removed resource ──
  {
    const shelf = await resourceService.listScopeResources(MEMBER, "channel", CHANNEL, supabase);
    const access = await resourceService.getResourceAccess(MEMBER, membersId, supabase);
    ok("10. removed resource is hidden AND its signed access is denied to member",
      shelf.ok && shelf.items.every((e) => e.resource.id !== membersId) && access.ok === false && access.httpStatus === 404);
  }

  // ── 11. owner/mod restores the resource ──
  if (reportId) {
    const restored = await moderationService.patchReport({
      verseId: TESTV, reportId, actorUserId: OWNER.userId, isOwner: true,
      body: { resolution_action: "restore_target" },
      db: supabase, auditRecorder: async () => ({ recorded: true }),
    });
    ok("11. owner restores the resource via moderation", restored.ok && restored.resourceModeration?.newModerationStatus === "clean");
  }

  // ── 12. member sees / can open the restored resource again ──
  {
    const shelf = await resourceService.listScopeResources(MEMBER, "channel", CHANNEL, supabase);
    const access = await resourceService.getResourceAccess(MEMBER, membersId, supabase);
    ok("12. restored resource is visible AND a fresh signed URL is issued to member",
      shelf.ok && shelf.items.some((e) => e.resource.id === membersId) && access.ok && access.access.mode === "private");
  }

  // ── 13/14. channel cleanup removes the links, preserves the resource rows ──
  const cleanup = await resourceService.removeResourceLinksForScope({ verseId: TESTV, scopeType: "channel", scopeId: CHANNEL, actor: { userId: OWNER.userId }, reason: "channel_deleted", db: supabase });
  ok("13. channel cleanup removes the scope links", cleanup.ok && cleanup.removed >= 1, `removed=${cleanup.removed}`);
  {
    const stillThere = await model.getResourceById({ resourceId: membersId, verseId: TESTV }, supabase);
    ok("14. the resource ROW survives channel cleanup", !!stillThere);
  }

  // ── 15. signed URL is genuinely short-lived ──
  ok("15. signed URL TTL is short-lived (≤ 600s)", RESOURCE_SIGNED_URL_TTL_SECONDS <= 600, `ttl=${RESOURCE_SIGNED_URL_TTL_SECONDS}s`);
}

async function cleanup() {
  console.log("\n=== CLEANUP ===");
  // Belt-and-suspenders: also recover object keys straight from the DB rows, so
  // an upload that landed in a row but wasn't tracked still gets removed.
  try {
    const { data: rows } = await admin.from("verse_resources").select("storage_bucket, storage_object_key").eq("verse_id", TESTV);
    for (const r of rows || []) {
      if (r.storage_bucket && r.storage_object_key && !objectsToRemove.some((o) => o.key === r.storage_object_key)) {
        objectsToRemove.push({ bucket: r.storage_bucket, key: r.storage_object_key });
      }
    }
  } catch { /* best effort */ }
  // storage objects
  const byBucket = {};
  for (const o of objectsToRemove) (byBucket[o.bucket] ||= []).push(o.key);
  for (const [bucket, keys] of Object.entries(byBucket)) {
    const { error } = await admin.storage.from(bucket).remove(keys);
    console.log(`${error ? "❌" : "🧹"} storage ${bucket}: removed ${keys.length} object(s)${error ? ` — ${error.message}` : ""}`);
  }
  // db rows (FK-safe order), all scoped to the test verse_id
  const delTables = ["verse_moderation_actions", "verse_moderation_reports", "verse_owner_audit_events", "verse_resource_links", "verse_resources", "verse_memberships", "verses"];
  for (const t of delTables) {
    const { error } = await admin.from(t).delete().eq("verse_id", TESTV);
    console.log(`${error ? "❌" : "🧹"} ${t}: deleted where verse_id=${TESTV}${error ? ` — ${error.message}` : ""}`);
  }
  // residue verification
  console.log("\n=== RESIDUE CHECK (expect 0 everywhere) ===");
  let residue = 0;
  for (const t of delTables) {
    const { count, error } = await admin.from(t).select("*", { count: "exact", head: true }).eq("verse_id", TESTV);
    if (error) { console.log(`⚠ ${t}: could not verify (${error.message})`); continue; }
    if (count > 0) residue += count;
    console.log(`${count === 0 ? "✅" : "❌"} ${t}: ${count} row(s) for verse_id=${TESTV}`);
  }
  return residue;
}

let exitCode = 0;
try {
  await main();
} catch (err) {
  console.error(`\n❌ E2E aborted: ${err?.message || err}`);
  exitCode = 1;
} finally {
  let residue = -1;
  try { residue = await cleanup(); } catch (e) { console.error(`cleanup error: ${e?.message || e}`); }
  const failed = steps.filter((s) => !s.pass);
  console.log(`\n=== R6 LIVE E2E RESULT ===`);
  console.log(`steps: ${steps.length - failed.length}/${steps.length} passed`);
  if (failed.length) for (const f of failed) console.log(`   ❌ ${f.label}${f.detail ? ` — ${f.detail}` : ""}`);
  console.log(`cleanup residue: ${residue === 0 ? "NONE ✅" : residue > 0 ? `${residue} ROWS LEFT ❌` : "UNVERIFIED ⚠"}`);
  if (failed.length || residue !== 0) exitCode = 1;
  process.exit(exitCode);
}
