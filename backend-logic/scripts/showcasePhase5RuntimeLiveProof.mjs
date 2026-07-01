// =====================================================================
// Showcase Wall recipe (gallery_showcase.showcase_wall) — Phase 5
// RUNTIME LIVE E2E PROOF.
// Runs against the REAL Supabase in .env. Authorized, self-cleaning,
// zero-residue prod write pattern (mirrors readerPhase4RuntimeLiveProof).
// =====================================================================
// Phases 1–4 proved the metadata/catalog/compiler/frontend/command LOGIC
// in-memory, but never exercised the guarded create/update/feed/share/
// resource paths against the real DB. This proof closes those live gaps
// using the REAL exported helpers (showcaseMetadata.js), the REAL compiler
// (templateCompiler/index.cjs), the REAL resource model
// (verseResourceModel.js), and the REAL post RPCs (create_verse_post /
// update_verse_post / all_verse_posts_with_users_and_likes_v2) — the exact
// primitives verseService.js calls.
//
//   P1  A REAL compiled gallery_showcase.showcase_wall manifest persisted
//       into verses.compiled_payload is recognized by isShowcaseManifest
//       after a round-trip (the server guard that activates every Phase 1
//       path). Route is one-region full-bleed; feature is showcaseWall.
//   P2  Create persists metadata.showcase verbatim + forces the gallery
//       Feed V2 columns (image_dominant / masonry / gallery).
//   P3  The self-verse feed-pool RPC OMITS metadata + visibility (the gap),
//       and enrichShowcaseFeedItemsMetadata's logic recovers item.showcase
//       + visibility for public / member / private works with no file/url/
//       storage/signed leak.
//   P4  The feed-item projection (focusPostId / Work View) carries the
//       sanitized showcase projection + visibility for the public work.
//   P5  A metadata-only update merge-preserves existing showcase siblings
//       AND preserves the work's media (the §19 media-wipe risk), via the
//       exact buildMediaFromMetaAndFiles(mediaMeta-only) → update_verse_post
//       path the composer/feature-toggle use.
//   P6  Feature/unfeature toggles featured without losing media/metadata.
//   P7  A work carrying metadata.showcase.series surfaces a series facet.
//   P8  resolveShowcaseResourceIds attaches a real same-verse verse.library
//       resource, drops a nonexistent id, drops a cross-verse id, validates
//       coverResourceId, and fails CLOSED on a malformed id batch.
//   P9  buildShowcaseShareFields prefers the work's title/statement; the
//       share guard isVersePostShareable blocks private/member works from
//       public sharing (no metadata/resource leak).
//
// Footprint & reversibility: one throwaway SHOWCASE verse in the 9xx,xxx,xxx
// test band (public, no real members); posts FK-anchored to a real user id
// but living only inside the throwaway verse; one verse.library resource;
// every row tracked and deleted in `finally`, then ZERO residue verified
// across every table written.
//
// Run from backend-logic/:  node scripts/showcasePhase5RuntimeLiveProof.mjs
import dotenv from "dotenv"; dotenv.config();
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  normalizeShowcaseMetadata,
  projectShowcaseMetadata,
  resolveShowcaseResourceIds,
  buildShowcaseShareFields,
  isShowcaseManifest,
  SHOWCASE_FEED_V2,
} from "../verseArch/recipes/showcaseMetadata.js";
import * as verseResourceModel from "../verseArch/resources/verseResourceModel.js";
import { isVersePostShareable } from "../shareArch/shareService.js";

const { compileVersePayload, validateCompiledPayload } = await import("../verseArch/templateCompiler/index.cjs");

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const VA = 950000000 + (Date.now() % 40000000); // showcase verse (test band)
const VA_OTHER = VA + 1;                          // cross-verse fence target
const USER = 28;                                  // real FK anchor only
const VTYPE = `showcase-p5-${VA}`;

const steps = [];
const ok = (label, cond, detail = "") => { steps.push({ label, pass: !!cond }); console.log(`${cond ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`); };

const createdPostIds = [];
let resourceId = null;

// Mirror SHOWCASE_FEED_V2 (camelCase) → the snake_case RPC params.
const RPC_V2 = {
  p_content_family: SHOWCASE_FEED_V2.contentFamily,
  p_layout_family: SHOWCASE_FEED_V2.layoutFamily,
  p_focus_mode: SHOWCASE_FEED_V2.focusMode,
};

// A well-formed media object (no real upload needed to prove the contract —
// the browser proof covers actual image rendering). Carries url + storagePath
// exactly like a feed media row, so the media-preservation path is faithful.
function makeMedia(tag) {
  return [{
    id: crypto.randomUUID(),
    kind: "image",
    isCover: true,
    alt: "",
    name: `${tag}.jpg`,
    url: `https://example.invalid/showcase-p5-${tag}.jpg`,
    storagePath: `verse/showcase/p5/${VA}/${tag}.jpg`,
  }];
}

// Replicates buildMediaFromMetaAndFiles(mediaMeta, [] /* no files */): items
// that already carry a url are kept verbatim. This is exactly what a
// metadata-only edit (feature toggle / field edit, no new image) does.
function preserveMediaFromMeta(mediaMeta) {
  return (Array.isArray(mediaMeta) ? mediaMeta : []).filter((m) => m && typeof m.url === "string");
}

function compileShowcasePayload() {
  const cfg = {
    name: "Phase 5 Showcase Proof",
    slug: `showcase-p5-${VA}`,
    tone: "archival",
    privacy: "public",
    hero: { type: "palette", value: "#b54b3a" },
    archetype: "gallery_showcase",
    recipe: "showcase_wall",
    variant: "artist_portfolio",
    recipeStarter: "starter_portfolio_wall",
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

// Create a Showcase work through the real RPC the service uses, with a
// normalized metadata.showcase + the forced gallery Feed V2 columns + media.
async function createShowcaseWork(visibility, rawShowcase, { media = null } = {}) {
  const { showcase, errors } = normalizeShowcaseMetadata(rawShowcase, { mode: "create" });
  if (errors.length) throw new Error(`normalize(create) errors: ${errors.join("; ")}`);
  const SUBID = await getSubId();
  const cr = await admin.rpc("create_verse_post", {
    p_user_id: USER, p_verse_subaccount_id: SUBID,
    p_verse_type: VTYPE, p_verse_id: String(VA),
    p_caption: "", p_media: media || makeMedia(showcase.title.slice(0, 8).replace(/\W+/g, "") || "work"),
    p_hashtags: [], p_visibility: visibility,
    // Mirror the create path: aesthetic siblings + showcase under metadata.
    p_metadata: { primaryAesthetic: null, vibeTags: [], style: {}, showcase },
    ...RPC_V2,
    p_composition_mode: null, p_video_duration_class: null,
  });
  if (cr.error) throw new Error(`create_verse_post(${visibility}) failed: ${cr.error.message}`);
  const id = (Array.isArray(cr.data) ? cr.data[0] : cr.data)?.id;
  if (id) createdPostIds.push(id);
  return { id, showcase };
}

async function readPostRow(id) {
  return (await admin.from("rora_posts")
    .select("id, metadata, visibility, media, content_family, layout_family, focus_mode")
    .eq("id", id).single()).data;
}

async function main() {
  // ── P1: compile a REAL showcase manifest + prove the guard recognizes it ──
  const payload = compileShowcasePayload();
  ok("P1: compiler emits manifest.recipe.key = showcase_wall", payload?.manifest?.recipe?.key === "showcase_wall",
    `key=${payload?.manifest?.recipe?.key}`);
  ok("P1: isShowcaseManifest() true for the REAL compiled manifest", isShowcaseManifest(payload.manifest) === true);
  // Route + feature contract (Phase 2): one-region full-bleed, showcaseWall feature.
  const regionPolicy = payload?.manifest?.runtime?.regionPolicy || {};
  ok("P1: runtime region policy is one_region (full-bleed)",
    String(regionPolicy.shape || "") === "one_region" && regionPolicy.regions?.[0]?.role === "showcase",
    `shape=${regionPolicy.shape} role=${regionPolicy.regions?.[0]?.role}`);
  const featureBlocks = JSON.stringify(payload?.manifest || {});
  ok("P1: compiled manifest emits a showcaseWall feature", /showcaseWall/.test(featureBlocks));

  // ── Seed: throwaway showcase verse carrying the REAL compiled payload ──
  {
    const { error: vErr } = await admin.from("verses").insert([
      { verse_id: VA, slug: `showcase-p5-${VA}`, visibility: "public", compiled_payload: payload },
    ]);
    if (vErr) throw new Error(`seed verse failed: ${vErr.message}`);
    const { error: mErr } = await admin.from("verse_memberships").insert([
      { verse_id: VA, user_id: USER, role: "owner", status: "active" },
    ]);
    if (mErr) throw new Error(`seed membership failed: ${mErr.message}`);
    const { error: sErr } = await admin.from("verse_sub_accounts").insert([{ user_id: USER, versetype: VTYPE, verse_id: VA }]);
    if (sErr) throw new Error(`seed subaccount failed: ${sErr.message}`);
    ok("seed: throwaway showcase verse + owner membership + subaccount", true, `VA=${VA}`);
  }

  // ── P1 (round-trip): persisted compiled_payload still activates the guard ──
  const reloaded = (await admin.from("verses").select("compiled_payload").eq("verse_id", VA).single()).data;
  ok("P1: persisted verses.compiled_payload.manifest activates guard after round-trip",
    isShowcaseManifest(reloaded?.compiled_payload?.manifest) === true);

  // ── P2: create a public work; verify DB persisted metadata.showcase + V2 ──
  const pub = await createShowcaseWork("public", {
    kind: "work", title: "Tidewrack No. 3", statement: "A study of salt and erosion.",
    medium: "Oil on linen", year: "2024", series: "Tidewrack", credits: "Studio Vey",
    featured: false, client: "Private collection", location: "Lisbon", dimensions: "120 × 90 cm",
    processNote: "Built up over six weeks.",
  });
  const member = await createShowcaseWork("followers", {
    kind: "work", title: "Members Study", statement: "Members-only sketch.", medium: "Graphite", year: "2025",
  });
  const priv = await createShowcaseWork("private", {
    kind: "work", title: "Unreleased Draft", statement: "Not for release.", medium: "Ink", year: "2025",
  });
  ok("P2: created public + member + private works", !!pub.id && !!member.id && !!priv.id,
    `pub=${pub.id} member=${member.id} priv=${priv.id}`);

  const pubRow = await readPostRow(pub.id);
  ok("P2: DB persisted metadata.showcase.title", pubRow?.metadata?.showcase?.title === "Tidewrack No. 3");
  ok("P2: DB persisted metadata.showcase siblings (medium/year/series)",
    pubRow?.metadata?.showcase?.medium === "Oil on linen" && pubRow?.metadata?.showcase?.year === "2024" &&
    pubRow?.metadata?.showcase?.series === "Tidewrack");
  ok("P2: DB persisted aesthetic siblings alongside showcase (no clobber)",
    Object.prototype.hasOwnProperty.call(pubRow?.metadata || {}, "primaryAesthetic") &&
    Object.prototype.hasOwnProperty.call(pubRow?.metadata || {}, "vibeTags"));
  ok("P2: create forced gallery Feed V2 (image_dominant / masonry / gallery)",
    pubRow?.content_family === "image_dominant" && pubRow?.layout_family === "masonry" && pubRow?.focus_mode === "gallery",
    `cf=${pubRow?.content_family} lf=${pubRow?.layout_family} fm=${pubRow?.focus_mode}`);
  ok("P2: create persisted the work media", Array.isArray(pubRow?.media) && pubRow.media.some((m) => m?.url));

  // ── P3: feed-pool RPC omits metadata+visibility; enrichment recovers them ──
  const SUBID = await getSubId();
  const v2 = await admin.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: USER, p_verse_subaccount_id: SUBID, p_verse_id_filter: String(VA),
  });
  if (v2.error) throw new Error(`v2 pool RPC failed: ${v2.error.message}`);
  const rows = v2.data || [];
  const poolPub = rows.find((r) => String(r.id) === String(pub.id));
  ok("P3: pool RPC returns the works", rows.length >= 3 && !!poolPub, `rows=${rows.length}`);
  ok("P3: pool RPC OMITS `metadata` (the gap enrichment closes)",
    poolPub && !Object.prototype.hasOwnProperty.call(poolPub, "metadata"));
  ok("P3: pool RPC OMITS `visibility` (the gap enrichment closes)",
    poolPub && !Object.prototype.hasOwnProperty.call(poolPub, "visibility"));

  // Replicate enrichShowcaseFeedItemsMetadata over the REAL page.
  const pageIds = rows.map((r) => String(r.id));
  const metaRows = (await admin.from("rora_posts").select("id, metadata, visibility").in("id", pageIds)).data || [];
  const byId = new Map(metaRows.map((r) => [String(r.id), r]));
  const enriched = rows.map((r) => {
    const row = byId.get(String(r.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const showcase = projectShowcaseMetadata(md);
    return {
      ...r,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(showcase ? { showcase } : {}),
    };
  });
  const ePub = enriched.find((r) => String(r.id) === String(pub.id));
  const eMember = enriched.find((r) => String(r.id) === String(member.id));
  const ePriv = enriched.find((r) => String(r.id) === String(priv.id));
  ok("P3: enrichment recovers top-level item.showcase.title", ePub?.showcase?.title === "Tidewrack No. 3");
  ok("P3: enrichment recovers item.showcase scalar fields (medium/year/series)",
    ePub?.showcase?.medium === "Oil on linen" && ePub?.showcase?.year === "2024" && ePub?.showcase?.series === "Tidewrack");
  ok("P3: enrichment recovers visibility=public for public work", ePub?.visibility === "public");
  ok("P3: enrichment recovers visibility=followers (members) for member work", eMember?.visibility === "followers");
  ok("P3: enrichment recovers visibility=private for private work (owner tag)", ePriv?.visibility === "private");
  // No leak: the sanitized projection only carries ids + scalar metadata.
  const leakKeys = Object.keys(ePub?.showcase || {}).filter((k) => /url|storage|signed|bucket|token/i.test(k));
  ok("P3: showcase projection exposes no url/storage/signed/bucket/token keys", leakKeys.length === 0, `keys=${leakKeys.join(",")}`);
  ok("P3: showcase projection carries resourceIds + coverResourceId as ids only",
    Array.isArray(ePub?.showcase?.resourceIds) && Object.prototype.hasOwnProperty.call(ePub.showcase, "coverResourceId"));

  // ── P4: feed-item projection (focusPostId / Work View landing) ──
  const itemRow = byId.get(String(pub.id));
  const itemProjection = projectShowcaseMetadata(itemRow?.metadata);
  ok("P4: feed-item projection carries title", itemProjection?.title === "Tidewrack No. 3");
  ok("P4: feed-item projection carries statement", itemProjection?.statement === "A study of salt and erosion.");
  ok("P4: feed-item projection carries plaque fields (client/location/dimensions/process)",
    itemProjection?.client === "Private collection" && itemProjection?.location === "Lisbon" &&
    itemProjection?.dimensions === "120 × 90 cm" && itemProjection?.processNote === "Built up over six weeks.");

  // ── P5: metadata-only update merge-preserves siblings AND media ──
  // Simulate the composer edit "change the statement only" (no new image).
  const existingShowcase = pubRow.metadata.showcase;
  const { showcase: merged, errors: mErrs } = normalizeShowcaseMetadata(
    { statement: "Revised: a study of salt, erosion, and time." },
    { mode: "update", existingShowcase }
  );
  ok("P5: update merge has no errors (title inherited)", mErrs.length === 0);
  ok("P5: update merge preserves title/medium/year/series from existing",
    merged.title === "Tidewrack No. 3" && merged.medium === "Oil on linen" &&
    merged.year === "2024" && merged.series === "Tidewrack");
  ok("P5: update merge applied the changed statement", merged.statement === "Revised: a study of salt, erosion, and time.");
  // The service resends existing media as mediaMeta → buildMediaFromMetaAndFiles
  // keeps url-carrying items verbatim → media survives.
  const preservedMedia = preserveMediaFromMeta(pubRow.media);
  const up = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: String(pub.id),
    p_caption: "", p_media: preservedMedia, p_hashtags: [], p_visibility: "public",
    p_metadata: { ...pubRow.metadata, showcase: merged },
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (up.error) throw new Error(`update_verse_post failed: ${up.error.message}`);
  const afterUpdate = await readPostRow(pub.id);
  ok("P5: after metadata-only update, media is PRESERVED (no wipe)",
    Array.isArray(afterUpdate?.media) && afterUpdate.media.some((m) => m?.url === pubRow.media[0].url),
    `media=${(afterUpdate?.media || []).length}`);
  ok("P5: after update, metadata.showcase.title still present (siblings intact)",
    afterUpdate?.metadata?.showcase?.title === "Tidewrack No. 3");
  ok("P5: after update, statement reflects the edit", afterUpdate?.metadata?.showcase?.statement === "Revised: a study of salt, erosion, and time.");
  ok("P5: after update, aesthetic siblings still present (full-object resend)",
    Object.prototype.hasOwnProperty.call(afterUpdate?.metadata || {}, "primaryAesthetic"));
  ok("P5: update kept gallery Feed V2 columns", afterUpdate?.content_family === "image_dominant" && afterUpdate?.focus_mode === "gallery");

  // ── P6: feature toggle preserves media + metadata ──
  const { showcase: featured } = normalizeShowcaseMetadata({ featured: true }, { mode: "update", existingShowcase: afterUpdate.metadata.showcase });
  const fp = await admin.rpc("update_verse_post", {
    p_user_id: USER, p_post_id: String(pub.id),
    p_caption: "", p_media: preserveMediaFromMeta(afterUpdate.media), p_hashtags: [], p_visibility: "public",
    p_metadata: { ...afterUpdate.metadata, showcase: featured },
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (fp.error) throw new Error(`feature update failed: ${fp.error.message}`);
  const afterFeature = await readPostRow(pub.id);
  ok("P6: feature toggle set featured=true", afterFeature?.metadata?.showcase?.featured === true);
  ok("P6: feature toggle preserved media + title", afterFeature?.media?.some((m) => m?.url) && afterFeature?.metadata?.showcase?.title === "Tidewrack No. 3");

  // ── P7: series facet from metadata.showcase.series ──
  // Two public works share the "Tidewrack" series → a facet of count 1 exists
  // (pub uses Tidewrack). Create a second Tidewrack work to prove grouping.
  const pub2 = await createShowcaseWork("public", {
    kind: "work", title: "Tidewrack No. 4", statement: "Companion piece.", medium: "Oil on linen", year: "2024", series: "Tidewrack",
  });
  const allRows = (await admin.from("rora_posts").select("id, metadata, visibility").eq("verse_id", String(VA))).data || [];
  const seriesCounts = new Map();
  for (const r of allRows) {
    const s = r?.metadata?.showcase?.series;
    if (s) seriesCounts.set(s, (seriesCounts.get(s) || 0) + 1);
  }
  ok("P7: 'Tidewrack' series groups both works (facet count 2)", seriesCounts.get("Tidewrack") === 2, `count=${seriesCounts.get("Tidewrack")}`);

  // ── P8: resource same-verse validation (resolveShowcaseResourceIds) ──
  const created = await verseResourceModel.createResource({
    verse_id: VA, recipe_instance_id: null, resource_type: "text",
    title: "Wall statement", description: "An exhibition statement.", url: null,
    storage_bucket: null, storage_object_key: null, storage_public_url: null, storage_access_mode: "public",
    mime_type: null, size_bytes: null, original_filename: null, checksum: null,
    created_by_user_id: USER, created_by_subaccount_id: null,
    visibility: "owner_only", status: "active", moderation_status: "clean", metadata: { body: "Statement body." },
  }, admin);
  ok("P8: created a same-verse verse.library resource", created?.ok === true && !!created?.resource?.id, created?.code || "");
  resourceId = created?.resource?.id || null;

  const deps = { listResourcesForVerse: (args) => verseResourceModel.listResourcesForVerse(args, admin) };
  const fakeId = crypto.randomUUID();
  const r1 = await resolveShowcaseResourceIds({ verseId: VA, resourceIds: [resourceId, fakeId], coverResourceId: resourceId }, deps);
  ok("P8: keeps the real same-verse resourceId", r1.resourceIds.includes(resourceId));
  ok("P8: drops a nonexistent resourceId", r1.droppedResourceIds.includes(fakeId) && !r1.resourceIds.includes(fakeId));
  ok("P8: validates coverResourceId to the same-verse resource", r1.coverResourceId === resourceId);

  // cross-verse fence: same id, different verse → dropped
  const r2 = await resolveShowcaseResourceIds({ verseId: VA_OTHER, resourceIds: [resourceId], coverResourceId: resourceId }, deps);
  ok("P8: drops a cross-verse resourceId (verse fence)", r2.resourceIds.length === 0 && r2.coverResourceId === null);

  // fail-closed on a malformed id (rejects the IN-list batch → whole batch dropped)
  const r3 = await resolveShowcaseResourceIds({ verseId: VA, resourceIds: ["not-a-uuid"], coverResourceId: "also-bad" }, deps);
  ok("P8: fails CLOSED on a malformed id batch (drops everything)", r3.resourceIds.length === 0 && r3.coverResourceId === null);

  // ── P9: share enrichment + public-only share guard ──
  const pubShareRow = await readPostRow(pub.id);
  const shareFields = buildShowcaseShareFields(pubShareRow.metadata);
  ok("P9: share fields prefer metadata.showcase.title", shareFields?.title === "Tidewrack No. 3");
  ok("P9: share fields prefer metadata.showcase.statement", shareFields?.statement === "Revised: a study of salt, erosion, and time.");
  // public-only guard: only a public, clean post is shareable.
  ok("P9: public work is shareable", isVersePostShareable({ visibility: "public", moderation_status: "clean", status: "active" }).shareable === true);
  ok("P9: private work is NOT publicly shareable", isVersePostShareable({ visibility: "private", moderation_status: "clean", status: "active" }).shareable === false);
  ok("P9: member-only work is NOT publicly shareable", isVersePostShareable({ visibility: "followers", moderation_status: "clean", status: "active" }).shareable === false);

  const passed = steps.filter((s) => s.pass).length;
  console.log(`\nShowcase Wall Phase 5 runtime live proof — ${passed}/${steps.length} checks passed`);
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
    const allPass = steps.every((s) => s.pass) && residue === 0;
    console.log(`\n${allPass ? "🟢 GREEN" : "🔴 NOT GREEN"} — checks ${steps.filter(s=>s.pass).length}/${steps.length}, residue=${residue}`);
    process.exit(allPass ? 0 : 1);
  });
