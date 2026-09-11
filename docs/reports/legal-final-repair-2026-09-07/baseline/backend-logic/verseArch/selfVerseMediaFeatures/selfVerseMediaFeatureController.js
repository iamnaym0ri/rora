// SELF-VERSE MEDIA FEATURES — Phase 4B Controller (HTTP boundary)
//
// Deliberately MINIMAL surface: two MANAGER-ONLY operational endpoints (job
// processing + cluster recompute) and nothing else. Related-target /
// similarity reads stay a backend-private service until Phase 5 designs
// their product surface — no viewer-facing endpoint returns similarity,
// clusters, vectors, or any adaptive claim in Phase 4B.
//
// Trust model per request (mirrors selfVerseSignalController):
//   1. requireAuth supplies the user.
//   2. The recipe key is resolved SERVER-SIDE from the verse's compiled
//      manifest — never from the client.
//   3. The caller must be the verse owner or a manager-role member (Mode-2
//      membership subaccount) — plain members and visitors get 403.
//   4. Responses are safe count/summary shapes only — never embeddings,
//      centroids, or another member's anything.

import { logger } from "../../shared/logger.js";
import { fetchSubAccountUserForRequest } from "../shared/verseContentSubstrate.js";
import { fetchVersePayload } from "../verseModel.js";
import { supabase } from "../../shared/db.js";
import * as featureModel from "./selfVerseMediaFeatureModel.js";
import * as embeddingAdapter from "./selfVerseEmbeddingAdapter.js";
import {
  isSelfVerseMediaFeatureSupportedRecipe,
  processSelfVerseFeatureJobs,
  assignSelfVerseMediaClusters,
} from "./selfVerseMediaFeatureService.js";

// Real dependency wiring for the fail-closed generation access resolver:
// moderation subject state comes from the moderationArch repository (same
// wiring as selfVerseSignalController), so removed/quarantined posts are
// skipped during job processing.
function buildFeatureDeps() {
  return {
    model: featureModel,
    adapter: embeddingAdapter,
    getModerationState: async (subjectType, subjectId) => {
      const repoMod = await import("../../moderationArch/moderation/repository.js");
      return repoMod.getSubjectState(subjectType, subjectId);
    },
  };
}

const MANAGER_ROLES = new Set(["owner", "mod", "moderator", "admin"]);

function verseId(req) {
  const n = Number(req.params.id);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function userId(req) {
  return req.session?.user?.id || req.user?.id || null;
}

function send(res, result) {
  if (result && result.ok) return res.json(result);
  const status = result?.httpStatus || 400;
  return res.status(status).json({ error: result?.error || "request failed", code: result?.code || "ERROR" });
}

async function resolveVerseRecipeContext(vid) {
  let payload = null;
  try {
    payload = await fetchVersePayload(vid);
  } catch {
    return { recipeKey: null, verseType: null };
  }
  const manifest =
    payload && typeof payload === "object" && payload.manifest && typeof payload.manifest === "object"
      ? payload.manifest
      : null;
  return {
    recipeKey: manifest?.recipe?.key ? String(manifest.recipe.key) : null,
    verseType: manifest?.verseType ? String(manifest.verseType) : null,
  };
}

async function resolveViewerRole(vid, uid, membership) {
  try {
    const { data } = await supabase
      .from("verses")
      .select("owner_user_id")
      .eq("verse_id", vid)
      .maybeSingle();
    if (data?.owner_user_id != null && Number(data.owner_user_id) === Number(uid)) {
      return { role: "owner", isOwner: true };
    }
  } catch {
    // fall through to membership role
  }
  const role = String(membership?.role || "member").trim().toLowerCase() || "member";
  return { role, isOwner: false };
}

// Shared guard: auth → server-resolved recipe → Mode-2 membership → manager.
function managerGuard(handler, label) {
  return async (req, res) => {
    const vid = verseId(req);
    if (vid == null) return res.status(400).json({ error: "valid verse id required", code: "BAD_VERSE_ID" });
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized", code: "UNAUTHENTICATED" });
    try {
      const { recipeKey, verseType } = await resolveVerseRecipeContext(vid);
      if (!isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) {
        return res.json({ ok: true, processed: false, reason: "unsupported_recipe" });
      }
      const subAcc = await fetchSubAccountUserForRequest({ userId: uid, verseType, verseId: vid });
      if (!subAcc?.id) {
        return res.status(403).json({ error: "Active membership required", code: "FEATURE_MEMBERSHIP_REQUIRED" });
      }
      const { role, isOwner } = await resolveViewerRole(vid, uid, subAcc.membership);
      if (!isOwner && !MANAGER_ROLES.has(role)) {
        return res.status(403).json({ error: "Manager role required", code: "FEATURE_MANAGER_REQUIRED" });
      }
      return await handler({ req, res, vid, uid, recipeKey });
    } catch (err) {
      logger.error({ err, context: `selfVerseMediaFeatures.${label}`, verseId: vid }, `Self-verse media feature ${label} failed`);
      return res.status(500).json({ error: "Self-verse media feature request failed", code: "INTERNAL" });
    }
  };
}

// POST /verses/:id/self-verse/media-features/process
// Claims + processes pending feature jobs for THIS verse's recipe scope.
export const processFeatureJobs = managerGuard(async ({ req, res, vid, recipeKey }) => {
  const limit = Math.min(Math.max(1, Number(req.body?.limit) || 5), 25);
  const result = await processSelfVerseFeatureJobs({
    verseId: vid,
    recipeKey,
    limit,
    lockedBy: `verse-${vid}-manager`,
  }, buildFeatureDeps());
  return send(res, result);
}, "processFeatureJobs");

// POST /verses/:id/self-verse/media-features/clusters/recompute
// Recomputes the verse/recipe-scoped media clusters. Safe summaries only.
export const recomputeClusters = managerGuard(async ({ req, res, vid, recipeKey }) => {
  const featureKind = typeof req.body?.featureKind === "string" ? req.body.featureKind : "clip_image";
  const threshold = req.body?.threshold != null ? Number(req.body.threshold) : undefined;
  const result = await assignSelfVerseMediaClusters({
    verseId: vid,
    recipeKey,
    featureKind,
    ...(Number.isFinite(threshold) ? { threshold } : {}),
  });
  return send(res, result);
}, "recomputeClusters");
