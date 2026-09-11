// =====================================================================
// Collection Atlas recipe (boards_collections.collection_atlas) — Phase 5
// RUNTIME LIVE E2E PROOF.
// Runs against the REAL Supabase in .env. Authorized, self-cleaning,
// zero-residue prod write pattern (mirrors showcasePhase5RuntimeLiveProof).
// =====================================================================
// Phases 1–4 proved the metadata/catalog/compiler/frontend/command LOGIC
// in-memory, but never exercised the guarded create/update/feed/share/
// resource paths against the real DB. This proof closes those live gaps
// using the REAL exported helpers (collectionAtlasMetadata.js), the REAL
// compiler (templateCompiler/index.cjs), the REAL resource model
// (verseResourceModel.js) + permission evaluator (verseResourcePermissions.js),
// and the REAL post RPCs (create_verse_post / update_verse_post /
// all_verse_posts_with_users_and_likes_v2) — the exact primitives
// verseService.js calls.
//
//   P1  A REAL compiled boards_collections.collection_atlas manifest
//       persisted into verses.compiled_payload is recognized by
//       isCollectionAtlasManifest after a round-trip (the server guard that
//       activates every Phase 1 path). Default surface = board; /board emits
//       collectionAtlas, NOT grungeBoard.
//   P2  Create persists metadata.collectionAtlas verbatim + forces the atlas
//       Feed V2 columns (text_image / masonry / contextual). A NOTE-ONLY
//       entry (no media, text-first) persists — the Atlas-specific difference
//       from image-first Showcase.
//   P3  The self-verse feed-pool RPC OMITS metadata + visibility (the gap),
//       and enrichCollectionAtlasFeedItemsMetadata's logic recovers
//       item.collectionAtlas + visibility for public / member / private
//       entries with no file/url/storage/signed leak.
//   P4  The feed-item projection (focusPostId / Entry Ledger) carries the
//       sanitized atlas projection + visibility for the public entry.
//   P5  A metadata-only update merge-preserves existing atlas siblings
//       (title/section/tags/capturedAt/resourceIds) AND preserves the entry's
//       media, via the exact resend-mediaMeta → update_verse_post path the
//       composer/pin-feature toggles use.
//   P6  Pin then feature toggles set pinned/featured without losing
//       media/metadata.
//   P7  Two entries sharing a sectionKey group into one atlas region (the
//       section map facet) and carry a non-uncategorized section.
//   P8  resolveCollectionAtlasResourceIds attaches a real same-verse
//       verse.library resource, drops a nonexistent id, drops a cross-verse
//       id, validates coverResourceId, and fails CLOSED on a malformed id
//       batch — the fail-closed reject that Collection Atlas turns into a 400.
//   P9  buildCollectionAtlasShareFields prefers the entry's title/note; the
//       share guard isVersePostShareable blocks private/member entries from
//       public sharing (no metadata/resource leak).
//   P10 Cross-role resource visibility via the REAL evaluator
//       (canViewResource): owner sees an owner_only source; member + visitor
//       do NOT; visitor sees a public source. Projection stays leak-free.
//   P11 Negative metadata contract: missing title rejected; js:/data:/ftp:/
//       malformed sourceUrl rejected; unknown sourceType → other; tags capped;
//       malformed capturedAt rejected.
//
// Footprint & reversibility: one throwaway ATLAS verse in the 9xx,xxx,xxx
// test band (public, no real members); posts FK-anchored to a real user id
// but living only inside the throwaway verse; one verse.library resource;
// every row tracked and deleted in `finally`, then ZERO residue verified
// across every table written.
//
// Run from backend-logic/:  node scripts/collectionAtlasPhase5RuntimeLiveProof.mjs
import dotenv from "dotenv"; dotenv.config();
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  normalizeCollectionAtlasMetadata,
  projectCollectionAtlasMetadata,
  resolveCollectionAtlasResourceIds,
  buildCollectionAtlasShareFields,
  isCollectionAtlasManifest,
  COLLECTION_ATLAS_FEED_V2,
} from "../verseArch/recipes/collectionAtlasMetadata.js";
import * as verseResourceModel from "../verseArch/resources/verseResourceModel.js";
import { canViewResource } from "../verseArch/resources/verseResourcePermissions.js";
import { isVersePostShareable } from "../shareArch/shareService.js";
import { importResourcePack } from "../verseArch/resourcePacks/resourcePackService.js";
import { getPack } from "../verseArch/resourcePacks/resourcePackRegistry.js";

const { compileVersePayload, validateCompiledPayload } = await import("../verseArch/templateCompiler/index.cjs");

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const VA = 950000000 + (Date.now() % 40000000); // atlas verse (test band)
const VA_OTHER = VA + 1;                          // cross-verse fence target
const USER = 28;                                  // real FK anchor only
const VTYPE = `atlas-p5-${VA}`;

const steps = [];
const ok = (label, cond, detail = "") => { steps.push({ label, pass: !!cond }); console.log(`${cond ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`); };

const createdPostIds = [];
let resourceId = null;

// Mirror COLLECTION_ATLAS_FEED_V2 (camelCase) → the snake_case RPC params.
const RPC_V2 = {
  p_content_family: COLLECTION_ATLAS_FEED_V2.contentFamily,
  p_layout_family: COLLECTION_ATLAS_FEED_V2.layoutFamily,
  p_focus_mode: COLLECTION_ATLAS_FEED_V2.focusMode,
};

// A well-formed cover-media object (no real upload needed to prove the
// contract — the browser proof covers actual image rendering). Carries url +
// storagePath exactly like a feed media row, so the media-preservation path is
// faithful. Used only for entries that HAVE a cover image; note/link entries
// carry NO media (text-first — the Atlas difference from Showcase).
function makeMedia(tag) {
  return [{
    id: crypto.randomUUID(),
    kind: "image",
    isCover: true,
    alt: "",
    name: `${tag}.jpg`,
    url: `https://example.invalid/atlas-p5-${tag}.jpg`,
    storagePath: `verse/atlas/p5/${VA}/${tag}.jpg`,
  }];
}

// Replicates buildMediaFromMetaAndFiles(mediaMeta, [] /* no files */): items
// that already carry a url are kept verbatim. This is exactly what a
// metadata-only edit (pin/feature toggle / field edit, no new image) does.
function preserveMediaFromMeta(mediaMeta) {
  return (Array.isArray(mediaMeta) ? mediaMeta : []).filter((m) => m && typeof m.url === "string");
}

function compileAtlasPayload() {
  const cfg = {
    name: "Phase 5 Atlas Proof",
    slug: `atlas-p5-${VA}`,
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#1f6b5c" },
    archetype: "boards_collections",
    recipe: "collection_atlas",
    variant: "research_collection",
    recipeStarter: "research_collection",
  };
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId: VA });
  if (!compiled.valid) throw new Error(`compile failed: ${(compiled.errors || []).join("; ")}`);
  const validation = validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validation.valid) throw new Error(`validate failed: ${(validation.errors || []).join("; ")}`);
  return validation.payload;
}

async function getSubId() {
  return (await admin.from("verse_sub_accounts").select("id").eq("verse_id", VA).single()).data.id;
}

// Create an Atlas entry through the real RPC the service uses, with a
// normalized metadata.collectionAtlas + the forced atlas Feed V2 columns.
// caption = note || title (the composer contract). media defaults to NONE
// (text-first); pass media only for an entry that has a cover image.
async function createAtlasEntry(visibility, rawAtlas, { media = null } = {}) {
  const { collectionAtlas, errors } = normalizeCollectionAtlasMetadata(rawAtlas, { mode: "create" });
  if (errors.length) throw new Error(`normalize(create) errors: ${errors.join("; ")}`);
  const SUBID = await getSubId();
  const caption = collectionAtlas.note || collectionAtlas.title || "";
  const cr = await admin.rpc("create_verse_post", {
    p_user_id: USER, p_verse_subaccount_id: SUBID,
    p_verse_type: VTYPE, p_verse_id: String(VA),
    p_caption: caption, p_media: media || [], p_hashtags: [], p_visibility: visibility,
    // Mirror the create path: aesthetic siblings + collectionAtlas under metadata.
    p_metadata: {
      primaryAesthetic: null, vibeTags: [], style: {},
      allowComments: true, allowRemix: true, contentWarning: false,
      collectionAtlas,
    },
    ...RPC_V2,
    p_composition_mode: null, p_video_duration_class: null,
  });
  if (cr.error) throw new Error(`create_verse_post(${visibility}) failed: ${cr.error.message}`);
  const id = (Array.isArray(cr.data) ? cr.data[0] : cr.data)?.id;
  if (id) createdPostIds.push(id);
  return { id, collectionAtlas };
}

async function readPostRow(id) {
  return (await admin.from("rora_posts")
    .select("id, metadata, visibility, media, text_content, content_family, layout_family, focus_mode")
    .eq("id", id).single()).data;
}

async function main() {
  // ── P1: compile a REAL atlas manifest + prove the guard recognizes it ──
  const payload = compileAtlasPayload();
  ok("P1: compiler emits manifest.recipe.key = collection_atlas", payload?.manifest?.recipe?.key === "collection_atlas",
    `key=${payload?.manifest?.recipe?.key}`);
  ok("P1: isCollectionAtlasManifest() true for the REAL compiled manifest", isCollectionAtlasManifest(payload.manifest) === true);
  ok("P1: manifest.runtime.defaultSurface = board", String(payload?.manifest?.runtime?.defaultSurface || "") === "board",
    `defaultSurface=${payload?.manifest?.runtime?.defaultSurface}`);
  const manifestStr = JSON.stringify(payload?.manifest || {});
  ok("P1: compiled manifest emits a collectionAtlas feature", /collectionAtlas/.test(manifestStr));
  // Inspect the /board route features specifically: collectionAtlas present, grungeBoard absent.
  const routes = payload?.routes || payload?.manifest?.routes || {};
  const boardRoute = routes.board || routes["/board"] || null;
  const boardStr = JSON.stringify(boardRoute || {});
  if (boardRoute) {
    ok("P1: /board route emits collectionAtlas", /collectionAtlas/.test(boardStr));
    ok("P1: /board route does NOT emit grungeBoard", !/grungeBoard/.test(boardStr));
  } else {
    // Fallback: prove at the whole-payload level.
    const payloadStr = JSON.stringify(payload || {});
    ok("P1: payload emits collectionAtlas (route object shape n/a)", /collectionAtlas/.test(payloadStr));
    ok("P1: payload does NOT emit grungeBoard for atlas recipe", !/grungeBoard/.test(payloadStr));
  }

  // ── Seed: throwaway atlas verse carrying the REAL compiled payload ──
  {
    const { error: vErr } = await admin.from("verses").insert([
      { verse_id: VA, slug: `atlas-p5-${VA}`, visibility: "public", compiled_payload: payload },
    ]);
    if (vErr) throw new Error(`seed verse failed: ${vErr.message}`);
    const { error: mErr } = await admin.from("verse_memberships").insert([
      { verse_id: VA, user_id: USER, role: "owner", status: "active" },
    ]);
    if (mErr) throw new Error(`seed membership failed: ${mErr.message}`);
    const { error: sErr } = await admin.from("verse_sub_accounts").insert([{ user_id: USER, versetype: VTYPE, verse_id: VA }]);
    if (sErr) throw new Error(`seed subaccount failed: ${sErr.message}`);
    ok("seed: throwaway atlas verse + owner membership + subaccount", true, `VA=${VA}`);
  }

  // ── P1 (round-trip): persisted compiled_payload still activates the guard ──
  const reloaded = (await admin.from("verses").select("compiled_payload").eq("verse_id", VA).single()).data;
  ok("P1: persisted verses.compiled_payload.manifest activates guard after round-trip",
    isCollectionAtlasManifest(reloaded?.compiled_payload?.manifest) === true);

  // ── P2: create a note-only public entry; verify metadata + V2 + text-first ──
  const noteEntry = await createAtlasEntry("public", {
    title: "Coastal erosion field notes",
    note: "Salt-weathered basalt at the north cove; note the honeycomb tafoni.",
    sectionKey: "evidence", sectionLabel: "Evidence",
    tags: ["geology", "coast", "geology"], // dup drops → 2 tags
    sourceType: "note", credit: "Field log 2026",
  });
  const linkEntry = await createAtlasEntry("public", {
    title: "USGS tafoni reference",
    note: "Primary source on cavernous weathering.",
    sectionKey: "papers", sectionLabel: "Papers",
    sourceType: "link", sourceLabel: "USGS", sourceUrl: "https://example.org/tafoni",
    credit: "USGS",
  });
  const memberEntry = await createAtlasEntry("followers", {
    title: "Members-only lead", note: "Contact at the survey office.", sectionKey: "leads", sourceType: "note",
  });
  const privEntry = await createAtlasEntry("private", {
    title: "Unpublished decision", note: "Hold the north-cove claim.", sectionKey: "decisions", sourceType: "note",
  });
  ok("P2: created note + link + member + private entries",
    !!noteEntry.id && !!linkEntry.id && !!memberEntry.id && !!privEntry.id,
    `note=${noteEntry.id} link=${linkEntry.id} member=${memberEntry.id} priv=${privEntry.id}`);

  const noteRow = await readPostRow(noteEntry.id);
  ok("P2: DB persisted metadata.collectionAtlas.title", noteRow?.metadata?.collectionAtlas?.title === "Coastal erosion field notes");
  ok("P2: DB persisted metadata.collectionAtlas siblings (section/tags/kind)",
    noteRow?.metadata?.collectionAtlas?.sectionKey === "evidence" &&
    Array.isArray(noteRow?.metadata?.collectionAtlas?.tags) && noteRow.metadata.collectionAtlas.tags.length === 2 &&
    noteRow?.metadata?.collectionAtlas?.kind === "entry");
  ok("P2: DB persisted aesthetic siblings alongside collectionAtlas (no clobber)",
    Object.prototype.hasOwnProperty.call(noteRow?.metadata || {}, "primaryAesthetic") &&
    Object.prototype.hasOwnProperty.call(noteRow?.metadata || {}, "vibeTags"));
  ok("P2: create forced atlas Feed V2 (text_image / masonry / contextual)",
    noteRow?.content_family === "text_image" && noteRow?.layout_family === "masonry" && noteRow?.focus_mode === "contextual",
    `cf=${noteRow?.content_family} lf=${noteRow?.layout_family} fm=${noteRow?.focus_mode}`);
  ok("P2: NOTE-ONLY entry persists text-first with NO media well (media empty)",
    !noteRow?.media || (Array.isArray(noteRow.media) && noteRow.media.length === 0),
    `media=${JSON.stringify(noteRow?.media)}`);
  ok("P2: note-only entry caption = note (composer contract)",
    noteRow?.text_content === "Salt-weathered basalt at the north cove; note the honeycomb tafoni.");
  const linkRow = await readPostRow(linkEntry.id);
  ok("P2: link entry persisted sourceType/sourceUrl", linkRow?.metadata?.collectionAtlas?.sourceType === "link" &&
    linkRow?.metadata?.collectionAtlas?.sourceUrl === "https://example.org/tafoni");

  // ── P3: feed-pool RPC omits metadata+visibility; enrichment recovers them ──
  const SUBID = await getSubId();
  const v2 = await admin.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: USER, p_verse_subaccount_id: SUBID, p_verse_id_filter: String(VA),
  });
  if (v2.error) throw new Error(`v2 pool RPC failed: ${v2.error.message}`);
  const rows = v2.data || [];
  const poolNote = rows.find((r) => String(r.id) === String(noteEntry.id));
  ok("P3: pool RPC returns the entries", rows.length >= 4 && !!poolNote, `rows=${rows.length}`);
  ok("P3: pool RPC OMITS `metadata` (the gap enrichment closes)",
    poolNote && !Object.prototype.hasOwnProperty.call(poolNote, "metadata"));
  ok("P3: pool RPC OMITS `visibility` (the gap enrichment closes)",
    poolNote && !Object.prototype.hasOwnProperty.call(poolNote, "visibility"));

  // Replicate enrichCollectionAtlasFeedItemsMetadata over the REAL page.
  const pageIds = rows.map((r) => String(r.id));
  const metaRows = (await admin.from("rora_posts").select("id, metadata, visibility").in("id", pageIds)).data || [];
  const byId = new Map(metaRows.map((r) => [String(r.id), r]));
  const enriched = rows.map((r) => {
    const row = byId.get(String(r.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const collectionAtlas = projectCollectionAtlasMetadata(md);
    return {
      ...r,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(collectionAtlas ? { collectionAtlas } : {}),
    };
  });
  const eNote = enriched.find((r) => String(r.id) === String(noteEntry.id));
  const eMember = enriched.find((r) => String(r.id) === String(memberEntry.id));
  const ePriv = enriched.find((r) => String(r.id) === String(privEntry.id));
  ok("P3: enrichment recovers top-level item.collectionAtlas.title", eNote?.collectionAtlas?.title === "Coastal erosion field notes");
  ok("P3: enrichment recovers item.collectionAtlas fields (section/source/tags)",
    eNote?.collectionAtlas?.sectionKey === "evidence" && eNote?.collectionAtlas?.sourceType === "note" &&
    Array.isArray(eNote?.collectionAtlas?.tags));
  ok("P3: enrichment recovers visibility=public for public entry", eNote?.visibility === "public");
  ok("P3: enrichment recovers visibility=followers (members) for member entry", eMember?.visibility === "followers");
  ok("P3: enrichment recovers visibility=private for private entry (owner tag)", ePriv?.visibility === "private");
  // No leak: the sanitized projection only carries ids + scalar metadata.
  const leakKeys = Object.keys(eNote?.collectionAtlas || {}).filter((k) => /url|storage|signed|bucket|token/i.test(k) && k !== "sourceUrl");
  ok("P3: atlas projection exposes no url/storage/signed/bucket/token keys (sourceUrl is a public citation, allowed)",
    leakKeys.length === 0, `keys=${leakKeys.join(",")}`);
  ok("P3: atlas projection carries resourceIds + coverResourceId as ids only",
    Array.isArray(eNote?.collectionAtlas?.resourceIds) && Object.prototype.hasOwnProperty.call(eNote.collectionAtlas, "coverResourceId"));

  // ── P4: feed-item projection (focusPostId / Entry Ledger landing) ──
  const itemRow = byId.get(String(linkEntry.id));
  const itemProjection = projectCollectionAtlasMetadata(itemRow?.metadata);
  ok("P4: feed-item projection carries title", itemProjection?.title === "USGS tafoni reference");
  ok("P4: feed-item projection carries note", itemProjection?.note === "Primary source on cavernous weathering.");
  ok("P4: feed-item projection carries provenance (sourceType/sourceLabel/sourceUrl/credit/section)",
    itemProjection?.sourceType === "link" && itemProjection?.sourceLabel === "USGS" &&
    itemProjection?.sourceUrl === "https://example.org/tafoni" && itemProjection?.credit === "USGS" &&
    itemProjection?.sectionKey === "papers");

  // ── P5: metadata-only update merge-preserves siblings AND media ──
  // First give the note entry a cover image so we can prove media survives.
  const withCover = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: String(noteEntry.id),
    p_caption: noteRow.text_content, p_media: makeMedia("cover"), p_hashtags: [], p_visibility: "public",
    p_metadata: noteRow.metadata,
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (withCover.error) throw new Error(`cover update failed: ${withCover.error.message}`);
  const coveredRow = await readPostRow(noteEntry.id);
  ok("P5: seeded a cover image on the note entry", Array.isArray(coveredRow?.media) && coveredRow.media.some((m) => m?.url));

  // Now simulate the composer edit "change the note only" (no new image).
  const existingAtlas = coveredRow.metadata.collectionAtlas;
  const { collectionAtlas: merged, errors: mErrs } = normalizeCollectionAtlasMetadata(
    { note: "Revised: honeycomb tafoni forming along the fault-parallel joints." },
    { mode: "update", existingCollectionAtlas: existingAtlas }
  );
  ok("P5: update merge has no errors (title inherited)", mErrs.length === 0);
  ok("P5: update merge preserves title/section/tags/capturedAt from existing",
    merged.title === "Coastal erosion field notes" && merged.sectionKey === "evidence" &&
    merged.tags.length === 2 && merged.capturedAt === existingAtlas.capturedAt);
  ok("P5: update merge applied the changed note", merged.note === "Revised: honeycomb tafoni forming along the fault-parallel joints.");
  // The service resends existing media as mediaMeta → keeps url-carrying items.
  const preservedMedia = preserveMediaFromMeta(coveredRow.media);
  const up = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: String(noteEntry.id),
    p_caption: merged.note || merged.title, p_media: preservedMedia, p_hashtags: [], p_visibility: "public",
    p_metadata: { ...coveredRow.metadata, collectionAtlas: merged },
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (up.error) throw new Error(`update_verse_post failed: ${up.error.message}`);
  const afterUpdate = await readPostRow(noteEntry.id);
  ok("P5: after metadata-only update, media is PRESERVED (no wipe)",
    Array.isArray(afterUpdate?.media) && afterUpdate.media.some((m) => m?.url === coveredRow.media[0].url),
    `media=${(afterUpdate?.media || []).length}`);
  ok("P5: after update, metadata.collectionAtlas.title still present (siblings intact)",
    afterUpdate?.metadata?.collectionAtlas?.title === "Coastal erosion field notes");
  ok("P5: after update, note reflects the edit", afterUpdate?.metadata?.collectionAtlas?.note === "Revised: honeycomb tafoni forming along the fault-parallel joints.");
  ok("P5: after update, capturedAt preserved (not reset)", afterUpdate?.metadata?.collectionAtlas?.capturedAt === existingAtlas.capturedAt);
  ok("P5: after update, aesthetic siblings still present (full-object resend)",
    Object.prototype.hasOwnProperty.call(afterUpdate?.metadata || {}, "primaryAesthetic"));
  ok("P5: update kept atlas Feed V2 columns", afterUpdate?.content_family === "text_image" && afterUpdate?.focus_mode === "contextual");

  // ── P6: pin then feature toggle preserves media + metadata ──
  const { collectionAtlas: pinnedMeta } = normalizeCollectionAtlasMetadata({ pinned: true }, { mode: "update", existingCollectionAtlas: afterUpdate.metadata.collectionAtlas });
  const pp = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: String(noteEntry.id),
    p_caption: afterUpdate.text_content, p_media: preserveMediaFromMeta(afterUpdate.media), p_hashtags: [], p_visibility: "public",
    p_metadata: { ...afterUpdate.metadata, collectionAtlas: pinnedMeta },
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (pp.error) throw new Error(`pin update failed: ${pp.error.message}`);
  const afterPin = await readPostRow(noteEntry.id);
  ok("P6: pin toggle set pinned=true, preserved title/media",
    afterPin?.metadata?.collectionAtlas?.pinned === true &&
    afterPin?.metadata?.collectionAtlas?.title === "Coastal erosion field notes" &&
    afterPin?.media?.some((m) => m?.url));
  const { collectionAtlas: featMeta } = normalizeCollectionAtlasMetadata({ featured: true }, { mode: "update", existingCollectionAtlas: afterPin.metadata.collectionAtlas });
  const fp = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: String(noteEntry.id),
    p_caption: afterPin.text_content, p_media: preserveMediaFromMeta(afterPin.media), p_hashtags: [], p_visibility: "public",
    p_metadata: { ...afterPin.metadata, collectionAtlas: featMeta },
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (fp.error) throw new Error(`feature update failed: ${fp.error.message}`);
  const afterFeature = await readPostRow(noteEntry.id);
  ok("P6: feature toggle set featured=true, kept pinned + media",
    afterFeature?.metadata?.collectionAtlas?.featured === true &&
    afterFeature?.metadata?.collectionAtlas?.pinned === true &&
    afterFeature?.media?.some((m) => m?.url));

  // ── P7: section map grouping (the atlas region facet) ──
  // A second entry shares sectionKey "evidence" → the region groups both.
  const evidence2 = await createAtlasEntry("public", {
    title: "Tidal pool salinity readings", note: "Logged at low tide.", sectionKey: "evidence", sourceType: "note",
  });
  const allRows = (await admin.from("rora_posts").select("id, metadata").eq("verse_id", String(VA))).data || [];
  const sectionCounts = new Map();
  let nonUncategorized = 0;
  for (const r of allRows) {
    const key = r?.metadata?.collectionAtlas?.sectionKey;
    if (key) {
      sectionCounts.set(key, (sectionCounts.get(key) || 0) + 1);
      if (key !== "uncategorized") nonUncategorized += 1;
    }
  }
  ok("P7: 'evidence' region groups both entries (section-map facet count 2)", sectionCounts.get("evidence") === 2, `count=${sectionCounts.get("evidence")}`);
  ok("P7: entries carry non-uncategorized sections (create-first-section signal)", nonUncategorized >= 4, `nonUncat=${nonUncategorized}`);

  // ── P8: resource same-verse validation (resolveCollectionAtlasResourceIds) ──
  const created = await verseResourceModel.createResource({
    verse_id: VA, recipe_instance_id: null, resource_type: "text",
    title: "Field methodology", description: "How the north-cove survey was run.", url: null,
    storage_bucket: null, storage_object_key: null, storage_public_url: null, storage_access_mode: "public",
    mime_type: null, size_bytes: null, original_filename: null, checksum: null,
    created_by_user_id: USER, created_by_subaccount_id: null,
    visibility: "owner_only", status: "active", moderation_status: "clean", metadata: { body: "Survey method body." },
  }, admin);
  ok("P8: created a same-verse verse.library resource", created?.ok === true && !!created?.resource?.id, created?.code || "");
  resourceId = created?.resource?.id || null;

  const deps = { listResourcesForVerse: (args) => verseResourceModel.listResourcesForVerse(args, admin) };
  const fakeId = crypto.randomUUID();
  const r1 = await resolveCollectionAtlasResourceIds({ verseId: VA, resourceIds: [resourceId, fakeId], coverResourceId: resourceId }, deps);
  ok("P8: keeps the real same-verse resourceId", r1.resourceIds.includes(resourceId));
  ok("P8: drops a nonexistent resourceId (fail-closed reject signal)", r1.droppedResourceIds.includes(fakeId) && !r1.resourceIds.includes(fakeId));
  ok("P8: validates coverResourceId to the same-verse resource", r1.coverResourceId === resourceId);

  // cross-verse fence: same id, different verse → dropped
  const r2 = await resolveCollectionAtlasResourceIds({ verseId: VA_OTHER, resourceIds: [resourceId], coverResourceId: resourceId }, deps);
  ok("P8: drops a cross-verse resourceId (verse fence)", r2.resourceIds.length === 0 && r2.coverResourceId === null);

  // fail-closed on a malformed id (rejects the IN-list batch → whole batch dropped)
  const r3 = await resolveCollectionAtlasResourceIds({ verseId: VA, resourceIds: ["not-a-uuid"], coverResourceId: "also-bad" }, deps);
  ok("P8: fails CLOSED on a malformed id batch (drops everything)", r3.resourceIds.length === 0 && r3.coverResourceId === null);

  // Attach the real resource to an entry through the real create path + verify it round-trips.
  const attachEntry = await createAtlasEntry("public", {
    title: "Survey writeup", note: "See attached methodology.", sectionKey: "notes", sourceType: "resource",
    resourceIds: [resourceId], coverResourceId: resourceId,
  });
  const attachRow = await readPostRow(attachEntry.id);
  // Re-run resolve like the service does before persist; then persist happened with normalized ids.
  ok("P8: resource-attached entry persisted resourceIds as ids only",
    Array.isArray(attachRow?.metadata?.collectionAtlas?.resourceIds) &&
    attachRow.metadata.collectionAtlas.resourceIds.includes(resourceId) &&
    attachRow.metadata.collectionAtlas.coverResourceId === resourceId);
  const attachProj = projectCollectionAtlasMetadata(attachRow.metadata);
  const attachLeak = Object.keys(attachProj || {}).filter((k) => /storage|signed|bucket|token/i.test(k));
  ok("P8: attached-resource projection leaks no storage/signed/bucket keys", attachLeak.length === 0);

  // ── P9: share enrichment + public-only share guard ──
  const shareRow = await readPostRow(linkEntry.id);
  const shareFields = buildCollectionAtlasShareFields(shareRow.metadata);
  ok("P9: share fields prefer metadata.collectionAtlas.title", shareFields?.title === "USGS tafoni reference");
  ok("P9: share fields carry note", shareFields?.note === "Primary source on cavernous weathering.");
  ok("P9: public entry is shareable", isVersePostShareable({ visibility: "public", moderation_status: "clean", status: "active" }).shareable === true);
  ok("P9: private entry is NOT publicly shareable", isVersePostShareable({ visibility: "private", moderation_status: "clean", status: "active" }).shareable === false);
  ok("P9: member-only entry is NOT publicly shareable", isVersePostShareable({ visibility: "followers", moderation_status: "clean", status: "active" }).shareable === false);

  // ── P10: cross-role resource visibility via the REAL evaluator ──
  const ownerCtx = { role: "owner", membership: { status: "active", role: "owner" }, userId: USER };
  const memberCtx = { role: "member", membership: { status: "active", role: "member" }, isMember: true, userId: USER + 1 };
  const visitorCtx = { verseAccessAllows: true, userId: null };
  const ownerOnlyResource = created.resource;
  ok("P10: OWNER can view the owner_only source", canViewResource(ownerCtx, ownerOnlyResource) === true);
  ok("P10: MEMBER cannot view the owner_only source", canViewResource(memberCtx, ownerOnlyResource) === false);
  ok("P10: VISITOR cannot view the owner_only source", canViewResource(visitorCtx, ownerOnlyResource) === false);
  const publicResource = { ...ownerOnlyResource, visibility: "public" };
  ok("P10: VISITOR can view a public source", canViewResource(visitorCtx, publicResource) === true);
  const membersResource = { ...ownerOnlyResource, visibility: "members" };
  ok("P10: MEMBER can view a members source; VISITOR cannot",
    canViewResource(memberCtx, membersResource) === true && canViewResource(visitorCtx, membersResource) === false);

  // ── P11: negative metadata contract ──
  const nTitle = normalizeCollectionAtlasMetadata({ note: "no title here" }, { mode: "create" });
  ok("P11: missing title on create → error", nTitle.errors.some((e) => /title/i.test(e)));
  for (const bad of ["javascript:alert(1)", "data:text/html;base64,x", "ftp://x/y", "not a url"]) {
    const n = normalizeCollectionAtlasMetadata({ title: "t", sourceUrl: bad }, { mode: "create" });
    ok(`P11: invalid sourceUrl rejected → ${bad.slice(0, 18)}`, n.errors.some((e) => /sourceUrl/i.test(e)));
  }
  const nType = normalizeCollectionAtlasMetadata({ title: "t", sourceType: "wormhole" }, { mode: "create" });
  ok("P11: unknown sourceType normalizes to other", nType.collectionAtlas.sourceType === "other");
  const nTags = normalizeCollectionAtlasMetadata({ title: "t", tags: Array.from({ length: 40 }, (_, i) => `tag${i}`) }, { mode: "create" });
  ok("P11: over-limit tags capped at 16", nTags.collectionAtlas.tags.length === 16);
  const nCap = normalizeCollectionAtlasMetadata({ title: "t", capturedAt: "not-a-date" }, { mode: "create" });
  ok("P11: malformed capturedAt → error", nCap.errors.some((e) => /capturedAt/i.test(e)));

  // ── P12: LIVE starter-pack import → verse.library + provenance + dedupe ──
  // The block completes `import-starter-kit` ONLY when a verse.library resource
  // carries metadata.provenance.source_pack_slug === the starter slug. Prove that
  // linkage end-to-end through the CERTIFIED shared pack-import service.
  const pack = getPack("collection-atlas-starter-kit");
  ok("P12: registry resolves collection-atlas-starter-kit", !!pack && pack.slug === "collection-atlas-starter-kit",
    `items=${pack?.items?.length}`);
  ok("P12: pack compatible with boards_collections / collection_atlas",
    (pack?.compatibleArchetypes || []).includes("boards_collections") &&
    (pack?.compatibleRecipeKeys || []).includes("collection_atlas"));
  ok("P12: every pack item is text-only, owner_only, verse.library",
    (pack?.items || []).every((it) => it.resourceType === "text" &&
      it.visibility === "owner_only" &&
      (Array.isArray(it.placements) && it.placements.every((p) => p.intent === "verse.library"))),
    `types=${[...new Set((pack?.items || []).map((i) => i.resourceType))].join(",")}`);

  const importRes = await importResourcePack({ verseId: VA, userId: USER }, "collection-atlas-starter-kit", {}, admin);
  if (importRes.code === "IMPORT_RUNS_TABLE_ABSENT") {
    ok("P12: import ledger table present (prod)", false, "verse_resource_import_runs absent — import path not applied");
  } else {
    ok("P12: import succeeded", importRes.ok === true, importRes.code || importRes.error || "");
    ok("P12: import created the expected item count", (importRes.createdResources || []).length === (pack.items || []).length,
      `created=${(importRes.createdResources || []).length}/${pack.items.length}`);
    // Read the imported rows back from the DB and verify placement + provenance.
    const lib = (await admin.from("verse_resources")
      .select("id, resource_type, visibility, metadata")
      .eq("verse_id", VA)).data || [];
    const imported = lib.filter((r) => r?.metadata?.provenance?.source_pack_slug === "collection-atlas-starter-kit");
    ok("P12: imported rows carry provenance.source_pack_slug (block completion signal)",
      imported.length === (pack.items || []).length, `provenanced=${imported.length}`);
    ok("P12: imported rows are all text + owner_only in verse.library",
      imported.length > 0 && imported.every((r) => String(r.resource_type) === "text" && String(r.visibility) === "owner_only"));
    // The block's import-starter-kit derived-completion predicate, run for real:
    const blockWouldComplete = imported.some((r) => r?.metadata?.provenance?.source_pack_slug === "collection-atlas-starter-kit");
    ok("P12: block's import-starter-kit completion predicate is satisfied by real provenance", blockWouldComplete === true);
    // Duplicate import is deduped (one completed run per verse+slug+version).
    const dup = await importResourcePack({ verseId: VA, userId: USER }, "collection-atlas-starter-kit", {}, admin);
    ok("P12: duplicate import is deduped (alreadyImported, no new rows)",
      dup.ok === true && dup.alreadyImported === true && (dup.createdResources || []).length === 0);
  }

  const passed = steps.filter((s) => s.pass).length;
  console.log(`\nCollection Atlas Phase 5 runtime live proof — ${passed}/${steps.length} checks passed`);
}

main()
  .catch((e) => { console.error("\n❌ CRASHED:", e.message); steps.push({ label: "run", pass: false }); })
  .finally(async () => {
    // ── Self-cleaning: delete every created row, then verify zero residue ──
    for (const id of createdPostIds) {
      if (id) await admin.from("rora_posts").delete().eq("id", id);
    }
    if (resourceId) {
      await admin.from("verse_resource_links").delete().eq("resource_id", resourceId);
      await admin.from("verse_resources").delete().eq("id", resourceId);
    }
    // Imported pack resources + links live under verse_id=VA (blanket delete
    // below covers them); the import ledger row keys on target_verse_id.
    await admin.from("verse_resource_import_runs").delete().eq("target_verse_id", VA);
    for (const t of ["verse_resource_links", "verse_resources", "verse_sub_accounts", "verse_memberships"]) {
      await admin.from(t).delete().eq("verse_id", VA);
    }
    await admin.from("verses").delete().eq("verse_id", VA);

    let residue = 0;
    const { count: pc } = await admin.from("rora_posts").select("*", { count: "exact", head: true }).eq("verse_id", String(VA));
    residue += pc || 0;
    console.log(`${(pc || 0) === 0 ? "✅" : "❌"} residue rora_posts: ${pc || 0}`);
    for (const t of ["verse_resources", "verse_resource_links", "verse_sub_accounts", "verse_memberships", "verses"]) {
      const { count } = await admin.from(t).select("*", { count: "exact", head: true }).eq("verse_id", VA);
      residue += count || 0;
      console.log(`${(count || 0) === 0 ? "✅" : "❌"} residue ${t}: ${count || 0}`);
    }
    const { count: irc } = await admin.from("verse_resource_import_runs").select("*", { count: "exact", head: true }).eq("target_verse_id", VA);
    residue += irc || 0;
    console.log(`${(irc || 0) === 0 ? "✅" : "❌"} residue verse_resource_import_runs: ${irc || 0}`);
    const allPass = steps.every((s) => s.pass) && residue === 0;
    console.log(`\n${allPass ? "🟢 GREEN" : "🔴 NOT GREEN"} — checks ${steps.filter(s=>s.pass).length}/${steps.length}, residue=${residue}`);
    process.exit(allPass ? 0 : 1);
  });
