#!/usr/bin/env node
/**
 * CROSS-VERSE RESOURCE PACKS — XR-R1 + XR-R2 COMBINED LIVE E2E proof (self-cleaning).
 *
 * Exercises the official Resource Pack import layer end-to-end against the LIVE
 * production tables + private storage bucket, on ISOLATED throwaway verses owned
 * by the operator's own accounts (owner 28 / member 50). Marker: [xr-r2-file-packs].
 * EVERYTHING created is torn down in `finally` and a zero-residue check prints.
 *
 * Proves parking2 §15.1 (combined XR-R1 + XR-R2):
 *   import-run table works · manager lists packs · member cannot import · preview
 *   (generic + Open Hours) surfaces file/image/pdf asset metadata · import generic
 *   pack (text + owner_only FILE) · import Open Hours pack (PDF) · import Hearth
 *   pack (IMAGE) · imported rows + links are LOCAL · provenance stamped · duplicate
 *   blocked · library_only works · OH material on open_hours/main · Hearth material
 *   on hearth/main · channel.default unresolved warning proven · private file opens
 *   through getResourceAccess signed URL · owner_only file hidden from member ·
 *   imported file reports as target_type=resource · remove hides → restore shows ·
 *   cleanup removes all DB rows + copied storage objects · zero residue.
 *
 * The failure-path storage rollback is proven in resourcePackFileBackedContract.mjs
 * (forced mid-import failure) — it is NOT run live to avoid deliberately corrupting
 * a production import.
 *
 * Run: node scripts/probes/resourcePacksFileBackedLiveProof.mjs
 */
import { supabase } from "../../backend-logic/shared/db.js";
import * as resourceSvc from "../../backend-logic/verseArch/resources/verseResourceService.js";
import * as packSvc from "../../backend-logic/verseArch/resourcePacks/resourcePackService.js";
import * as cadence from "../../backend-logic/verseArch/openHoursCadence/cadenceService.js";
import * as cmodel from "../../backend-logic/verseArch/openHoursCadence/cadenceModel.js";
import * as moderation from "../../backend-logic/verseArch/services/verseModerationService.js";
import { deleteResourceObject } from "../../backend-logic/shared/resourceStorage.js";
import { insertVerseInstance } from "../../backend-logic/verseArch/verseModel.js";
import { extractRecipeIdentity, insertRecipeInstance } from "../../backend-logic/verseArch/services/recipeInstanceService.js";

const requireCjs = (await import("node:module")).createRequire(import.meta.url);
const { compileVersePayload } = requireCjs("../../backend-logic/verseArch/templateCompiler/index.cjs");

const MARK = "[xr-r2-file-packs]";
const OWNER = 28, MEMBER = 50;
let pass = 0, fail = 0;
const verses = []; // { verseId, slug, recipe }
const storageObjects = []; // { bucket, objectKey }

function check(label, cond, extra = "") {
  if (cond) { pass += 1; console.log(`PASS  ${label}${extra ? "  — " + extra : ""}`); }
  else { fail += 1; console.log(`FAIL  ${label}${extra ? "  — " + extra : ""}`); }
}

function collectStorage(result) {
  for (const res of (result?.createdResources || [])) {
    if (res?.storage?.objectKey && res.storage.bucket) storageObjects.push({ bucket: res.storage.bucket, objectKey: res.storage.objectKey });
  }
}

async function buildVerse(recipe) {
  const slug = `xrr2-${recipe.slice(0, 4)}-${Date.now().toString(36)}`;
  const cfg = { name: `XR-R2 ${recipe} ${Date.now().toString(36)}`, slug, tone: "intimate", privacy: "invite_only", archetype: "hybrid_club", recipe, hero: { type: "palette", value: "#9aa6f5" } };
  const compiled0 = compileVersePayload("aesthetic_club", cfg, {}).payload;
  const verse = await insertVerseInstance({ owner_user_id: OWNER, slug, template_key: "aesthetic_club", visibility: "invite_only", status: "active", builder_config: cfg, compiled_payload: compiled0, payload_version: 1, is_predefined: false, governance: {} });
  const verseId = verse.verse_id;
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId }).payload;
  await supabase.from("verses").update({ compiled_payload: compiled }).eq("verse_id", verseId);
  const identity = extractRecipeIdentity({ builderConfig: cfg, compiledPayload: compiled });
  const ri = await insertRecipeInstance({ verseId, identity, builderConfig: cfg, compiledPayload: compiled, createdBy: OWNER });

  async function seat(userId, role, name) {
    const { data: sa, error: saErr } = await supabase.from("verse_sub_accounts").insert({ user_id: userId, versetype: "aesthetic_club", verse_id: verseId, profiledata: { displayName: name, name }, acc_settings: {}, is_default: false, is_pinned: false }).select().single();
    if (saErr) throw saErr;
    const { error: memErr } = await supabase.from("verse_memberships").insert({ verse_id: verseId, user_id: userId, role, subaccount_id: sa.id, status: "active" });
    if (memErr) throw memErr;
    return sa.id;
  }
  const ownerSub = await seat(OWNER, "owner", "Operator");
  await seat(MEMBER, "member", "Test Member");

  let cadenceId = null;
  if (recipe === "open_hours") {
    const seeded = await cadence.seedCadencesForNewVerse({ verseId, recipeInstanceId: ri.id, compiledPayload: compiled, ownerSubaccountId: ownerSub, ownerUserId: OWNER });
    cadenceId = seeded.created?.[0] || (await cmodel.getActiveCadenceForVerse({ verseId }))?.id || null;
  }
  verses.push({ verseId, slug, recipe });
  return { verseId, cadenceId };
}

try {
  // ════════ Build an Open Hours verse + a Hearth verse ════════
  const oh = await buildVerse("open_hours");
  const hearth = await buildVerse("hearth");
  const OWNER_OH = { verseId: oh.verseId, userId: OWNER };
  const MEMBER_OH = { verseId: oh.verseId, userId: MEMBER };
  const OWNER_HE = { verseId: hearth.verseId, userId: OWNER };
  const MEMBER_HE = { verseId: hearth.verseId, userId: MEMBER };
  check("isolated Open Hours + Hearth verses built", oh.verseId != null && hearth.verseId != null && oh.cadenceId != null, `oh=${oh.verseId} hearth=${hearth.verseId}`);

  // 1. import-run table works (read history empty)
  const hist0 = await packSvc.listResourceImports(OWNER_OH);
  check("1. import-run ledger readable (empty history)", hist0.ok && Array.isArray(hist0.imports) && hist0.imports.length === 0);

  // 2. manager lists packs
  const list = await packSvc.listResourcePacks(OWNER_OH);
  check("2. manager lists official packs", list.ok && list.packs.length === 4);

  // 3. member cannot import
  const memberImport = await packSvc.importResourcePack(MEMBER_OH, "open-hours-host-kit", {});
  check("3. member CANNOT import (FORBIDDEN)", memberImport.ok === false && memberImport.code === "FORBIDDEN");

  // 4 + 5 + 6. preview generic + OH, with file/pdf asset metadata
  const pvGen = await packSvc.previewResourcePack(OWNER_OH, "verse-starter-kit", {});
  const genFile = pvGen.items.find((i) => i.resourceType === "file");
  check("4 + 6. preview generic pack surfaces a FILE item's asset metadata", pvGen.ok && pvGen.fileBackedCount === 1 && genFile?.assetPreview?.filename === "owner-onboarding-checklist.md" && genFile.assetPreview.available === true);
  const pvOh = await packSvc.previewResourcePack(OWNER_OH, "open-hours-host-kit", {});
  const ohPdf = pvOh.items.find((i) => i.resourceType === "pdf");
  check("5 + 6. preview Open Hours pack surfaces a PDF item's asset metadata", pvOh.ok && pvOh.fileBackedCount === 1 && ohPdf?.assetPreview?.mimeType === "application/pdf" && ohPdf.assetPreview.sizeBytes > 0 && pvOh.canImport === true);

  // 7. import generic pack (text + owner_only FILE) into the OH verse
  const impGen = await packSvc.importResourcePack(OWNER_OH, "verse-starter-kit", {});
  collectStorage(impGen);
  const genFileRes = impGen.createdResources.find((r) => r.resourceType === "file");
  check("7. import generic pack (text + owner_only FILE)", impGen.ok && !impGen.alreadyImported && genFileRes && genFileRes.visibility === "owner_only" && genFileRes.storage?.accessMode === "private", `files=${impGen.summary.fileBackedCount}`);

  // 8. import Open Hours pack (PDF) into the OH verse
  const impOh = await packSvc.importResourcePack(OWNER_OH, "open-hours-host-kit", {});
  collectStorage(impOh);
  const ohPdfRes = impOh.createdResources.find((r) => r.resourceType === "pdf");
  check("8. import Open Hours pack (PDF item)", impOh.ok && !impOh.alreadyImported && ohPdfRes && ohPdfRes.storage?.isPrivate === true && ohPdfRes.storage.publicUrl === null, `pdf=${ohPdfRes?.id}`);

  // 9. import Hearth pack (IMAGE) into the Hearth verse (default mode, compatible)
  const impHe = await packSvc.importResourcePack(OWNER_HE, "hearth-room-starter-kit", {});
  collectStorage(impHe);
  const heImgRes = impHe.createdResources.find((r) => r.resourceType === "image");
  check("9. import Hearth pack (IMAGE item)", impHe.ok && !impHe.alreadyImported && heImgRes && heImgRes.storage?.mimeType === "image/png", `img=${heImgRes?.id}`);

  // 10 + 11. imported rows + links are LOCAL
  const { data: ohRows } = await supabase.from("verse_resources").select("id, verse_id, resource_type").eq("verse_id", oh.verseId);
  const { data: ohLinks } = await supabase.from("verse_resource_links").select("id, verse_id, resource_id, scope_type").eq("verse_id", oh.verseId);
  check("10. imported resources are LOCAL verse_resources rows", Array.isArray(ohRows) && ohRows.length >= 1 && ohRows.every((r) => Number(r.verse_id) === Number(oh.verseId)), `rows=${ohRows?.length}`);
  check("11. imported links are LOCAL verse_resource_links rows", Array.isArray(ohLinks) && ohLinks.length >= 1 && ohLinks.every((l) => Number(l.verse_id) === Number(oh.verseId)), `links=${ohLinks?.length}`);

  // 12. provenance metadata stamped (PDF row)
  const { data: pdfRow } = await supabase.from("verse_resources").select("metadata").eq("id", ohPdfRes.id).single();
  const prov = pdfRow?.metadata?.provenance;
  check("12. provenance metadata stamped on the imported PDF", !!prov && prov.source_type === "resource_pack" && prov.source_pack_slug === "open-hours-host-kit" && prov.source_asset_type === "repo_asset" && !!prov.import_run_id && pdfRow.metadata.asset?.mimeType === "application/pdf");

  // 13. duplicate completed import blocked (no second copy)
  const dup = await packSvc.importResourcePack(OWNER_OH, "open-hours-host-kit", {});
  check("13. duplicate completed import blocked (alreadyImported)", dup.ok && dup.alreadyImported === true);

  // 14 + 17. channel-hub pack: incompatible in default → preview proves channel.default unresolved; library_only imports the FILE into the Library
  const pvCh = await packSvc.previewResourcePack(OWNER_OH, "channel-hub-starter-kit", { mode: "default" });
  check("17. channel.default placement unresolved warning is proven (preview)", pvCh.ok && pvCh.compatible === false && pvCh.unresolvedPlacements.some((p) => p.intent === "channel.default"));
  const impCh = await packSvc.importResourcePack(OWNER_OH, "channel-hub-starter-kit", { mode: "library_only" });
  collectStorage(impCh);
  const chFile = impCh.createdResources.find((r) => r.resourceType === "file");
  check("14. library_only import works for a file-backed (channel-hub) pack", impCh.ok && chFile && impCh.createdLinks.every((l) => l.scopeType === "verse"));

  // 15. OH imported material appears on open_hours/main shelf (member)
  const ohShelf = await resourceSvc.listOpenHoursResources(MEMBER_OH);
  check("15. Open Hours PDF appears on the open_hours/main shelf (member)", ohShelf.ok && ohShelf.items.some((e) => String(e.resource.id) === String(ohPdfRes.id)));

  // 16. Hearth imported material appears on hearth/main shelf (member)
  const heShelf = await resourceSvc.listHearthResources(MEMBER_HE);
  check("16. Hearth IMAGE appears on the hearth/main shelf (member)", heShelf.ok && heShelf.items.some((e) => String(e.resource.id) === String(heImgRes.id)));

  // 18. private/member imported file opens through getResourceAccess signed URL
  const access = await resourceSvc.getResourceAccess(MEMBER_OH, ohPdfRes.id);
  check("18. private imported PDF opens through a signed URL (member)", access.ok && access.access?.mode === "private" && typeof access.access.url === "string" && access.access.url.length > 0);

  // 19. owner_only imported file hidden from member
  const memberLib = await resourceSvc.listResources(MEMBER_OH, {});
  const ownerLib = await resourceSvc.listResources(OWNER_OH, {});
  const hiddenFromMember = !memberLib.resources.some((r) => String(r.id) === String(genFileRes.id));
  const visibleToOwner = ownerLib.resources.some((r) => String(r.id) === String(genFileRes.id));
  const memberDenied = (await resourceSvc.getResourceAccess(MEMBER_OH, genFileRes.id)).ok === false;
  check("19. owner_only imported FILE hidden from member, visible to owner, access denied", hiddenFromMember && visibleToOwner && memberDenied);

  // 20. imported file resource reports as target_type=resource
  const rep = await moderation.createReport({ verseId: oh.verseId, reporterUserId: MEMBER, reporterRole: "member", body: { target_type: "resource", message_id: ohPdfRes.id, reason: "spam", context: { surface: "open_hours_resources", scope_type: "open_hours", scope_id: "main", recipe_key: "open_hours" } } });
  check("20. imported PDF reports as target_type=resource", rep && rep.ok !== false);

  // 21 + 22. remove hides → restore shows (member OH shelf)
  await resourceSvc.moderateResource({ verseId: oh.verseId, resourceId: ohPdfRes.id, moderationStatus: "removed", actor: { userId: OWNER } });
  const afterRemove = await resourceSvc.listOpenHoursResources(MEMBER_OH);
  check("21. remove hides the imported PDF from the member", !afterRemove.items.some((e) => String(e.resource.id) === String(ohPdfRes.id)));
  await resourceSvc.moderateResource({ verseId: oh.verseId, resourceId: ohPdfRes.id, moderationStatus: "clean", actor: { userId: OWNER } });
  const afterRestore = await resourceSvc.listOpenHoursResources(MEMBER_OH);
  check("22. restore shows the imported PDF again", afterRestore.items.some((e) => String(e.resource.id) === String(ohPdfRes.id)));

  // 23. (failure-path rollback) — proven in resourcePackFileBackedContract.mjs, not run live.
  console.log("23. failure-path storage rollback — covered in contract (not run live by design)");

  console.log(`\nstorage objects copied this run: ${storageObjects.length}`);
} catch (e) {
  fail += 1;
  console.log("FAIL  probe threw:", e.message);
  console.error(e);
} finally {
  // ── Guaranteed teardown (children first), then a zero-residue check ─────────
  console.log("\n── Teardown ──");
  for (const obj of storageObjects) {
    try { await deleteResourceObject({ bucket: obj.bucket, objectKey: obj.objectKey }); } catch (e) { console.log("cleanup storage:", e.message); }
  }
  const residueTotals = {};
  for (const { verseId: vid } of verses) {
    if (vid == null) continue;
    try { await supabase.from("verse_moderation_reports").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup reports:", e.message); }
    try { await supabase.from("verse_resource_links").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup links:", e.message); }
    try { await supabase.from("verse_resources").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup resources:", e.message); }
    try { await supabase.from("verse_resource_import_runs").delete().eq("target_verse_id", vid); } catch (e) { console.log("cleanup import_runs:", e.message); }
    try { await supabase.from("verse_prompt_responses").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup responses:", e.message); }
    try { await supabase.from("verse_prompts").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup prompts:", e.message); }
    try { await supabase.from("verse_cadence_runs").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup cadence_runs:", e.message); }
    try { await supabase.from("verse_cadences").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup cadences:", e.message); }
    try { await supabase.from("verse_memberships").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup memberships:", e.message); }
    try { await supabase.from("verse_sub_accounts").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup subaccounts:", e.message); }
    try { await supabase.from("verse_recipe_instances").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup recipe_instances:", e.message); }
    try { await supabase.from("verses").delete().eq("verse_id", vid); } catch (e) { console.log("cleanup verse:", e.message); }

    for (const [t, col] of [["verse_resources", "verse_id"], ["verse_resource_links", "verse_id"], ["verse_resource_import_runs", "target_verse_id"], ["verse_moderation_reports", "verse_id"], ["verse_cadences", "verse_id"], ["verse_memberships", "verse_id"], ["verse_sub_accounts", "verse_id"], ["verse_recipe_instances", "verse_id"], ["verses", "verse_id"]]) {
      try { const { count } = await supabase.from(t).select("*", { count: "exact", head: true }).eq(col, vid); residueTotals[t] = (residueTotals[t] || 0) + (count || 0); } catch { residueTotals[t] = "?"; }
    }
  }

  // Independent storage-residue check: every copied object must be gone.
  let storageResidue = 0;
  for (const obj of storageObjects) {
    try {
      const { data } = await supabase.storage.from(obj.bucket).createSignedUrl(obj.objectKey, 30);
      if (data?.signedUrl) storageResidue += 1; // object still exists
    } catch { /* gone — good */ }
  }

  const dbClean = Object.values(residueTotals).every((c) => c === 0);
  console.log("db residue:", JSON.stringify(residueTotals));
  console.log("storage residue (objects still present):", storageResidue);
  check("ZERO DB RESIDUE after teardown", dbClean);
  check("ZERO STORAGE RESIDUE after teardown", storageResidue === 0);

  console.log("\n── Created verses (marker " + MARK + ") ──");
  console.log(JSON.stringify(verses, null, 2));
  console.log(`\nPASS=${pass} FAIL=${fail}`);
  console.log(fail === 0 ? "LIVE_PROOF=PASS" : "LIVE_PROOF=FAIL");
  process.exit(fail === 0 ? 0 : 1);
}
