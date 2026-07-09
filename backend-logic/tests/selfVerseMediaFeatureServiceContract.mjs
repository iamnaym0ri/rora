// Self-Verse Media Features — Phase 4B service contract.
// ----------------------------------------------------------------------------
// Behavior tests for the generic media/vector feature layer against an
// in-memory model and a MOCKED embedding adapter (no DB, no worker, no
// network). Proves:
//   1. honest input extraction (video without a thumbnail NEVER yields a
//      visual feature; caption embedding is text, not video understanding);
//   2. dimension/model validation + source_hash idempotence;
//   3. feature keying by verse_id + recipe_key + target_type + target_id +
//      feature_kind;
//   4. fail-closed target access (cross-verse / moderated / lookup-failure
//      targets are skipped, related results never leak inaccessible posts);
//   5. similarity/cluster scope isolation (never cross verse, recipe, kind,
//      or model);
//   6. raw vectors never appear in any externally consumable summary;
//   7. graceful feature_store_absent degradation.

import assert from "node:assert/strict";
import {
  FEATURE_STORE_ABSENT,
  SELF_VERSE_FEATURE_LIMITS,
  isSelfVerseMediaFeatureSupportedRecipe,
  normalizeSelfVerseFeatureTarget,
  classifySelfVerseMediaItem,
  extractVideoThumbnailUrl,
  extractSelfVerseTargetFeatureInputs,
  buildSelfVerseFeatureSourceHash,
  parseVectorLiteral,
  vectorToLiteral,
  cosineSimilarity,
  normalizedCentroid,
  buildSelfVerseMediaFeatureSummary,
  buildSelfVerseAdaptiveCandidateFacts,
  resolveSelfVerseFeatureTargetAccess,
  enqueueSelfVerseTargetFeatureJobsForPost,
  generateSelfVerseTargetFeature,
  generateSelfVerseTargetFeatures,
  processSelfVerseFeatureJobs,
  findSelfVerseSimilarTargets,
  findSelfVerseRelatedTargets,
  assignSelfVerseMediaClusters,
  getSelfVerseMediaClusters,
  getSelfVerseTargetFeatures,
} from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js";
import {
  SELF_VERSE_EMBEDDING_MODEL,
  SELF_VERSE_EMBEDDING_DIM,
  validateSelfVerseEmbedding,
  embedSelfVerseText,
  embedSelfVerseImage,
} from "../verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js";

let passed = 0;
const run = (label, fn) =>
  Promise.resolve()
    .then(fn)
    .then(() => {
      passed += 1;
      console.log(`✓ ${label}`);
    })
    .catch((err) => {
      console.error(`✗ ${label}\n  ${err.message}`);
      process.exitCode = 1;
    });

// ─── helpers ─────────────────────────────────────────────────────────────────

const DIM = SELF_VERSE_EMBEDDING_DIM;

function unitVec(i) {
  const v = new Array(DIM).fill(0);
  v[i % DIM] = 1;
  return v;
}

function blendVec(i, j, wi = 0.9, wj = 0.4359) {
  const v = new Array(DIM).fill(0);
  v[i % DIM] = wi;
  v[j % DIM] = wj;
  const n = Math.sqrt(wi * wi + wj * wj);
  return v.map((x) => x / n);
}

function makeMockAdapter({ imageResult = null, textResult = null } = {}) {
  const calls = { image: [], text: [] };
  return {
    calls,
    embedSelfVerseImages: async (urls) => {
      calls.image.push(urls);
      return (
        imageResult || {
          ok: true,
          embedding: unitVec(0),
          model: SELF_VERSE_EMBEDDING_MODEL,
          dim: DIM,
          version: "1",
        }
      );
    },
    embedSelfVerseText: async (text) => {
      calls.text.push(text);
      return (
        textResult || {
          ok: true,
          embedding: unitVec(1),
          model: SELF_VERSE_EMBEDDING_MODEL,
          dim: DIM,
          version: "1",
        }
      );
    },
  };
}

// In-memory model implementing the selfVerseMediaFeatureModel surface. Keys
// mirror the real PKs so scope semantics are exercised for real.
function makeMemoryModel({ posts = {}, absent = false } = {}) {
  const features = new Map();
  const clusters = new Map();
  const jobs = new Map();
  const fKey = (r) => `${r.verse_id}|${r.recipe_key}|${r.target_type}|${r.target_id}|${r.feature_kind}`;
  const cKey = (r) => `${r.verse_id}|${r.recipe_key}|${r.cluster_id}`;
  const jKey = (r) => `${r.verse_id}|${r.recipe_key}|${r.target_type}|${r.target_id}|${r.feature_kind}`;
  const gone = () => ({ ok: false, code: FEATURE_STORE_ABSENT });

  return {
    _features: features,
    _clusters: clusters,
    _jobs: jobs,
    calls: { vectorListScopes: [] },
    async fetchFeatureTargetPost(postId) {
      const post = posts[String(postId)];
      return { ok: true, post: post || null };
    },
    async upsertTargetFeature(row) {
      if (absent) return gone();
      const key = fKey(row);
      const next = { cluster_ids: [], ...features.get(key), ...row };
      features.set(key, next);
      return { ok: true, feature: { ...next } };
    },
    async getTargetFeature({ verseId, recipeKey, targetType, targetId, featureKind }) {
      if (absent) return gone();
      const key = `${verseId}|${recipeKey}|${targetType}|${targetId}|${featureKind}`;
      return { ok: true, feature: features.has(key) ? { ...features.get(key) } : null };
    },
    async listTargetFeatures({ verseId, recipeKey, targetType = null, targetId = null, featureKind = null, status = null }) {
      if (absent) return gone();
      const out = [...features.values()].filter(
        (f) =>
          f.verse_id === Number(verseId) &&
          f.recipe_key === String(recipeKey) &&
          (!targetType || f.target_type === targetType) &&
          (targetId == null || f.target_id === String(targetId)) &&
          (!featureKind || f.feature_kind === featureKind) &&
          (!status || f.status === status)
      );
      return { ok: true, features: out.map((f) => ({ ...f })) };
    },
    async listTargetFeatureVectors({ verseId, recipeKey, featureKind }) {
      if (absent) return gone();
      this.calls.vectorListScopes.push({ verseId, recipeKey, featureKind });
      const out = [...features.values()].filter(
        (f) =>
          f.verse_id === Number(verseId) &&
          f.recipe_key === String(recipeKey) &&
          f.feature_kind === String(featureKind) &&
          f.status === "ready" &&
          f.embedding != null
      );
      return { ok: true, features: out.map((f) => ({ ...f })) };
    },
    async markTargetFeaturesStaleForPost({ verseId, postId }) {
      if (absent) return gone();
      let n = 0;
      for (const f of features.values()) {
        if (f.verse_id === Number(verseId) && f.source_post_id === Number(postId)) {
          f.status = "stale";
          n += 1;
        }
      }
      return { ok: true, staled: n };
    },
    async updateFeatureClusterIds({ verseId, recipeKey, targetType, targetId, featureKind, clusterIds }) {
      if (absent) return gone();
      const key = `${verseId}|${recipeKey}|${targetType}|${targetId}|${featureKind}`;
      const f = features.get(key);
      if (f) f.cluster_ids = clusterIds;
      return { ok: true };
    },
    async upsertMediaCluster(row) {
      if (absent) return gone();
      const key = cKey(row);
      clusters.set(key, { ...clusters.get(key), ...row });
      return { ok: true, cluster: { ...clusters.get(key) } };
    },
    async listMediaClusters({ verseId, recipeKey, featureKind = null }) {
      if (absent) return gone();
      const out = [...clusters.values()].filter(
        (c) =>
          c.verse_id === Number(verseId) &&
          c.recipe_key === String(recipeKey) &&
          (!featureKind || c.feature_kind === featureKind)
      );
      return { ok: true, clusters: out.map((c) => ({ ...c })) };
    },
    async enqueueFeatureJob(row) {
      if (absent) return gone();
      const key = jKey(row);
      const job = { id: key, ...jobs.get(key), ...row, status: "pending", attempts: 0 };
      jobs.set(key, job);
      return { ok: true, job: { ...job } };
    },
    async claimFeatureJobs({ verseId = null, recipeKey = null, limit = 5 }) {
      if (absent) return gone();
      const claimed = [];
      for (const job of jobs.values()) {
        if (claimed.length >= limit) break;
        if (job.status !== "pending") continue;
        if (verseId != null && job.verse_id !== Number(verseId)) continue;
        if (recipeKey && job.recipe_key !== String(recipeKey)) continue;
        job.status = "processing";
        claimed.push({ ...job });
      }
      return { ok: true, jobs: claimed };
    },
    async completeFeatureJob({ id, status, lastError = null }) {
      if (absent) return gone();
      const job = jobs.get(id);
      if (job) {
        job.status = status;
        job.last_error = lastError;
      }
      return { ok: true };
    },
    async rpcSimilarTargets({ verseId, recipeKey, featureKind, queryEmbeddingLiteral, embeddingModel, limit, excludeTargetType, excludeTargetId }) {
      if (absent) return gone();
      const query = parseVectorLiteral(queryEmbeddingLiteral);
      const rows = [...features.values()]
        .filter(
          (f) =>
            f.verse_id === Number(verseId) &&
            f.recipe_key === String(recipeKey) &&
            f.feature_kind === String(featureKind) &&
            f.embedding_model === String(embeddingModel) &&
            f.status === "ready" &&
            f.embedding != null &&
            !(excludeTargetType && excludeTargetId && f.target_type === excludeTargetType && f.target_id === String(excludeTargetId))
        )
        .map((f) => ({
          target_type: f.target_type,
          target_id: f.target_id,
          source_post_id: f.source_post_id,
          media_type: f.media_type,
          similarity: cosineSimilarity(query, parseVectorLiteral(f.embedding)),
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);
      return { ok: true, rows };
    },
    async rpcRelatedTargets({ verseId, recipeKey, targetType, targetId, featureKind, limit }) {
      if (absent) return gone();
      const baseKey = `${verseId}|${recipeKey}|${targetType}|${targetId}|${featureKind}`;
      const base = features.get(baseKey);
      if (!base || base.status !== "ready" || base.embedding == null) return { ok: true, rows: [] };
      return this.rpcSimilarTargets({
        verseId,
        recipeKey,
        featureKind,
        queryEmbeddingLiteral: base.embedding,
        embeddingModel: base.embedding_model,
        limit,
        excludeTargetType: targetType,
        excludeTargetId: targetId,
      });
    },
  };
}

const RECIPE = "discovery_loop";
const dlMeta = (extra = {}) => ({ discoveryLoop: { kind: "media_post", mediaType: "image", ...extra } });

// ─── A. Pure helpers ─────────────────────────────────────────────────────────

await run("recipe support gate", () => {
  assert.equal(isSelfVerseMediaFeatureSupportedRecipe("discovery_loop"), true);
  assert.equal(isSelfVerseMediaFeatureSupportedRecipe("reader"), false);
  assert.equal(isSelfVerseMediaFeatureSupportedRecipe(""), false);
});

await run("target normalization: post numeric only, resource id shape, junk rejected", () => {
  assert.deepEqual(normalizeSelfVerseFeatureTarget({ targetType: "post", targetId: 42 }), {
    ok: true, targetType: "post", targetId: "42",
  });
  assert.equal(normalizeSelfVerseFeatureTarget({ targetType: "post", targetId: "abc" }).ok, false);
  assert.equal(normalizeSelfVerseFeatureTarget({ targetType: "resource", targetId: "0f9b1c2d-1111-4222-8333-abcdefabcdef" }).ok, true);
  assert.equal(normalizeSelfVerseFeatureTarget({ targetType: "profile", targetId: "1" }).ok, false);
  assert.equal(normalizeSelfVerseFeatureTarget({ targetType: "post", targetId: "" }).ok, false);
});

await run("media item classification mirrors the metadata module", () => {
  assert.equal(classifySelfVerseMediaItem({ kind: "image", url: "https://x/a.jpg" }), "image");
  assert.equal(classifySelfVerseMediaItem({ kind: "video", url: "https://x/a.mp4" }), "video");
  assert.equal(classifySelfVerseMediaItem({ url: "https://x/a.gif" }), "gif");
  assert.equal(classifySelfVerseMediaItem({ type: "video/mp4", url: "https://x/a" }), "video");
  assert.equal(classifySelfVerseMediaItem({}), null);
});

await run("video thumbnail extraction reads real thumbnail fields only", () => {
  assert.equal(extractVideoThumbnailUrl({ thumbnailUrl: "https://x/t.jpg" }), "https://x/t.jpg");
  assert.equal(extractVideoThumbnailUrl({ posterUrl: "https://x/p.jpg" }), "https://x/p.jpg");
  assert.equal(extractVideoThumbnailUrl({ url: "https://x/a.mp4" }), null);
});

await run("input extraction: image post → clip_image + clip_text, cover first, capped, deduped", () => {
  const media = [
    { kind: "image", url: "https://x/1.jpg" },
    { kind: "image", url: "https://x/cover.jpg", isCover: true },
    { kind: "image", url: "https://x/1.jpg" },
    { kind: "image", url: "https://x/2.jpg" },
    { kind: "image", url: "https://x/3.jpg" },
    { kind: "image", url: "https://x/4.jpg" },
  ];
  const { inputs } = extractSelfVerseTargetFeatureInputs({
    caption: "sunset scan",
    media,
    metadata: dlMeta({ tags: ["dusk"], title: "Dusk" }),
  });
  const img = inputs.find((i) => i.featureKind === "clip_image");
  const txt = inputs.find((i) => i.featureKind === "clip_text");
  assert.ok(img && txt);
  assert.equal(img.imageUrls[0], "https://x/cover.jpg");
  assert.equal(img.imageUrls.length, SELF_VERSE_FEATURE_LIMITS.IMAGE_URLS_MAX);
  assert.equal(new Set(img.imageUrls).size, img.imageUrls.length);
  assert.ok(txt.text.includes("Dusk") && txt.text.includes("dusk"));
});

await run("VIDEO HONESTY: video without thumbnail gets NO visual feature", () => {
  const { inputs } = extractSelfVerseTargetFeatureInputs({
    caption: "clip of the show",
    media: [{ kind: "video", url: "https://x/a.mp4" }],
    metadata: dlMeta({ mediaType: "video" }),
  });
  assert.deepEqual(inputs.map((i) => i.featureKind), ["clip_text"]);
});

await run("video WITH a real thumbnail gets thumbnail_image (not clip_image)", () => {
  const { inputs } = extractSelfVerseTargetFeatureInputs({
    caption: "clip",
    media: [{ kind: "video", url: "https://x/a.mp4", thumbnailUrl: "https://x/a-thumb.jpg" }],
    metadata: dlMeta({ mediaType: "video" }),
  });
  const kinds = inputs.map((i) => i.featureKind);
  assert.ok(kinds.includes("thumbnail_image"));
  assert.ok(!kinds.includes("clip_image"));
  assert.deepEqual(inputs.find((i) => i.featureKind === "thumbnail_image").imageUrls, ["https://x/a-thumb.jpg"]);
});

await run("non-discovery-loop metadata (no projection) still yields caption text only", () => {
  const { inputs } = extractSelfVerseTargetFeatureInputs({
    caption: "plain caption",
    media: [],
    metadata: {},
  });
  assert.deepEqual(inputs.map((i) => i.featureKind), ["clip_text"]);
});

await run("source hash: deterministic, input- and model-sensitive", () => {
  const a = buildSelfVerseFeatureSourceHash({ featureKind: "clip_image", imageUrls: ["u1", "u2"] });
  const b = buildSelfVerseFeatureSourceHash({ featureKind: "clip_image", imageUrls: ["u1", "u2"] });
  const c = buildSelfVerseFeatureSourceHash({ featureKind: "clip_image", imageUrls: ["u1", "u3"] });
  const d = buildSelfVerseFeatureSourceHash({ featureKind: "clip_image", imageUrls: ["u1", "u2"], model: "other/model" });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
});

await run("vector helpers: literal roundtrip, dimension rejection, centroid norm", () => {
  const v = blendVec(0, 1);
  const parsed = parseVectorLiteral(vectorToLiteral(v));
  assert.ok(parsed && Math.abs(cosineSimilarity(v, parsed) - 1) < 1e-4);
  assert.equal(parseVectorLiteral("[1,2,3]"), null);
  assert.equal(validateSelfVerseEmbedding([1, 2, 3]), null);
  const c = normalizedCentroid([unitVec(0), unitVec(1)]);
  assert.ok(Math.abs(cosineSimilarity(c, c) - 1) < 1e-6);
});

await run("feature summary structurally excludes vectors", () => {
  const summary = buildSelfVerseMediaFeatureSummary({
    target_type: "post", target_id: "9", feature_kind: "clip_image",
    embedding: vectorToLiteral(unitVec(0)), centroid: "junk",
    status: "ready", cluster_ids: ["cluster_ab"], embedding_model: "m",
  });
  assert.ok(!("embedding" in summary));
  assert.ok(!("centroid" in summary));
  assert.equal(summary.targetId, "9");
  assert.deepEqual(summary.clusterIds, ["cluster_ab"]);
});

await run("adaptive candidate facts are flat, vector-free, viewer-suppression aware", () => {
  const facts = buildSelfVerseAdaptiveCandidateFacts({
    targetType: "post", targetId: "5",
    targetStats: { positive_score: 3.5, negative_score: 1, safety_state: null },
    featureSummaries: [
      { featureKind: "clip_image", status: "ready", clusterIds: ["cluster_a"] },
      { featureKind: "clip_text", status: "ready", clusterIds: [] },
      { featureKind: "thumbnail_image", status: "failed", clusterIds: [] },
    ],
    viewerSuppressions: [{ targetType: "post", targetId: "5" }],
  });
  assert.equal(facts.suppressedForViewer, true);
  assert.equal(facts.hasVisualFeature, true);
  assert.equal(facts.hasTextFeature, true);
  assert.deepEqual(facts.clusterIds, ["cluster_a"]);
  assert.ok(!("embedding" in facts));
});

// ─── B. Generation ───────────────────────────────────────────────────────────

await run("clip_image generation: ready row, model+dim recorded, safe summary", async () => {
  const model = makeMemoryModel();
  const adapter = makeMockAdapter();
  const res = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "100",
    featureKind: "clip_image", imageUrls: ["https://x/a.jpg"], mediaType: "image",
  }, { model, adapter });
  assert.equal(res.ok, true);
  assert.equal(res.generated, true);
  assert.ok(!("embedding" in res.feature));
  const stored = model._features.get(`7|${RECIPE}|post|100|clip_image`);
  assert.equal(stored.status, "ready");
  assert.equal(stored.embedding_model, SELF_VERSE_EMBEDDING_MODEL);
  assert.equal(stored.embedding_dim, DIM);
  assert.ok(parseVectorLiteral(stored.embedding));
});

await run("source_hash idempotence: unchanged inputs skip the worker", async () => {
  const model = makeMemoryModel();
  const adapter = makeMockAdapter();
  const args = {
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "100",
    featureKind: "clip_image", imageUrls: ["https://x/a.jpg"],
  };
  await generateSelfVerseTargetFeature(args, { model, adapter });
  const second = await generateSelfVerseTargetFeature(args, { model, adapter });
  assert.equal(second.generated, false);
  assert.equal(second.reason, "source_unchanged");
  assert.equal(adapter.calls.image.length, 1);
  const third = await generateSelfVerseTargetFeature(
    { ...args, imageUrls: ["https://x/CHANGED.jpg"] },
    { model, adapter }
  );
  assert.equal(third.generated, true);
  assert.equal(adapter.calls.image.length, 2);
});

await run("invalid worker dimension is rejected → honest failed row, no vector", async () => {
  const model = makeMemoryModel();
  const adapter = makeMockAdapter({ imageResult: { ok: false, code: "bad_dimension" } });
  const res = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "101",
    featureKind: "clip_image", imageUrls: ["https://x/a.jpg"],
  }, { model, adapter });
  assert.equal(res.generated, false);
  assert.equal(res.reason, "bad_dimension");
  const stored = model._features.get(`7|${RECIPE}|post|101|clip_image`);
  assert.equal(stored.status, "failed");
  assert.equal(stored.embedding, null);
});

await run("unconfigured worker → skipped row (degrades honestly, no fake vector)", async () => {
  const model = makeMemoryModel();
  const adapter = makeMockAdapter({ textResult: { ok: false, code: "worker_unconfigured" } });
  const res = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "102",
    featureKind: "clip_text", text: "caption",
  }, { model, adapter });
  assert.equal(res.generated, false);
  assert.equal(res.reason, "worker_unconfigured");
  assert.equal(model._features.get(`7|${RECIPE}|post|102|clip_text`).status, "skipped");
});

await run("clip_fused is reserved (deferred), visual kind without urls never generates", async () => {
  const model = makeMemoryModel();
  const adapter = makeMockAdapter();
  const fused = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "103", featureKind: "clip_fused",
  }, { model, adapter });
  assert.equal(fused.reason, "feature_kind_deferred");
  const noVisual = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "103",
    featureKind: "clip_image", imageUrls: [],
  }, { model, adapter });
  assert.equal(noVisual.reason, "no_visual_input");
  assert.equal(model._features.size, 0);
  assert.equal(adapter.calls.image.length + adapter.calls.text.length, 0);
});

await run("unsupported recipe records nothing and never calls the worker", async () => {
  const model = makeMemoryModel();
  const adapter = makeMockAdapter();
  const res = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: "reader", targetType: "post", targetId: "104",
    featureKind: "clip_image", imageUrls: ["https://x/a.jpg"],
  }, { model, adapter });
  assert.equal(res.reason, "unsupported_recipe");
  assert.equal(model._features.size, 0);
  assert.equal(adapter.calls.image.length, 0);
});

await run("absent feature store degrades honestly (feature_store_absent, no 500)", async () => {
  const model = makeMemoryModel({ absent: true });
  const adapter = makeMockAdapter();
  const res = await generateSelfVerseTargetFeature({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "105",
    featureKind: "clip_image", imageUrls: ["https://x/a.jpg"],
  }, { model, adapter });
  assert.equal(res.ok, true);
  assert.equal(res.reason, "feature_store_absent");
});

// ─── C. Access + jobs ────────────────────────────────────────────────────────

const POSTS = {
  200: { id: 200, verse_id: 7, caption: "in verse", media: [{ kind: "image", url: "https://x/a.jpg" }], visibility: "public", metadata: dlMeta(), verse_subaccount_id: 31 },
  201: { id: 201, verse_id: 8, caption: "other verse", media: [], visibility: "public", metadata: dlMeta(), verse_subaccount_id: 32 },
  202: { id: 202, verse_id: 7, caption: "video only", media: [{ kind: "video", url: "https://x/v.mp4" }], visibility: "public", metadata: dlMeta({ mediaType: "video" }), verse_subaccount_id: 33 },
  203: { id: 203, verse_id: 7, caption: "private", media: [{ kind: "image", url: "https://x/p.jpg" }], visibility: "private", metadata: dlMeta(), verse_subaccount_id: 34 },
};

await run("target access fails closed: cross-verse and missing targets look identical", async () => {
  const model = makeMemoryModel({ posts: POSTS });
  const inVerse = await resolveSelfVerseFeatureTargetAccess({ verseId: 7, targetType: "post", targetId: "200" }, { model });
  assert.equal(inVerse.allowed, true);
  const crossVerse = await resolveSelfVerseFeatureTargetAccess({ verseId: 7, targetType: "post", targetId: "201" }, { model });
  assert.deepEqual({ allowed: crossVerse.allowed, reason: crossVerse.reason }, { allowed: false, reason: "target_not_found" });
  const missing = await resolveSelfVerseFeatureTargetAccess({ verseId: 7, targetType: "post", targetId: "999" }, { model });
  assert.equal(missing.reason, "target_not_found");
  const resource = await resolveSelfVerseFeatureTargetAccess({ verseId: 7, targetType: "resource", targetId: "0f9b1c2d-1111-4222-8333-abcdefabcdef" }, { model });
  assert.equal(resource.reason, "target_type_deferred");
});

await run("moderated targets never get features; moderation failure fails closed", async () => {
  const model = makeMemoryModel({ posts: POSTS });
  const removed = await resolveSelfVerseFeatureTargetAccess(
    { verseId: 7, targetType: "post", targetId: "200" },
    { model, getModerationState: async () => ({ visibility_state: "removed" }) }
  );
  assert.equal(removed.reason, "content_moderated");
  const broken = await resolveSelfVerseFeatureTargetAccess(
    { verseId: 7, targetType: "post", targetId: "200" },
    { model, getModerationState: async () => { throw new Error("down"); } }
  );
  assert.equal(broken.reason, "moderation_unavailable");
});

await run("full post generation: video-only post yields clip_text and NO visual rows", async () => {
  const model = makeMemoryModel({ posts: POSTS });
  const adapter = makeMockAdapter();
  const res = await generateSelfVerseTargetFeatures({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "202",
  }, { model, adapter });
  assert.equal(res.ok, true);
  assert.equal(res.generated, 1);
  const kinds = [...model._features.values()].map((f) => f.feature_kind);
  assert.deepEqual(kinds, ["clip_text"]);
  assert.equal(adapter.calls.image.length, 0);
});

await run("enqueue plans honest kinds and re-arm marks old rows stale on update", async () => {
  const model = makeMemoryModel({ posts: POSTS });
  const adapter = makeMockAdapter();
  const created = await enqueueSelfVerseTargetFeatureJobsForPost({
    verseId: 7, recipeKey: RECIPE, post: POSTS[200],
  }, { model, adapter });
  assert.equal(created.ok, true);
  assert.deepEqual(created.plannedKinds.sort(), ["clip_image", "clip_text"]);
  assert.equal(model._jobs.size, 2);

  // simulate an existing ready feature, then an update with stale:true
  await generateSelfVerseTargetFeatures({ verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "200" }, { model, adapter });
  const updated = await enqueueSelfVerseTargetFeatureJobsForPost({
    verseId: 7, recipeKey: RECIPE, stale: true,
    post: { ...POSTS[200], media: [] }, // media removed → only text planned
  }, { model, adapter });
  assert.deepEqual(updated.plannedKinds, ["clip_text"]);
  const imgRow = model._features.get(`7|${RECIPE}|post|200|clip_image`);
  assert.equal(imgRow.status, "stale");
});

await run("job processing: done for good targets, skipped for moderated, honest counts", async () => {
  const model = makeMemoryModel({ posts: POSTS });
  const adapter = makeMockAdapter();
  await enqueueSelfVerseTargetFeatureJobsForPost({ verseId: 7, recipeKey: RECIPE, post: POSTS[200] }, { model, adapter });
  const deps = {
    model, adapter,
    getModerationState: async (_t, id) => (String(id) === "200" ? null : { visibility_state: "removed" }),
  };
  const res = await processSelfVerseFeatureJobs({ verseId: 7, recipeKey: RECIPE, limit: 10 }, deps);
  assert.equal(res.ok, true);
  assert.equal(res.claimed, 2);
  assert.equal(res.done, 2);
  const ready = [...model._features.values()].filter((f) => f.status === "ready");
  assert.equal(ready.length, 2);
});

await run("enqueue with absent store is a safe no-op for the post write path", async () => {
  const model = makeMemoryModel({ absent: true });
  const res = await enqueueSelfVerseTargetFeatureJobsForPost({
    verseId: 7, recipeKey: RECIPE, post: POSTS[200],
  }, { model, adapter: makeMockAdapter() });
  assert.equal(res.ok, true);
  assert.equal(res.enqueued, 0);
  assert.equal(res.reason, "feature_store_absent");
});

// ─── D. Similarity / related targets ─────────────────────────────────────────

async function seedFeature(model, { verseId, targetId, vec, featureKind = "clip_image", modelName = SELF_VERSE_EMBEDDING_MODEL, status = "ready", mediaType = "image" }) {
  await model.upsertTargetFeature({
    verse_id: verseId, recipe_key: RECIPE, target_type: "post", target_id: String(targetId),
    source_post_id: Number(targetId), media_type: mediaType, feature_kind: featureKind,
    embedding: vectorToLiteral(vec), embedding_model: modelName, embedding_dim: DIM,
    status, cluster_ids: [],
  });
}

await run("similarity: bad query dimension is a 400, never a query", async () => {
  const model = makeMemoryModel();
  const res = await findSelfVerseSimilarTargets({
    verseId: 7, recipeKey: RECIPE, featureKind: "clip_image", queryEmbedding: [1, 2, 3],
  }, { model, adapter: makeMockAdapter() });
  assert.equal(res.ok, false);
  assert.equal(res.httpStatus, 400);
});

await run("similarity results are scope-filtered, ordered, and vector-free", async () => {
  const model = makeMemoryModel();
  await seedFeature(model, { verseId: 7, targetId: 1, vec: unitVec(0) });
  await seedFeature(model, { verseId: 7, targetId: 2, vec: blendVec(0, 1) });
  await seedFeature(model, { verseId: 8, targetId: 3, vec: unitVec(0) }); // other verse
  await seedFeature(model, { verseId: 7, targetId: 4, vec: unitVec(0), modelName: "other/model" }); // other model
  await seedFeature(model, { verseId: 7, targetId: 5, vec: unitVec(0), featureKind: "clip_text" }); // other kind
  const res = await findSelfVerseSimilarTargets({
    verseId: 7, recipeKey: RECIPE, featureKind: "clip_image", queryEmbedding: unitVec(0), limit: 10,
  }, { model, adapter: makeMockAdapter() });
  assert.equal(res.ok, true);
  assert.deepEqual(res.targets.map((t) => t.targetId), ["1", "2"]);
  for (const t of res.targets) {
    assert.ok(!("embedding" in t));
    assert.equal(typeof t.similarity, "number");
  }
});

await run("related targets: excludes self, never leaks cross-verse/moderated/private posts", async () => {
  const posts = {
    1: { id: 1, verse_id: 7, visibility: "public", verse_subaccount_id: 41, media: [], metadata: dlMeta() },
    2: { id: 2, verse_id: 7, visibility: "public", verse_subaccount_id: 42, media: [], metadata: dlMeta() },
    3: { id: 3, verse_id: 7, visibility: "private", verse_subaccount_id: 43, media: [], metadata: dlMeta() },
    4: { id: 4, verse_id: 7, visibility: "public", verse_subaccount_id: 44, media: [], metadata: dlMeta() },
    5: { id: 5, verse_id: 9, visibility: "public", verse_subaccount_id: 45, media: [], metadata: dlMeta() }, // stale cross-verse feature row
  };
  const model = makeMemoryModel({ posts });
  await seedFeature(model, { verseId: 7, targetId: 1, vec: unitVec(0) });
  await seedFeature(model, { verseId: 7, targetId: 2, vec: blendVec(0, 1) });
  await seedFeature(model, { verseId: 7, targetId: 3, vec: unitVec(0) }); // private post
  await seedFeature(model, { verseId: 7, targetId: 4, vec: blendVec(0, 2) }); // will be moderated
  await seedFeature(model, { verseId: 7, targetId: 5, vec: unitVec(0) }); // post actually lives in verse 9
  const deps = {
    model, adapter: makeMockAdapter(),
    getModerationState: async (_t, id) => (String(id) === "4" ? { visibility_state: "removed" } : null),
  };
  const plain = await findSelfVerseRelatedTargets({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "1",
    viewerContext: { viewerSubaccountId: 99, role: "member" },
  }, deps);
  assert.equal(plain.ok, true);
  assert.deepEqual(plain.related.map((t) => t.targetId), ["2"]);
  assert.ok(plain.related.every((t) => !("embedding" in t)));

  const author = await findSelfVerseRelatedTargets({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "1",
    viewerContext: { viewerSubaccountId: 43, role: "member" },
  }, deps);
  assert.deepEqual(author.related.map((t) => t.targetId).sort(), ["2", "3"]);

  const manager = await findSelfVerseRelatedTargets({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "1",
    viewerContext: { viewerSubaccountId: 99, role: "mod" },
  }, deps);
  assert.deepEqual(manager.related.map((t) => t.targetId).sort(), ["2", "3"]);
});

await run("related targets with absent store return safe empty", async () => {
  const model = makeMemoryModel({ absent: true });
  const res = await findSelfVerseRelatedTargets({
    verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "1",
  }, { model, adapter: makeMockAdapter() });
  assert.equal(res.ok, true);
  assert.deepEqual(res.related, []);
  assert.equal(res.reason, "feature_store_absent");
});

// ─── E. Clusters ─────────────────────────────────────────────────────────────

await run("clusters: similar vectors group, isolated verse untouched, no vectors in summaries", async () => {
  const model = makeMemoryModel();
  // verse 7: two near-identical + one distant
  await seedFeature(model, { verseId: 7, targetId: 1, vec: unitVec(0) });
  await seedFeature(model, { verseId: 7, targetId: 2, vec: blendVec(0, 1, 0.98, 0.199) });
  await seedFeature(model, { verseId: 7, targetId: 3, vec: unitVec(5) });
  // verse 8: identical media — must remain a SEPARATE world
  await seedFeature(model, { verseId: 8, targetId: 9, vec: unitVec(0) });

  const res = await assignSelfVerseMediaClusters({ verseId: 7, recipeKey: RECIPE }, { model, adapter: makeMockAdapter() });
  assert.equal(res.ok, true);
  assert.equal(res.clusters.length, 1);
  assert.equal(res.clusters[0].size, 2);
  assert.ok(res.clusters[0].clusterId.startsWith("cluster_"));
  assert.ok(!("centroid" in res.clusters[0]));
  assert.deepEqual(res.clusters[0].sampleTargetIds.sort(), ["post:1", "post:2"]);

  // vector reads were scoped to verse 7 only
  assert.ok(model.calls.vectorListScopes.every((s) => s.verseId === 7 && s.recipeKey === RECIPE));
  // members stamped; distant + other-verse rows untouched
  assert.equal(model._features.get(`7|${RECIPE}|post|1|clip_image`).cluster_ids.length, 1);
  assert.equal(model._features.get(`7|${RECIPE}|post|3|clip_image`).cluster_ids.length, 0);
  assert.equal(model._features.get(`8|${RECIPE}|post|9|clip_image`).cluster_ids.length, 0);
  // cluster row is keyed inside verse 7 only
  assert.ok([...model._clusters.keys()].every((k) => k.startsWith(`7|${RECIPE}|`)));
});

await run("clusters: same media in two verses produce independent cluster rows", async () => {
  const model = makeMemoryModel();
  for (const verseId of [7, 8]) {
    await seedFeature(model, { verseId, targetId: 1, vec: unitVec(0) });
    await seedFeature(model, { verseId, targetId: 2, vec: blendVec(0, 1, 0.98, 0.199) });
  }
  const a = await assignSelfVerseMediaClusters({ verseId: 7, recipeKey: RECIPE }, { model, adapter: makeMockAdapter() });
  const b = await assignSelfVerseMediaClusters({ verseId: 8, recipeKey: RECIPE }, { model, adapter: makeMockAdapter() });
  assert.equal(a.clusters.length, 1);
  assert.equal(b.clusters.length, 1);
  assert.notEqual(
    [...model._clusters.keys()][0].split("|")[0],
    [...model._clusters.keys()][1].split("|")[0]
  );
});

await run("clusters: model-mismatched rows excluded, insufficient data handled gracefully", async () => {
  const model = makeMemoryModel();
  await seedFeature(model, { verseId: 7, targetId: 1, vec: unitVec(0), modelName: "other/model" });
  await seedFeature(model, { verseId: 7, targetId: 2, vec: unitVec(0), modelName: "other/model" });
  const res = await assignSelfVerseMediaClusters({ verseId: 7, recipeKey: RECIPE }, { model, adapter: makeMockAdapter() });
  assert.equal(res.ok, true);
  assert.equal(res.reason, "insufficient_features");
  assert.equal(model._clusters.size, 0);
});

await run("cluster + feature reads return safe summaries (store-absent honest)", async () => {
  const model = makeMemoryModel({ absent: true });
  const clusters = await getSelfVerseMediaClusters({ verseId: 7, recipeKey: RECIPE }, { model });
  assert.deepEqual(clusters, { ok: true, clusters: [], reason: "feature_store_absent" });
  const feats = await getSelfVerseTargetFeatures({ verseId: 7, recipeKey: RECIPE, targetType: "post", targetId: "1" }, { model });
  assert.deepEqual(feats, { ok: true, features: [], reason: "feature_store_absent" });
});

// ─── F. Adapter (no worker configured in tests) ──────────────────────────────

await run("adapter without EMBED_WORKER_URL degrades honestly and never fakes vectors", async () => {
  if (!process.env.EMBED_WORKER_URL && !process.env.RORA_EMBED_WORKER_URL) {
    const text = await embedSelfVerseText("hello");
    assert.deepEqual(text, { ok: false, code: "worker_unconfigured" });
    const image = await embedSelfVerseImage("https://x/a.jpg");
    assert.deepEqual(image, { ok: false, code: "worker_unconfigured" });
  }
});

await run("adapter mock path validates dimension and shape strictly", async () => {
  const good = await embedSelfVerseText("hello", {
    fetchImpl: async () => ({ ok: true, json: async () => ({ embedding: unitVec(2) }) }),
  });
  assert.equal(good.ok, true);
  assert.equal(good.dim, DIM);
  assert.equal(good.model, SELF_VERSE_EMBEDDING_MODEL);

  const shortVec = await embedSelfVerseText("hello", {
    fetchImpl: async () => ({ ok: true, json: async () => ({ embedding: [1, 2, 3] }) }),
  });
  assert.deepEqual(shortVec, { ok: false, code: "bad_dimension" });

  const junk = await embedSelfVerseText("hello", {
    fetchImpl: async () => ({ ok: true, json: async () => ({ nope: true }) }),
  });
  assert.deepEqual(junk, { ok: false, code: "bad_response" });

  const httpErr = await embedSelfVerseImage("https://x/a.jpg", {
    fetchImpl: async () => ({ ok: false, status: 500, text: async () => "boom" }),
  });
  assert.deepEqual(httpErr, { ok: false, code: "worker_error" });
});

console.log(`\nSelf-verse media feature service contract — ${passed} checks passed${process.exitCode ? " (WITH FAILURES)" : ""}`);
