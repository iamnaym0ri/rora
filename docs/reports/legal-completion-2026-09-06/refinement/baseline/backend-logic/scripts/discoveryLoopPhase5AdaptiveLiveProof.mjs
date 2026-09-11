// =====================================================================
// Discovery Loop (media_social.discovery_loop) — Phase 5
// ADAPTIVE LIVE E2E PROOF (multi-member, real worker, self-cleaning).
// Runs against the REAL Supabase in .env + a REAL local OpenCLIP worker.
// Authorized, self-cleaning, zero-residue prod write pattern (mirrors
// collectionAtlasPhase5RuntimeLiveProof).
// =====================================================================
// Proves, end to end and for real, the Phase 4A behavioral memory and the
// Phase 4B media/vector memory cooperating under the Phase 5 guarded ranker:
//
//   SETUP  Two throwaway discovery_loop verses (A, B) in the 9xx test band,
//          each with owner membership + author subaccount, FK-anchored to a
//          real user. Real public discovery_loop posts created through the
//          real create_verse_post RPC with real image media served locally.
//   WORKER Real feature jobs → REAL OpenCLIP worker (/embed/text + /embed/image)
//          → 512-dim vectors land in self_verse_target_features (status ready).
//          Source-hash idempotence; video-without-thumbnail gets clip_text only.
//   SIGNAL Real signals (open_detail/dwell/tag_filter/save/share/hide/
//          not_interested/unhide) → events + interest profile + target stats.
//   KNN    self_verse_related_targets stays inside verse+recipe; excludes self;
//          cross-verse identical images never leak.
//   VIEWER Member A's hide is viewer-private; Member B is unaffected.
//   VERSE  Verse A signals/vectors/clusters never contaminate Verse B.
//   RANK   getDiscoveryLoopRankedFeed (real DB): pinned/featured dominate,
//          viewer tag affinity + real vector similarity lift, suppressed +
//          moderated targets excluded, sparse fallback = transparent order.
//   MOD    Removing a post skips its features/jobs + flips safety, and the
//          ranker excludes it even when featured.
//   CLEAN  Every self_verse_* / moderation / post / membership / subaccount /
//          verse row deleted in finally; ZERO residue verified.
//
// Requires the local worker + image server:
//   worker:      http://127.0.0.1:8099  (uvicorn rora_embed_worker:app)
//   image host:  http://127.0.0.1:8098  (imgA.jpg / imgB.jpg)
// Run from backend-logic/:
//   EMBED_WORKER_URL=http://127.0.0.1:8099 node --env-file=.env \
//     scripts/discoveryLoopPhase5AdaptiveLiveProof.mjs

import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  normalizeDiscoveryLoopMetadata,
  deriveDiscoveryLoopMediaType,
  isDiscoveryLoopManifest,
  DISCOVERY_LOOP_FEED_V2,
} from "../verseArch/recipes/discoveryLoopMetadata.js";
import * as signalModel from "../verseArch/selfVerseSignals/selfVerseSignalModel.js";
import {
  recordSelfVerseSignal,
  suppressSelfVerseTargetForViewer,
  getSelfVerseViewerSuppressions,
  getSelfVerseViewerProfile,
  getSelfVerseTargetSignalStats,
  resolveSelfVerseSignalTargetAccess,
} from "../verseArch/selfVerseSignals/selfVerseSignalService.js";
import * as featureModel from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureModel.js";
import * as embeddingAdapter from "../verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js";
import {
  enqueueSelfVerseTargetFeatureJobsForPost,
  processSelfVerseFeatureJobs,
  getSelfVerseTargetFeatures,
  findSelfVerseRelatedTargets,
  assignSelfVerseMediaClusters,
  getSelfVerseMediaClusters,
} from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js";
import { getDiscoveryLoopRankedFeed } from "../verseArch/discoveryLoop/discoveryLoopRankingService.js";
import { cleanupSelfVerseTargetOnModeration } from "../verseArch/discoveryLoop/discoveryLoopModerationCleanup.js";

const { compileVersePayload, validateCompiledPayload } = await import("../verseArch/templateCompiler/index.cjs");

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const WORKER = process.env.EMBED_WORKER_URL || "http://127.0.0.1:8099";
const IMG = "http://127.0.0.1:8098";
const RECIPE = "discovery_loop";
const USER = 28;
const VA = 970000000 + (Date.now() % 20000000);
const VB = VA + 1;
const VTA = `dl-p5-${VA}`;
const VTB = `dl-p5-${VB}`;
// Two distinct viewer subaccount ids (the isolation key). The author subaccount
// is separate; public posts are signalable by any viewer.
let SUB_AUTHOR_A = null, SUB_AUTHOR_B = null;
const MEMBER_A = 760000000 + (Date.now() % 10000000);
const MEMBER_B = MEMBER_A + 1;

const steps = [];
const ok = (label, cond, detail = "") => { steps.push({ label, pass: !!cond }); console.log(`${cond ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`); };

const createdPostIds = [];
const modStateRows = []; // { subjectType, subjectId }

const featureDeps = () => ({
  model: featureModel,
  adapter: embeddingAdapter,
  getModerationState: async (t, id) => {
    const repo = await import("../moderationArch/moderation/repository.js");
    return repo.getSubjectState(t, id);
  },
});
const signalAccessDeps = () => ({
  fetchPost: (postId) => signalModel.fetchSignalTargetPost(postId),
  getModerationState: async (t, id) => {
    const repo = await import("../moderationArch/moderation/repository.js");
    return repo.getSubjectState(t, id);
  },
});

function imageMedia(file, tag) {
  return [{ id: crypto.randomUUID(), kind: "image", isCover: true, alt: "", name: `${tag}.jpg`, url: `${IMG}/${file}`, storagePath: `dl/p5/${tag}.jpg` }];
}
function videoMedia(tag) {
  return [{ id: crypto.randomUUID(), kind: "video", isCover: true, alt: "", name: `${tag}.mp4`, url: `${IMG}/${tag}.mp4` }];
}

function compilePayload(verseId, slug) {
  const cfg = { name: "DL P5 Proof", slug, tone: "electric", privacy: "public", hero: { type: "palette", value: "#101014" }, archetype: "media_social", recipe: RECIPE, variant: "feed_society", recipeStarter: "starter_loop_foundation" };
  const c = compileVersePayload("aesthetic_club", cfg, { verseId });
  if (!c.valid) throw new Error(`compile failed: ${(c.errors || []).join("; ")}`);
  const v = validateCompiledPayload("aesthetic_club", c.payload);
  if (!v.valid) throw new Error(`validate failed: ${(v.errors || []).join("; ")}`);
  return v.payload;
}

async function seedVerse(verseId, vtype, slug) {
  const payload = compilePayload(verseId, slug);
  const { error: vErr } = await admin.from("verses").insert([{ verse_id: verseId, slug, visibility: "public", compiled_payload: payload }]);
  if (vErr) throw new Error(`seed verse ${verseId} failed: ${vErr.message}`);
  const { error: mErr } = await admin.from("verse_memberships").insert([{ verse_id: verseId, user_id: USER, role: "owner", status: "active" }]);
  if (mErr) throw new Error(`seed membership failed: ${mErr.message}`);
  const sub = await admin.from("verse_sub_accounts").insert([{ user_id: USER, versetype: vtype, verse_id: verseId }]).select("id").single();
  if (sub.error) throw new Error(`seed subaccount failed: ${sub.error.message}`);
  return { payload, subId: sub.data.id };
}

const RPC_V2 = {
  p_content_family: DISCOVERY_LOOP_FEED_V2.contentFamily,
  p_layout_family: DISCOVERY_LOOP_FEED_V2.layoutFamily,
  p_focus_mode: DISCOVERY_LOOP_FEED_V2.focusMode,
};

async function createPost({ verseId, vtype, subId, raw, media }) {
  const { discoveryLoop, errors } = normalizeDiscoveryLoopMetadata(raw, { mode: "create", isManager: true });
  if (errors.length) throw new Error(`normalize errors: ${errors.join("; ")}`);
  discoveryLoop.mediaType = deriveDiscoveryLoopMediaType({ media: media || [], hasText: true, hint: raw.mediaType });
  const caption = discoveryLoop.caption || discoveryLoop.title || "";
  const cr = await admin.rpc("create_verse_post", {
    p_user_id: USER, p_verse_subaccount_id: subId, p_verse_type: vtype, p_verse_id: String(verseId),
    p_caption: caption, p_media: media || [], p_hashtags: [], p_visibility: "public",
    p_metadata: { primaryAesthetic: null, vibeTags: [], style: {}, allowComments: true, allowRemix: true, contentWarning: false, discoveryLoop },
    ...RPC_V2, p_composition_mode: null, p_video_duration_class: null,
  });
  if (cr.error) throw new Error(`create_verse_post failed: ${cr.error.message}`);
  const id = (Array.isArray(cr.data) ? cr.data[0] : cr.data)?.id;
  if (id) createdPostIds.push(id);
  return { id, discoveryLoop };
}

async function fetchPostRow(id) {
  return (await admin.from("rora_posts").select("id, verse_id, caption:text_content, media, visibility, metadata, verse_subaccount_id, user_id, created_at").eq("id", id).single()).data;
}

// Record a positive/negative signal for MEMBER on a target, resolving traits
// through the REAL access resolver (mirrors the controller).
async function signal({ verseId, member, targetType, targetId, eventType, dwellMs = null, tag = null, promptKey = null }) {
  let traits = null;
  if (targetType === "post") {
    const access = await resolveSelfVerseSignalTargetAccess(
      { verseId, viewerSubaccountId: member, role: "member", isOwner: false, recipeKey: RECIPE, targetType, targetId },
      signalAccessDeps()
    );
    if (!access.allowed) return { recorded: false, reason: access.reason };
    traits = access.traits;
  }
  const payload = { eventType, targetType, targetId, surface: "feed" };
  if (dwellMs != null) payload.dwellMs = dwellMs;
  if (tag) payload.metadata = { tag };
  if (promptKey) payload.metadata = { ...(payload.metadata || {}), promptKey };
  return recordSelfVerseSignal({ verseId, recipeKey: RECIPE, viewerUserId: USER, viewerSubaccountId: member, actorRole: "member", payload, traits });
}

async function main() {
  // Preflight: worker reachable.
  const health = await fetch(`${WORKER}/health`).then((r) => r.json()).catch(() => null);
  ok("PRE: real embedding worker reachable", !!health?.ok, `worker=${WORKER}`);
  ok("PRE: EMBED_WORKER configured for adapter", embeddingAdapter.isSelfVerseEmbeddingWorkerConfigured() === true);

  // Seed verses.
  const a = await seedVerse(VA, VTA, `dl-p5-${VA}`);
  const b = await seedVerse(VB, VTB, `dl-p5-${VB}`);
  SUB_AUTHOR_A = a.subId; SUB_AUTHOR_B = b.subId;
  ok("SETUP: two throwaway discovery_loop verses + memberships + subaccounts", isDiscoveryLoopManifest(a.payload.manifest) && isDiscoveryLoopManifest(b.payload.manifest), `VA=${VA} VB=${VB}`);

  // Posts in A.
  const A1 = await createPost({ verseId: VA, vtype: VTA, subId: a.subId, raw: { title: "Golden circle", caption: "a warm yellow circle study", tags: ["film", "noir"], promptKey: "weekly", promptLabel: "Weekly", mediaType: "image" }, media: imageMedia("imgA.jpg", "a1") });
  const A2 = await createPost({ verseId: VA, vtype: VTA, subId: a.subId, raw: { title: "Green grid", caption: "a green ruled grid", tags: ["nature", "green"], promptKey: "weekly", promptLabel: "Weekly", mediaType: "image" }, media: imageMedia("imgB.jpg", "a2") });
  const A3 = await createPost({ verseId: VA, vtype: VTA, subId: a.subId, raw: { title: "Essay", caption: "text only film essay", tags: ["film", "essay"], mediaType: "text" }, media: [] });
  const A4 = await createPost({ verseId: VA, vtype: VTA, subId: a.subId, raw: { title: "Clip", caption: "a short clip", tags: ["clip"], mediaType: "video" }, media: videoMedia("a4") });
  const A5 = await createPost({ verseId: VA, vtype: VTA, subId: a.subId, raw: { title: "Featured circle", caption: "featured yellow circle", tags: ["film"], featured: true, mediaType: "image" }, media: imageMedia("imgA.jpg", "a5") });
  const A6 = await createPost({ verseId: VA, vtype: VTA, subId: a.subId, raw: { title: "Twin circle", caption: "another yellow circle", tags: ["abstract"], mediaType: "image" }, media: imageMedia("imgA.jpg", "a6") });
  // Posts in B (B1 uses the SAME image as A1/A5/A6 — cross-verse fence).
  const B1 = await createPost({ verseId: VB, vtype: VTB, subId: b.subId, raw: { title: "B circle", caption: "b verse yellow circle", tags: ["film"], mediaType: "image" }, media: imageMedia("imgA.jpg", "b1") });
  const B2 = await createPost({ verseId: VB, vtype: VTB, subId: b.subId, raw: { title: "B grid", caption: "b verse green grid", tags: ["nature"], mediaType: "image" }, media: imageMedia("imgB.jpg", "b2") });
  ok("SETUP: 6 posts in A + 2 posts in B created via real create_verse_post", createdPostIds.length === 8, `ids=${createdPostIds.length}`);

  // ── WORKER: enqueue + process real feature jobs through the real worker ──
  const allPosts = {};
  for (const id of createdPostIds) allPosts[id] = await fetchPostRow(id);
  for (const id of createdPostIds) {
    const post = allPosts[id];
    await enqueueSelfVerseTargetFeatureJobsForPost({ verseId: post.verse_id, recipeKey: RECIPE, post }, featureDeps());
  }
  // Process A then B (bounded batches).
  let proc = { done: 0, skipped: 0, failed: 0 };
  for (let i = 0; i < 6; i++) {
    const r = await processSelfVerseFeatureJobs({ verseId: VA, recipeKey: RECIPE, limit: 10, lockedBy: "p5-proof" }, featureDeps());
    proc.done += r.done; proc.skipped += r.skipped; proc.failed += r.failed;
    if ((r.claimed || 0) === 0) break;
  }
  for (let i = 0; i < 4; i++) {
    const r = await processSelfVerseFeatureJobs({ verseId: VB, recipeKey: RECIPE, limit: 10, lockedBy: "p5-proof" }, featureDeps());
    proc.done += r.done; proc.skipped += r.skipped; proc.failed += r.failed;
    if ((r.claimed || 0) === 0) break;
  }
  ok("WORKER: feature jobs processed with zero failures", proc.failed === 0, `done=${proc.done} skipped=${proc.skipped} failed=${proc.failed}`);

  // Verify real ready vectors landed.
  const featA1 = (await admin.from("self_verse_target_features").select("feature_kind, embedding_dim, embedding_model, source_hash, status, embedding").eq("verse_id", VA).eq("target_id", String(A1.id))).data || [];
  const a1img = featA1.find((f) => f.feature_kind === "clip_image");
  const a1txt = featA1.find((f) => f.feature_kind === "clip_text");
  ok("WORKER: A1 has ready clip_image + clip_text rows", a1img?.status === "ready" && a1txt?.status === "ready");
  ok("WORKER: vectors are exactly 512-dim with a model + source_hash", a1img?.embedding_dim === 512 && !!a1img?.embedding_model && !!a1img?.source_hash);
  ok("WORKER: embedding vector actually persisted (pgvector literal present)", typeof a1img?.embedding === "string" && a1img.embedding.startsWith("["));

  // Video-without-thumbnail honesty: A4 gets clip_text only, NO visual kind.
  const featA4 = (await admin.from("self_verse_target_features").select("feature_kind, status").eq("verse_id", VA).eq("target_id", String(A4.id))).data || [];
  ok("WORKER: video-without-thumbnail A4 has clip_text only (no clip_image/thumbnail_image)",
    featA4.some((f) => f.feature_kind === "clip_text") && !featA4.some((f) => ["clip_image", "thumbnail_image"].includes(f.feature_kind)));

  // Text-only A3 → clip_text only.
  const featA3 = (await admin.from("self_verse_target_features").select("feature_kind").eq("verse_id", VA).eq("target_id", String(A3.id))).data || [];
  ok("WORKER: text-only A3 has clip_text only", featA3.length === 1 && featA3[0].feature_kind === "clip_text");

  // Source-hash idempotence: re-generate A1; ready rows short-circuit (no dup).
  const beforeCount = featA1.length;
  await enqueueSelfVerseTargetFeatureJobsForPost({ verseId: VA, recipeKey: RECIPE, post: allPosts[A1.id] }, featureDeps());
  await processSelfVerseFeatureJobs({ verseId: VA, recipeKey: RECIPE, limit: 10, lockedBy: "p5-proof" }, featureDeps());
  const afterA1 = (await admin.from("self_verse_target_features").select("feature_kind, source_hash").eq("verse_id", VA).eq("target_id", String(A1.id))).data || [];
  ok("WORKER: reprocessing identical inputs does not duplicate feature rows", afterA1.length === beforeCount, `before=${beforeCount} after=${afterA1.length}`);

  // ── SIGNAL: Member A engages; profiles + stats update ──
  await signal({ verseId: VA, member: MEMBER_A, targetType: "post", targetId: String(A1.id), eventType: "open_detail" });
  await signal({ verseId: VA, member: MEMBER_A, targetType: "post", targetId: String(A1.id), eventType: "dwell", dwellMs: 90000 });
  await signal({ verseId: VA, member: MEMBER_A, targetType: "tag", targetId: "film", eventType: "tag_filter", tag: "film" });
  await signal({ verseId: VA, member: MEMBER_A, targetType: "post", targetId: String(A1.id), eventType: "save" });
  await signal({ verseId: VA, member: MEMBER_A, targetType: "post", targetId: String(A3.id), eventType: "share" });

  const eventsA = (await admin.from("self_verse_signal_events").select("event_type, weight, viewer_subaccount_id, verse_id, recipe_key, target_type, target_id").eq("verse_id", VA).eq("viewer_subaccount_id", MEMBER_A)).data || [];
  ok("SIGNAL: Member A events landed with server-owned weights + correct scope",
    eventsA.length >= 5 && eventsA.every((e) => e.recipe_key === RECIPE && e.verse_id === VA && typeof e.weight === "number"),
    `events=${eventsA.length}`);
  const saveEvt = eventsA.find((e) => e.event_type === "save");
  ok("SIGNAL: save weight is the server constant (1.5), not client-supplied", saveEvt && Number(saveEvt.weight) === 1.5);

  const profA = (await getSelfVerseViewerProfile({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A })).profile;
  ok("SIGNAL: Member A interest profile learned the 'film' tag affinity", (Number(profA?.interest_tags?.film) || 0) > 0, `film=${profA?.interest_tags?.film}`);
  ok("SIGNAL: Member A profile learned the image media-type weight", (Number(profA?.media_type_weights?.image) || 0) > 0);

  const statsA1 = (await getSelfVerseTargetSignalStats({ verseId: VA, recipeKey: RECIPE, targetType: "post", targetId: String(A1.id) })).stats;
  ok("SIGNAL: A1 target stats accumulated positive score", (Number(statsA1?.positive_score) || 0) > 0, `pos=${statsA1?.positive_score}`);

  // Hide A2 for Member A; not_interested A4.
  await suppressSelfVerseTargetForViewer({ verseId: VA, recipeKey: RECIPE, viewerUserId: USER, viewerSubaccountId: MEMBER_A, targetType: "post", targetId: String(A2.id), kind: "hide" });
  await suppressSelfVerseTargetForViewer({ verseId: VA, recipeKey: RECIPE, viewerUserId: USER, viewerSubaccountId: MEMBER_A, targetType: "post", targetId: String(A4.id), kind: "not_interested" });
  const supA = (await getSelfVerseViewerSuppressions({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A })).suppressions;
  ok("SIGNAL: Member A suppression list holds hidden A2 + not-interested A4", supA.some((s) => s.targetId === String(A2.id)) && supA.some((s) => s.targetId === String(A4.id)));

  // ── CROSS-VIEWER isolation: Member B unaffected ──
  await signal({ verseId: VA, member: MEMBER_B, targetType: "post", targetId: String(A2.id), eventType: "open_detail" });
  const supB = (await getSelfVerseViewerSuppressions({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_B })).suppressions;
  ok("VIEWER: Member B has NO suppression for A2 (A's hide is private)", !supB.some((s) => s.targetId === String(A2.id)));
  const profB = (await getSelfVerseViewerProfile({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_B })).profile;
  ok("VIEWER: Member B profile differs from Member A (no film affinity)", (Number(profB?.interest_tags?.film) || 0) === 0);

  // ── unhide clears suppression, keeps negative history ──
  await suppressSelfVerseTargetForViewer({ verseId: VA, recipeKey: RECIPE, viewerUserId: USER, viewerSubaccountId: MEMBER_A, targetType: "post", targetId: String(A2.id), kind: "unhide" });
  const supA2 = (await getSelfVerseViewerSuppressions({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A })).suppressions;
  const profA2 = (await getSelfVerseViewerProfile({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A })).profile;
  ok("SIGNAL: unhide clears A2 suppression but keeps negative_signals history",
    !supA2.some((s) => s.targetId === String(A2.id)) && (Number(profA2?.negative_signals?.[`post:${A2.id}`]) || 0) > 0);

  // ── KNN isolation: related to A1/clip_image stays in A, excludes self + B ──
  const relA1 = await findSelfVerseRelatedTargets({ verseId: VA, recipeKey: RECIPE, targetType: "post", targetId: String(A1.id), featureKind: "clip_image", limit: 12, viewerContext: { isOwner: true } }, { model: featureModel, getModerationState: featureDeps().getModerationState });
  const relIds = (relA1.related || []).map((r) => String(r.targetId));
  ok("KNN: related(A1) returns only Verse A targets (no Verse B leak)", relIds.length > 0 && relIds.every((id) => createdPostIds.map(String).includes(id)) && !relIds.includes(String(B1.id)) && !relIds.includes(String(B2.id)), `rel=${relIds.join(",")}`);
  ok("KNN: related(A1) excludes the query target itself", !relIds.includes(String(A1.id)));
  ok("KNN: identical image B1 (Verse B) never appears in Verse A related", !relIds.includes(String(B1.id)));
  // wrong recipe → zero
  const relWrong = await findSelfVerseRelatedTargets({ verseId: VA, recipeKey: "reader", targetType: "post", targetId: String(A1.id), featureKind: "clip_image", limit: 12 }, { model: featureModel });
  ok("KNN: unsupported recipe returns empty related", (relWrong.related || []).length === 0);

  // ── CROSS-VERSE isolation ──
  const profBverse = (await getSelfVerseViewerProfile({ verseId: VB, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A })).profile;
  ok("VERSE: Member A has NO interest profile in Verse B", !profBverse);
  const statsA1inB = (await getSelfVerseTargetSignalStats({ verseId: VB, recipeKey: RECIPE, targetType: "post", targetId: String(A1.id) })).stats;
  ok("VERSE: Verse A target stats do not exist under Verse B scope", !statsA1inB);
  const relB1 = await findSelfVerseRelatedTargets({ verseId: VB, recipeKey: RECIPE, targetType: "post", targetId: String(B1.id), featureKind: "clip_image", limit: 12, viewerContext: { isOwner: true } }, { model: featureModel, getModerationState: featureDeps().getModerationState });
  const relB1Ids = (relB1.related || []).map((r) => String(r.targetId));
  ok("VERSE: related(B1) returns only Verse B targets", relB1Ids.every((id) => [String(B1.id), String(B2.id)].includes(id)), `relB=${relB1Ids.join(",")}`);

  // ── CLUSTERS scoped ──
  await assignSelfVerseMediaClusters({ verseId: VA, recipeKey: RECIPE, featureKind: "clip_image" });
  const clA = (await getSelfVerseMediaClusters({ verseId: VA, recipeKey: RECIPE, featureKind: "clip_image" })).clusters;
  const clBrows = (await admin.from("self_verse_media_clusters").select("cluster_id, sample_target_ids").eq("verse_id", VB)).data || [];
  ok("VERSE: Verse A clustering created no Verse B cluster rows", clBrows.length === 0, `A_clusters=${clA.length}`);

  // ── RANK (real DB): Member A candidate ordering ──
  const candidates = [A1, A2, A3, A5, A6].map((p) => ({
    targetId: String(p.id),
    tags: p.discoveryLoop.tags, moodTags: p.discoveryLoop.moodTags, interestTags: p.discoveryLoop.interestTags,
    promptKey: p.discoveryLoop.promptKey, mediaType: p.discoveryLoop.mediaType,
    featured: p.discoveryLoop.featured, pinned: p.discoveryLoop.pinned,
    createdAt: allPosts[p.id].created_at || new Date().toISOString(),
  }));
  const rankA = await getDiscoveryLoopRankedFeed(
    { verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A, candidates, limit: 10, featureKind: "clip_image", includeInternal: true },
    { signalModel, featureModel, getModerationState: featureDeps().getModerationState }
  );
  const rankedIds = rankA.ranked.map((r) => r.targetId);
  ok("RANK: ranker returned an ordering (enabled, not fallback for engaged viewer)", rankA.enabled && rankA.fallback === false, `n=${rankedIds.length}`);
  // A5 featured should rank at/near the top.
  ok("RANK: featured A5 lands in the top 2", rankedIds.slice(0, 2).includes(String(A5.id)), `top=${rankedIds.slice(0,2).join(",")}`);
  // A6 (twin of saved A1 image) gets a positive vector factor; A2 (different image) does not exceed it.
  const rA6 = rankA.ranked.find((r) => r.targetId === String(A6.id));
  const rA2 = rankA.ranked.find((r) => r.targetId === String(A2.id));
  ok("RANK: unseen twin-image A6 earns a real positive vector-similarity factor", (rA6?.factors?.vectorPositive || 0) > 0, `A6.vecPos=${rA6?.factors?.vectorPositive}`);
  ok("RANK: A6 vector-positive exceeds A2 (different image)", (rA6?.factors?.vectorPositive || 0) > (rA2?.factors?.vectorPositive || 0));
  // No forbidden copy, no leaked internals in the SAFE shape.
  const safeRank = await getDiscoveryLoopRankedFeed({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A, candidates, limit: 10 }, { signalModel, featureModel, getModerationState: featureDeps().getModerationState });
  const safeJson = JSON.stringify(safeRank.ranked);
  ok("RANK: safe shape leaks no score/vector/profile + no forbidden copy",
    !/embedding|vector|score|profile|for you|personaliz/i.test(safeJson) && safeRank.ranked.every((r) => Object.keys(r).sort().join() === "reason,targetId,targetType"));

  // ── MOD: removing A5 (featured) neutralizes it + ranker excludes it ──
  const modRepo = await import("../moderationArch/moderation/repository.js");
  await modRepo.upsertSubjectState({ subjectType: "post", subjectId: String(A5.id), originArchitecture: "verse", verseType: VTA, ownerUserId: USER, visibilityState: "removed", decisionState: "actioned" });
  modStateRows.push({ subjectType: "post", subjectId: String(A5.id) });
  const cleanup = await cleanupSelfVerseTargetOnModeration({ subjectType: "post", subjectId: String(A5.id), action: "remove" }, { featureModel, signalModel, resolveRecipeKey: async () => RECIPE });
  ok("MOD: cleanup skipped A5 feature rows on removal", cleanup.handled && (cleanup.skippedFeatures || 0) > 0, `skipped=${cleanup.skippedFeatures}`);
  const a5feats = (await admin.from("self_verse_target_features").select("status").eq("verse_id", VA).eq("target_id", String(A5.id))).data || [];
  ok("MOD: A5 feature rows are now 'skipped' (inert)", a5feats.length > 0 && a5feats.every((f) => f.status === "skipped"));
  const rankMod = await getDiscoveryLoopRankedFeed({ verseId: VA, recipeKey: RECIPE, viewerSubaccountId: MEMBER_A, candidates, limit: 10, includeInternal: true }, { signalModel, featureModel, getModerationState: featureDeps().getModerationState });
  ok("MOD: featured-but-removed A5 no longer ranks (moderation beats featured)", !rankMod.ranked.some((r) => r.targetId === String(A5.id)));

  // ── SPARSE fallback: a brand-new viewer over Verse B (no signals/stats yet) ──
  const NEW_VIEWER = MEMBER_B + 50;
  const bCandidates = [B1, B2].map((p) => ({
    targetId: String(p.id), tags: p.discoveryLoop.tags, moodTags: p.discoveryLoop.moodTags, interestTags: p.discoveryLoop.interestTags,
    promptKey: p.discoveryLoop.promptKey, mediaType: p.discoveryLoop.mediaType, featured: p.discoveryLoop.featured, pinned: p.discoveryLoop.pinned,
    createdAt: allPosts[p.id].created_at || new Date().toISOString(),
  }));
  const rankNew = await getDiscoveryLoopRankedFeed({ verseId: VB, recipeKey: RECIPE, viewerSubaccountId: NEW_VIEWER, candidates: bCandidates, limit: 10, includeInternal: true }, { signalModel, featureModel, getModerationState: featureDeps().getModerationState });
  ok("RANK: brand-new viewer in an unsignaled verse degrades to transparent fallback", rankNew.fallback === true, `fallback=${rankNew.fallback}`);

  const passN = steps.filter((s) => s.pass).length;
  console.log(`\nchecks ${passN}/${steps.length}`);
}

main()
  .catch((err) => { console.error("PROOF ERROR:", err.message); process.exitCode = 1; })
  .finally(async () => {
    // ── Self-cleaning: delete every created row, then verify zero residue ──
    console.log("\n── cleanup ──");
    for (const id of createdPostIds) { if (id) await admin.from("rora_posts").delete().eq("id", id); }
    for (const m of modStateRows) { await admin.from("moderation_subject_state").delete().eq("subject_type", m.subjectType).eq("subject_id", m.subjectId); }
    const selfTables = ["self_verse_target_feature_jobs", "self_verse_target_features", "self_verse_media_clusters", "self_verse_signal_events", "self_verse_interest_profiles", "self_verse_target_signal_stats"];
    for (const t of selfTables) { for (const v of [VA, VB]) await admin.from(t).delete().eq("verse_id", v); }
    for (const v of [VA, VB]) {
      await admin.from("verse_sub_accounts").delete().eq("verse_id", v);
      await admin.from("verse_memberships").delete().eq("verse_id", v);
      await admin.from("verses").delete().eq("verse_id", v);
    }

    let residue = 0;
    for (const v of [VA, VB]) {
      const pc = (await admin.from("rora_posts").select("*", { count: "exact", head: true }).eq("verse_id", String(v))).count || 0;
      residue += pc;
      for (const t of selfTables) {
        const c = (await admin.from(t).select("*", { count: "exact", head: true }).eq("verse_id", v)).count || 0;
        residue += c;
        if (c) console.log(`❌ residue ${t} (verse ${v}): ${c}`);
      }
      const vc = (await admin.from("verses").select("*", { count: "exact", head: true }).eq("verse_id", v)).count || 0;
      residue += vc;
    }
    for (const m of modStateRows) {
      const mc = (await admin.from("moderation_subject_state").select("*", { count: "exact", head: true }).eq("subject_type", m.subjectType).eq("subject_id", m.subjectId)).count || 0;
      residue += mc;
    }
    console.log(`${residue === 0 ? "✅" : "❌"} zero-residue check: residue=${residue}`);
    const allPass = steps.every((s) => s.pass) && residue === 0;
    console.log(`\n${allPass ? "🟢 GREEN" : "🔴 NOT GREEN"} — checks ${steps.filter((s) => s.pass).length}/${steps.length}, residue=${residue}`);
    if (!allPass) process.exitCode = 1;
  });
