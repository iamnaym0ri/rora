#!/usr/bin/env node
/**
 * HYBRID CLUB RESOURCE ADAPTERS — HC-R2 LIVE E2E proof (self-cleaning).
 *
 * Exercises the Open Hours + Hearth resource adapters end-to-end against the
 * LIVE production tables + private storage bucket, on an ISOLATED throwaway
 * Open Hours verse owned by the operator's own accounts (owner 28 / member 50).
 * Marker: [hc-r2-resource-adapters]. EVERYTHING created is torn down in the
 * `finally` block and a zero-residue check is printed at the end.
 *
 * Proves brief §13 steps 1–19: owner creates a PRIVATE file resource, attaches
 * to open_hours/main, member sees it + opens it through signed access + reports
 * it, owner removes → member can't see → owner restores → member sees; the same
 * for hearth/main; the cadence scope (valid attach + member sees, foreign
 * cadence rejected, cleanup removes the link while the resource row remains); and
 * the Channel Hub read path still works.
 *
 * Run: node scripts/probes/hybridClubResourceAdaptersLiveProof.mjs
 */
import { supabase } from "../../backend-logic/shared/db.js";
import * as resourceSvc from "../../backend-logic/verseArch/resources/verseResourceService.js";
import * as resourceModel from "../../backend-logic/verseArch/resources/verseResourceModel.js";
import * as cadence from "../../backend-logic/verseArch/openHoursCadence/cadenceService.js";
import * as cmodel from "../../backend-logic/verseArch/openHoursCadence/cadenceModel.js";
import * as moderation from "../../backend-logic/verseArch/services/verseModerationService.js";
import { deleteResourceObject } from "../../backend-logic/shared/resourceStorage.js";
import { insertVerseInstance } from "../../backend-logic/verseArch/verseModel.js";
import { extractRecipeIdentity, insertRecipeInstance } from "../../backend-logic/verseArch/services/recipeInstanceService.js";

const requireCjs = (await import("node:module")).createRequire(import.meta.url);
const { compileVersePayload } = requireCjs("../../backend-logic/verseArch/templateCompiler/index.cjs");

const MARK = "[hc-r2-resource-adapters]";
const OWNER = 28, MEMBER = 50;
const FAKE_CADENCE = "00000000-0000-4000-8000-000000000000";
let pass = 0, fail = 0;
const created = { verseId: null, slug: null, recipeInstanceId: null, subaccounts: [], cadenceId: null, resourceIds: [], storageObjects: [] };

function check(label, cond, extra = "") {
  if (cond) { pass += 1; console.log(`PASS  ${label}${extra ? "  — " + extra : ""}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra ? "  — " + extra : ""}`); }
}

// A minimal valid PDF byte buffer (so the private bucket gets a real object).
function pdfFile(name) {
  const bytes = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n", "utf8");
  return { buffer: bytes, mimetype: "application/pdf", size: bytes.length, originalname: name };
}

async function createPrivateResource(title, name) {
  const r = await resourceSvc.createResource({ verseId: created.verseId, userId: OWNER }, { resource_type: "pdf", title: `${MARK} ${title}`, visibility: "members" }, pdfFile(name));
  if (r.ok && r.resource) {
    created.resourceIds.push(r.resource.id);
    if (r.resource.storage?.objectKey) created.storageObjects.push({ bucket: r.resource.storage.bucket, objectKey: r.resource.storage.objectKey });
  }
  return r;
}

function memberSees(list, resourceId) {
  return list.ok && Array.isArray(list.items) && list.items.some((e) => String(e.resource.id) === String(resourceId));
}

try {
  // ── Build an isolated Open Hours verse + seat owner/member ──────────────────
  const slug = `hcr2-${Date.now().toString(36)}`;
  const cfg = { name: `HC-R2 Resource Proof ${Date.now().toString(36)}`, slug, tone: "intimate", privacy: "invite_only", archetype: "hybrid_club", recipe: "open_hours", hero: { type: "palette", value: "#9aa6f5" } };
  const compiled0 = compileVersePayload("aesthetic_club", cfg, {}).payload;
  const verse = await insertVerseInstance({ owner_user_id: OWNER, slug, template_key: "aesthetic_club", visibility: "invite_only", status: "active", builder_config: cfg, compiled_payload: compiled0, payload_version: 1, is_predefined: false, governance: {} });
  created.verseId = verse.verse_id; created.slug = slug;
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId: created.verseId }).payload;
  await supabase.from("verses").update({ compiled_payload: compiled }).eq("verse_id", created.verseId);
  const identity = extractRecipeIdentity({ builderConfig: cfg, compiledPayload: compiled });
  const ri = await insertRecipeInstance({ verseId: created.verseId, identity, builderConfig: cfg, compiledPayload: compiled, createdBy: OWNER });
  created.recipeInstanceId = ri?.id || null;

  async function seat(userId, role, name) {
    const { data: sa, error: saErr } = await supabase.from("verse_sub_accounts").insert({ user_id: userId, versetype: "aesthetic_club", verse_id: created.verseId, profiledata: { displayName: name, name }, acc_settings: {}, is_default: false, is_pinned: false }).select().single();
    if (saErr) throw saErr;
    const { error: memErr } = await supabase.from("verse_memberships").insert({ verse_id: created.verseId, user_id: userId, role, subaccount_id: sa.id, status: "active" });
    if (memErr) throw memErr;
    created.subaccounts.push(sa.id);
    return sa.id;
  }
  const ownerSub = await seat(OWNER, "owner", "Operator");
  await seat(MEMBER, "member", "Test Member");
  check("isolated Open Hours verse + owner/member seated", created.verseId != null && created.subaccounts.length === 2, `verseId=${created.verseId}`);

  // Seed a real cadence (for the open_hours_cadence scope).
  const seeded = await cadence.seedCadencesForNewVerse({ verseId: created.verseId, recipeInstanceId: ri.id, compiledPayload: compiled, ownerSubaccountId: ownerSub, ownerUserId: OWNER });
  created.cadenceId = seeded.created?.[0] || (await cmodel.getActiveCadenceForVerse({ verseId: created.verseId }))?.id || null;
  check("active cadence seeded", created.cadenceId != null, `cadence=${created.cadenceId}`);

  // ════════ OPEN HOURS — global materials (steps 1–9) ════════
  const ohRes = await createPrivateResource("OH handbook", "oh-handbook.pdf");
  check("1. owner creates a PRIVATE file resource", ohRes.ok && ohRes.resource?.storage?.isPrivate === true && ohRes.resource.storage.publicUrl === null, `id=${ohRes.resource?.id}`);
  const ohAttach = await resourceSvc.attachResource({ verseId: created.verseId, userId: OWNER }, ohRes.resource.id, { scope_type: "open_hours", scope_id: "main" });
  check("2. owner attaches it to Open Hours main", ohAttach.ok && ohAttach.link?.scopeType === "open_hours" && ohAttach.link.scopeId === "main");
  check("3. member sees the Open Hours resource", memberSees(await resourceSvc.listOpenHoursResources({ verseId: created.verseId, userId: MEMBER }), ohRes.resource.id));
  const ohAccess = await resourceSvc.getResourceAccess({ verseId: created.verseId, userId: MEMBER }, ohRes.resource.id);
  check("4. member opens it through signed access (private mode + url)", ohAccess.ok && ohAccess.access?.mode === "private" && typeof ohAccess.access.url === "string" && ohAccess.access.url.length > 0);
  const ohReport = await moderation.createReport({ verseId: created.verseId, reporterUserId: MEMBER, reporterRole: "member", body: { target_type: "resource", message_id: ohRes.resource.id, reason: "spam", context: { surface: "open_hours_resources", scope_type: "open_hours", scope_id: "main", link_id: ohAttach.link.id, recipe_key: "open_hours" } } });
  check("5. member reports the Open Hours resource (target_type resource)", ohReport && ohReport.ok !== false);
  await resourceSvc.moderateResource({ verseId: created.verseId, resourceId: ohRes.resource.id, moderationStatus: "removed", actor: { userId: OWNER } });
  check("6+7. owner removes it → member no longer sees it", !memberSees(await resourceSvc.listOpenHoursResources({ verseId: created.verseId, userId: MEMBER }), ohRes.resource.id));
  await resourceSvc.moderateResource({ verseId: created.verseId, resourceId: ohRes.resource.id, moderationStatus: "clean", actor: { userId: OWNER } });
  check("8+9. owner restores it → member sees it again", memberSees(await resourceSvc.listOpenHoursResources({ verseId: created.verseId, userId: MEMBER }), ohRes.resource.id));

  // ════════ HEARTH — room materials (steps 10–17) ════════
  const hRes = await createPrivateResource("Hearth refs", "hearth-refs.pdf");
  const hAttach = await resourceSvc.attachResource({ verseId: created.verseId, userId: OWNER }, hRes.resource.id, { scope_type: "hearth", scope_id: "main" });
  check("10. owner attaches a resource to Hearth main", hAttach.ok && hAttach.link?.scopeType === "hearth");
  check("11. member sees the Hearth resource", memberSees(await resourceSvc.listHearthResources({ verseId: created.verseId, userId: MEMBER }), hRes.resource.id));
  const hAccess = await resourceSvc.getResourceAccess({ verseId: created.verseId, userId: MEMBER }, hRes.resource.id);
  check("12. member opens it through signed access", hAccess.ok && hAccess.access?.mode === "private" && hAccess.access.url);
  const hReport = await moderation.createReport({ verseId: created.verseId, reporterUserId: MEMBER, reporterRole: "member", body: { target_type: "resource", message_id: hRes.resource.id, reason: "spam", context: { surface: "hearth_resources", scope_type: "hearth", scope_id: "main", link_id: hAttach.link.id, recipe_key: "hearth" } } });
  check("13. member reports the Hearth resource", hReport && hReport.ok !== false);
  await resourceSvc.moderateResource({ verseId: created.verseId, resourceId: hRes.resource.id, moderationStatus: "removed", actor: { userId: OWNER } });
  check("14+15. owner removes it → member no longer sees it", !memberSees(await resourceSvc.listHearthResources({ verseId: created.verseId, userId: MEMBER }), hRes.resource.id));
  await resourceSvc.moderateResource({ verseId: created.verseId, resourceId: hRes.resource.id, moderationStatus: "clean", actor: { userId: OWNER } });
  check("16+17. owner restores it → member sees it again", memberSees(await resourceSvc.listHearthResources({ verseId: created.verseId, userId: MEMBER }), hRes.resource.id));

  // ════════ OPEN HOURS CADENCE scope (step 18) ════════
  const cRes = await createPrivateResource("Cadence sheet", "cadence-sheet.pdf");
  const cAttach = await resourceSvc.attachOpenHoursCadenceResource({ verseId: created.verseId, userId: OWNER }, cRes.resource.id, created.cadenceId, {});
  check("18a. owner attaches to the valid cadence", cAttach.ok && cAttach.link?.scopeType === "open_hours_cadence" && String(cAttach.link.scopeId) === String(created.cadenceId));
  check("18b. member sees the cadence resource", memberSees(await resourceSvc.listOpenHoursCadenceResources({ verseId: created.verseId, userId: MEMBER }, created.cadenceId), cRes.resource.id));
  const badAttach = await resourceSvc.attachOpenHoursCadenceResource({ verseId: created.verseId, userId: OWNER }, cRes.resource.id, FAKE_CADENCE, {});
  check("18c. attach to an INVALID cadence is rejected (CADENCE_NOT_FOUND)", badAttach.ok === false && badAttach.code === "CADENCE_NOT_FOUND");
  const badList = await resourceSvc.listOpenHoursCadenceResources({ verseId: created.verseId, userId: MEMBER }, FAKE_CADENCE);
  check("18c. list for an INVALID cadence fails closed", badList.ok === false && badList.code === "CADENCE_NOT_FOUND");
  const cleanup = await resourceSvc.removeOpenHoursCadenceResourceLinks({ verseId: created.verseId, cadenceId: created.cadenceId });
  check("18d. cadence cleanup removes the link", cleanup.ok && cleanup.removed >= 1, `removed=${cleanup.removed}`);
  const rowStillThere = await resourceSvc.getResource({ verseId: created.verseId, userId: OWNER }, cRes.resource.id);
  check("18e. the resource ROW remains after cleanup", rowStillThere.ok === true);
  check("18e. the cadence shelf is now empty", (await resourceSvc.listOpenHoursCadenceResources({ verseId: created.verseId, userId: OWNER }, created.cadenceId)).items.length === 0);

  // ════════ CHANNEL HUB regression (step 19) ════════
  const chAttach = await resourceSvc.attachResource({ verseId: created.verseId, userId: OWNER }, ohRes.resource.id, { scope_type: "channel", scope_id: "regression-1" });
  check("19. Channel Hub read path still works (attach + scope read)", chAttach.ok && memberSees(await resourceSvc.listScopeResources({ verseId: created.verseId, userId: MEMBER }, "channel", "regression-1"), ohRes.resource.id));

  // ════════ Report integrity: target is `resource`, never `resource_link` ════
  const { data: reportRows } = await supabase.from("verse_moderation_reports").select("id, target_type, message_id").eq("verse_id", created.verseId);
  const allResource = (reportRows || []).length >= 2 && (reportRows || []).every((r) => r.target_type === "resource");
  const noLinkTarget = (reportRows || []).every((r) => r.target_type !== "resource_link");
  check("reports use target_type=resource and NEVER resource_link", allResource && noLinkTarget, `rows=${reportRows?.length}`);

  // ════════ owner_only is hidden from members (defense-in-depth) ════════
  const ooRes = await resourceSvc.createResource({ verseId: created.verseId, userId: OWNER }, { resource_type: "link", title: `${MARK} owner secret`, url: "https://x.test", visibility: "owner_only" }, null);
  if (ooRes.ok) created.resourceIds.push(ooRes.resource.id);
  await resourceSvc.attachResource({ verseId: created.verseId, userId: OWNER }, ooRes.resource.id, { scope_type: "hearth", scope_id: "main" });
  check("member CANNOT see an owner_only resource", !memberSees(await resourceSvc.listHearthResources({ verseId: created.verseId, userId: MEMBER }), ooRes.resource.id));

} catch (e) {
  fail += 1;
  console.log("FAIL  probe threw:", e.message);
  console.error(e);
} finally {
  // ── Guaranteed teardown (children first), then a zero-residue check ─────────
  console.log("\n── Teardown ──");
  const vid = created.verseId;
  if (vid != null) {
    try { await supabase.from("verse_moderation_reports").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup reports:", e.message); }
    try { await supabase.from("verse_resource_links").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup links:", e.message); }
    try { await supabase.from("verse_resources").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup resources:", e.message); }
    for (const obj of created.storageObjects) {
      try { await deleteResourceObject({ bucket: obj.bucket, objectKey: obj.objectKey }); } catch (e) { console.log("cleanup storage:", e.message); }
    }
    try { await supabase.from("verse_prompt_responses").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup responses:", e.message); }
    try { await supabase.from("verse_prompts").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup prompts:", e.message); }
    try { await supabase.from("verse_cadence_runs").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup runs:", e.message); }
    try { await supabase.from("verse_cadences").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup cadences:", e.message); }
    try { await supabase.from("verse_memberships").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup memberships:", e.message); }
    try { await supabase.from("verse_sub_accounts").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup subaccounts:", e.message); }
    try { await supabase.from("verse_recipe_instances").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup recipe_instances:", e.message); }
    try { await supabase.from("verses").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup verse:", e.message); }

    // Zero-residue verification.
    const residue = {};
    for (const [t, col] of [["verse_resources", "verse_id"], ["verse_resource_links", "verse_id"], ["verse_moderation_reports", "verse_id"], ["verse_cadences", "verse_id"], ["verse_prompts", "verse_id"], ["verse_memberships", "verse_id"], ["verse_sub_accounts", "verse_id"], ["verse_recipe_instances", "verse_id"], ["verses", "verse_id"]]) {
      try { const { count } = await supabase.from(t).select("*", { count: "exact", head: true }).eq(col, vid); residue[t] = count || 0; } catch { residue[t] = "?"; }
    }
    const clean = Object.values(residue).every((c) => c === 0);
    console.log("residue:", JSON.stringify(residue));
    check("ZERO RESIDUE after teardown", clean);
  }

  console.log("\n── Created (marker " + MARK + ") ──");
  console.log(JSON.stringify(created, null, 2));
  console.log(`\nPASS=${pass} FAIL=${fail}`);
  console.log(fail === 0 ? "LIVE_PROOF=PASS" : "LIVE_PROOF=FAIL");
  process.exit(fail === 0 ? 0 : 1);
}
