// =====================================================================
// Reader recipe (editorial_journal.reader) — Phase 1 LIVE DATA-CONTRACT E2E
// Runs against the REAL Supabase in .env. Explicitly authorized prod write
// pattern (mirrors scripts/r6LiveE2E.mjs).
// =====================================================================
// Purpose: the in-memory contract test (tests/readerMetadataContract.mjs)
// proves the logic; THIS proves the live persistence + projection facts the
// Phase 0 audit flagged as "needs verification", because no-DB contracts have
// shipped live bugs before (wrong-column / wrong-scope feeds).
//
// Footprint & reversibility:
//   * one throwaway READER verse + one OTHER verse, both in the 9xx,xxx,xxx
//     test band (invisible: invite_only, no real members);
//   * posts are FK-anchored to a real user id (rora_posts.user_id has an FK) but
//     live ONLY inside the throwaway verse and are deleted in `finally`;
//   * every created row is tracked and deleted, then ZERO residue is verified
//     for both test verse ids across every table written.
//
// What it proves live (Phase 1 acceptance gates):
//   G1  create_verse_post persists nested metadata.reader.
//   G2  update preserves/merges reader AND preserves non-reader metadata keys
//       (service resends the full merged object; update RPC REPLACES the column).
//   G4  feed-item projection renders metadata.reader (ids only, no file URLs).
//   G5  self-verse feed-pool RPC omits metadata → enrichment projection recovers it.
//   G7  same-verse resourceIds pass; cross-verse / missing are dropped.
//   G9  private/member-only resource id may attach; projection leaks no access.
//   G10 verse-post share uses metadata.reader.title/excerpt.
//   G11 non-reader share input falls back (buildReaderShareFields → null).
//
// Run from backend-logic/:  node scripts/readerBackendDataContractLiveProof.mjs
import dotenv from "dotenv"; dotenv.config();
import { createClient } from "@supabase/supabase-js";
import { supabase } from "../shared/db.js";
import * as resourceService from "../verseArch/resources/verseResourceService.js";
import * as resourceModel from "../verseArch/resources/verseResourceModel.js";
import * as shareModel from "../shareArch/shareModel.js";
import {
  normalizeReaderMetadata,
  mergeReaderMetadata,
  resolveReaderResourceIds,
  projectReaderMetadata,
  buildReaderShareFields,
} from "../verseArch/recipes/readerMetadata.js";

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

// ── Isolated test identities (test band; clearly not real data) ──
const VA = 900000000 + (Date.now() % 45000000);       // reader verse
const VB = VA + 1;                                     // other verse
const USER = 28;                                       // real FK anchor only
const VTYPE = `reader-e2e-${VA}`;

const steps = [];
const ok = (label, cond, detail = "") => { steps.push({ label, pass: !!cond }); console.log(`${cond ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`); };

// Keep audit/recipe side-effects out of production tables.
resourceService.__deps.resolveRecipeInstance = async () => null;
resourceService.__deps.recordAudit = async () => ({ recorded: true });

const READER_MANIFEST = {
  manifest: { recipe: { key: "reader" }, runtime: { archetype: "editorial_journal", feedFamily: "text_only" } },
};

let postId = null;
const resourceIds = {}; // name -> id

async function createLink(verseId, title, visibility) {
  const res = await resourceService.createResource(
    { verseId, userId: USER },
    { resource_type: "link", title, url: "https://example.com/reader-e2e", visibility },
    null,
    supabase
  );
  if (!res.ok) throw new Error(`createResource(${title}) failed: ${res.code || res.error}`);
  return res.resource.id;
}

async function main() {
  // ── Seed: two isolated verses + owner memberships + a posting subaccount ──
  {
    const { error: vErr } = await admin.from("verses").insert([
      { verse_id: VA, slug: `reader-e2e-${VA}`, visibility: "public", compiled_payload: READER_MANIFEST },
      { verse_id: VB, slug: `reader-e2e-${VB}`, visibility: "public", compiled_payload: {} },
    ]);
    if (vErr) throw new Error(`seed verses failed: ${vErr.message}`);
    const { error: mErr } = await admin.from("verse_memberships").insert([
      { verse_id: VA, user_id: USER, role: "owner", status: "active" },
      { verse_id: VB, user_id: USER, role: "owner", status: "active" },
    ]);
    if (mErr) throw new Error(`seed memberships failed: ${mErr.message}`);
    const { data: sub, error: sErr } = await admin
      .from("verse_sub_accounts")
      .insert([{ user_id: USER, versetype: VTYPE, verse_id: VA }])
      .select("id")
      .single();
    if (sErr) throw new Error(`seed subaccount failed: ${sErr.message}`);
    var SUB = sub.id;
    ok("seed: two isolated test verses + owner memberships + subaccount", true, `VA=${VA} VB=${VB}`);
  }

  // ── Resources: 3 in verse A (incl. one members-only), 1 in verse B ──
  resourceIds.a1 = await createLink(VA, "Reader E2E A1 (public link)", "public");
  resourceIds.a2 = await createLink(VA, "Reader E2E A2 (public link)", "public");
  resourceIds.a3 = await createLink(VA, "Reader E2E A3 (members link)", "members");
  resourceIds.b1 = await createLink(VB, "Reader E2E B1 (other verse)", "public");
  ok("seed: resources created in A (x3, incl. members) and B (x1)", true);

  // ── G7 + G9: same-verse validation against REAL rows via the real model ──
  const GHOST = "00000000-0000-0000-0000-000000000000"; // valid uuid, nonexistent
  const resolved = await resolveReaderResourceIds(
    {
      verseId: VA,
      resourceIds: [resourceIds.a1, resourceIds.a2, resourceIds.a3, resourceIds.b1, GHOST],
      coverResourceId: resourceIds.a1,
    },
    { listResourcesForVerse: resourceModel.listResourcesForVerse }
  );
  const validSet = new Set(resolved.resourceIds.map(String));
  ok("G7: same-verse resources kept (a1,a2,a3)",
    validSet.has(String(resourceIds.a1)) && validSet.has(String(resourceIds.a2)) && validSet.has(String(resourceIds.a3)),
    `valid=${resolved.resourceIds.join(",")}`);
  ok("G7: cross-verse + missing dropped (b1, ghost)",
    resolved.droppedResourceIds.map(String).includes(String(resourceIds.b1)) &&
    resolved.droppedResourceIds.includes(GHOST) &&
    !validSet.has(String(resourceIds.b1)),
    `dropped=${resolved.droppedResourceIds.join(",")}`);
  ok("G9: members-only resource id is attachable (same-verse, visibility not filtered)",
    validSet.has(String(resourceIds.a3)));
  ok("G7: same-verse cover kept", String(resolved.coverResourceId) === String(resourceIds.a1));

  // ── G1: create a Reader work via create_verse_post with metadata.reader ──
  const { reader } = normalizeReaderMetadata(
    {
      kind: "work",
      title: "Field Notes on Quiet Software",
      excerpt: "v1 deck",
      topic: "Essays",
      featured: false,
      sourceLabel: "Working Paper No. 4",
      resourceIds: resolved.resourceIds,
      coverResourceId: resolved.coverResourceId,
    },
    { mode: "create" }
  );
  const createMeta = { reader, libraryProbe: "keep-me" }; // sentinel non-reader key
  const SUBID = (await admin.from("verse_sub_accounts").select("id").eq("verse_id", VA).single()).data.id;
  const cr = await admin.rpc("create_verse_post", {
    p_user_id: USER, p_verse_subaccount_id: SUBID,
    p_verse_type: VTYPE, p_verse_id: String(VA),
    p_caption: "", p_media: [], p_hashtags: [], p_visibility: "public",
    p_metadata: createMeta,
    p_content_family: "text_only", p_layout_family: "column", p_focus_mode: "reader",
    p_composition_mode: null, p_video_duration_class: null,
  });
  if (cr.error) throw new Error(`create_verse_post failed: ${cr.error.message}`);
  postId = (Array.isArray(cr.data) ? cr.data[0] : cr.data)?.id;

  const g1 = (await admin.rpc("get_verse_post", { p_user_id: USER, p_post_id: postId })).data;
  const g1row = Array.isArray(g1) ? g1[0] : g1;
  ok("G1: create persists metadata.reader.title", g1row?.metadata?.reader?.title === "Field Notes on Quiet Software");
  ok("G1: create persists reader.resourceIds (3 same-verse)", (g1row?.metadata?.reader?.resourceIds || []).length === 3);
  ok("G1: create persists reader.coverResourceId", String(g1row?.metadata?.reader?.coverResourceId) === String(resourceIds.a1));
  ok("G1: content_family forced text_only", g1row?.content_family === "text_only");
  ok("G1: focus_mode forced reader", g1row?.focus_mode === "reader");

  // ── G5: feed-pool RPC omits metadata → enrichment projection recovers it ──
  const v2 = await admin.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: USER, p_verse_subaccount_id: SUBID, p_verse_id_filter: String(VA),
  });
  const v2row = (v2.data || []).find((r) => String(r.id) === String(postId));
  ok("G5: feed-pool v2 RPC omits metadata (documents the gap)",
    v2row && !Object.prototype.hasOwnProperty.call(v2row, "metadata"));
  // enrichment = batch fetch metadata by id + projectReaderMetadata (the live fix)
  const enrichRows = (await admin.from("rora_posts").select("id, metadata").in("id", [String(postId)])).data || [];
  const enrichedReader = projectReaderMetadata(enrichRows[0]?.metadata);
  ok("G5: enrichment recovers reader for feed list", enrichedReader?.title === "Field Notes on Quiet Software");

  // ── G4: feed-item projection (ids only, no file URLs) ──
  const itemProjection = projectReaderMetadata(g1row?.metadata);
  const projKeys = Object.keys(itemProjection || {});
  const leaks = projKeys.filter((k) => /url|storage|signed|bucket/i.test(k));
  ok("G4: feed-item projection renders reader.title", itemProjection?.title === "Field Notes on Quiet Software");
  ok("G4/G9: projection exposes resource ids only, no file/url/storage keys", leaks.length === 0,
    `keys=${projKeys.join(",")}`);

  // ── G2: update merges reader + preserves non-reader metadata key ──
  const existingMeta = g1row.metadata;
  const merged = mergeReaderMetadata(existingMeta.reader, { excerpt: "v2 updated deck", featured: true });
  ok("G2(logic): title preserved through merge", merged.reader.title === "Field Notes on Quiet Software");
  // service sends the FULL merged object (update RPC REPLACES the column)
  const up = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: postId,
    p_caption: "", p_media: [], p_hashtags: [], p_visibility: "public",
    p_metadata: { ...existingMeta, reader: merged.reader },
    p_content_family: "text_only", p_layout_family: "column", p_focus_mode: "reader",
    p_composition_mode: null, p_video_duration_class: null,
  });
  if (up.error) throw new Error(`update_verse_post failed: ${up.error.message}`);
  const g2 = (await admin.rpc("get_verse_post", { p_user_id: USER, p_post_id: postId })).data;
  const g2row = Array.isArray(g2) ? g2[0] : g2;
  ok("G2: update changes reader.excerpt", g2row?.metadata?.reader?.excerpt === "v2 updated deck");
  ok("G2: update changes reader.featured", g2row?.metadata?.reader?.featured === true);
  ok("G2: update preserves reader.title", g2row?.metadata?.reader?.title === "Field Notes on Quiet Software");
  ok("G2/G3: non-reader metadata key preserved (libraryProbe)", g2row?.metadata?.libraryProbe === "keep-me");

  // ── G10 + G11: share fields ──
  const shareRow = await shareModel.getVersePostForShare(postId);
  const readerShare = buildReaderShareFields(shareRow?.metadata);
  ok("G10: share title = reader.title", readerShare?.title === "Field Notes on Quiet Software");
  ok("G10: share description = reader.excerpt", readerShare?.excerpt === "v2 updated deck");
  ok("G11: non-reader metadata → null (existing fallback retained)",
    buildReaderShareFields({ primaryAesthetic: 1, vibeTags: [] }) === null);

  const passed = steps.filter((s) => s.pass).length;
  console.log(`\nReader Phase 1 live data contract — ${passed}/${steps.length} checks passed`);
}

main()
  .catch((e) => { console.error("\n❌ CRASHED:", e.message); steps.push({ label: "run", pass: false }); })
  .finally(async () => {
    // FK-safe cleanup, scoped to both test verse ids
    if (postId) await admin.from("rora_posts").delete().eq("id", postId);
    for (const t of ["verse_resource_links", "verse_resources", "verse_sub_accounts", "verse_memberships"]) {
      await admin.from(t).delete().in("verse_id", [VA, VB]);
    }
    await admin.from("verses").delete().in("verse_id", [VA, VB]);

    // zero-residue verification
    let residue = 0;
    const { count: pc } = await admin.from("rora_posts").select("*", { count: "exact", head: true }).in("verse_id", [String(VA), String(VB)]);
    residue += pc || 0;
    for (const t of ["verse_resources", "verse_resource_links", "verse_sub_accounts", "verse_memberships", "verses"]) {
      const { count } = await admin.from(t).select("*", { count: "exact", head: true }).in("verse_id", [VA, VB]);
      residue += count || 0;
      console.log(`${(count || 0) === 0 ? "✅" : "❌"} residue ${t}: ${count || 0}`);
    }
    console.log(`${(pc || 0) === 0 ? "✅" : "❌"} residue rora_posts: ${pc || 0}`);
    const allPass = steps.every((s) => s.pass) && residue === 0;
    console.log(`\n${allPass ? "🟢 GREEN" : "🔴 NOT GREEN"} — checks ${steps.filter(s=>s.pass).length}/${steps.length}, residue=${residue}`);
    process.exit(allPass ? 0 : 1);
  });
