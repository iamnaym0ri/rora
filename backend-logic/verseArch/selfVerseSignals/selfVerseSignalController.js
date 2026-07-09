// SELF-VERSE SIGNALS — Phase 4A Controller (HTTP boundary)
//
// Mirrors the verseResourceController guard pattern: resolve verseId + userId,
// translate the service `{ ok, httpStatus, code, error }` envelope into JSON,
// and convert thrown errors into a single 500.
//
// Trust model per request:
//   1. requireAuth supplies the user (route middleware).
//   2. The recipe key is resolved SERVER-SIDE from the verse's compiled
//      manifest (verses.compiled_payload.manifest.recipe.key) — a client can
//      never signal into a recipe scope its verse does not declare, and
//      predefined verses (no manifest) are never supported.
//   3. Viewer identity is the Mode-2 membership-linked subaccount
//      (fetchSubAccountUserForRequest with verseId) — the instance-native
//      actor id. No active membership → 403. Visitors are never recorded.
//   4. Target ACCESS is resolved fail-closed before anything is written:
//      post targets must belong to this verse, be moderation-visible, and be
//      readable by this viewer (public, own post, or manager); resource
//      targets ride the certified Resource Core viewer gate (getResource →
//      canViewResource). Inaccessible / removed / quarantined targets are
//      SKIPPED (recorded:false), so they can never update positive profiles.
//   5. The response is the service's safe summary only — never profile
//      internals, raw events, or another viewer's state.

import { logger } from "../../shared/logger.js";
import { fetchSubAccountUserForRequest } from "../shared/verseContentSubstrate.js";
import { fetchVersePayload } from "../verseModel.js";
import { supabase } from "../../shared/db.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { getResource as getVerseResourceForViewer } from "../resources/verseResourceService.js";
import * as signalModel from "./selfVerseSignalModel.js";
import {
  recordSelfVerseSignal,
  getSelfVerseViewerSuppressions,
  isSelfVerseSignalSupportedRecipe,
  resolveSelfVerseSignalTargetAccess,
  buildSelfVerseSignalSummary,
  validateSelfVerseSignalTarget,
} from "./selfVerseSignalService.js";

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

function guard(handler, label) {
  return async (req, res) => {
    const vid = verseId(req);
    if (vid == null) return res.status(400).json({ error: "valid verse id required", code: "BAD_VERSE_ID" });
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: "Unauthorized", code: "UNAUTHENTICATED" });
    try {
      return await handler({ req, res, vid, uid });
    } catch (err) {
      logger.error({ err, context: `selfVerseSignals.${label}`, verseId: vid }, `Self-verse signal ${label} failed`);
      return res.status(500).json({ error: "Self-verse signal request failed", code: "INTERNAL" });
    }
  };
}

// Server-side recipe resolution. Reads the persisted compiled manifest — never
// a client-submitted recipe key. Returns { recipeKey, verseType } or nulls.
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

// Viewer role: 'owner' when the verse row's owner_user_id matches, else the
// membership role (default 'member'). Same semantics as verseService's
// resolveVerseRoleForUser without re-resolving the subaccount.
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

// Real dependency wiring for the service's fail-closed access resolver:
// narrow post read (signal model), moderation subject state (moderationArch
// repository), and the certified Resource Core viewer gate (getResource →
// canViewResource; a denied viewer resolves to false, never an id-confirming
// error).
function buildTargetAccessDeps({ vid, uid }) {
  return {
    fetchPost: (postId) => signalModel.fetchSignalTargetPost(postId),
    getModerationState: async (subjectType, subjectId) => {
      const repoMod = await import("../../moderationArch/moderation/repository.js");
      return repoMod.getSubjectState(subjectType, subjectId);
    },
    canViewResource: async (resourceId) => {
      const out = await getVerseResourceForViewer({ verseId: vid, userId: uid }, String(resourceId));
      return !!out?.ok;
    },
  };
}

// POST /verses/:id/self-verse/signals
export const recordSignal = guard(async ({ req, res, vid, uid }) => {
  const body = req.body || {};

  const { recipeKey, verseType } = await resolveVerseRecipeContext(vid);
  if (!isSelfVerseSignalSupportedRecipe(recipeKey)) {
    return res.json(buildSelfVerseSignalSummary({ recorded: false, reason: "unsupported_recipe" }));
  }

  // Mode-2 membership-linked subaccount — the instance-native viewer identity.
  const subAcc = await fetchSubAccountUserForRequest({
    userId: uid,
    verseType: verseType || body.verseType,
    verseId: vid,
  });
  if (!subAcc?.id) {
    return res.status(403).json({ error: "Active membership required", code: "SIGNAL_MEMBERSHIP_REQUIRED" });
  }

  const { role, isOwner } = await resolveViewerRole(vid, uid, subAcc.membership);

  // Shape-check the target before any lookup (bad ids never hit the DB).
  const target = validateSelfVerseSignalTarget({
    targetType: body.targetType,
    targetId: body.targetId,
  });
  if (!target.ok) {
    return res.status(400).json({ error: target.error, code: "SIGNAL_INVALID_TARGET" });
  }

  const access = await resolveSelfVerseSignalTargetAccess({
    verseId: vid,
    viewerSubaccountId: subAcc.id,
    role,
    isOwner,
    recipeKey,
    targetType: target.targetType,
    targetId: target.targetId,
  }, buildTargetAccessDeps({ vid, uid }));
  if (!access.allowed) {
    return res.json(buildSelfVerseSignalSummary({ recorded: false, reason: access.reason }));
  }

  // Best-effort recipe instance stamp (nice-to-have provenance; never blocks).
  let recipeInstanceId = null;
  try {
    const instance = await getActiveRecipeInstanceForVerse(vid);
    recipeInstanceId = instance?.id || null;
  } catch {
    recipeInstanceId = null;
  }

  const result = await recordSelfVerseSignal({
    verseId: vid,
    recipeKey,
    recipeInstanceId,
    viewerUserId: uid,
    viewerSubaccountId: subAcc.id,
    actorRole: role,
    payload: body,
    traits: access.traits,
  });
  return send(res, result);
}, "recordSignal");

// GET /verses/:id/self-verse/signals/suppressions
// The viewer's OWN durable hide / not-interested list for this verse+recipe —
// the only profile-derived read any client gets, and only about itself.
export const listMySuppressions = guard(async ({ req, res, vid, uid }) => {
  const { recipeKey, verseType } = await resolveVerseRecipeContext(vid);
  if (!isSelfVerseSignalSupportedRecipe(recipeKey)) {
    return res.json({ ok: true, suppressions: [] });
  }
  const subAcc = await fetchSubAccountUserForRequest({
    userId: uid,
    verseType: verseType || req.query?.verseType,
    verseId: vid,
  });
  if (!subAcc?.id) {
    return res.status(403).json({ error: "Active membership required", code: "SIGNAL_MEMBERSHIP_REQUIRED" });
  }
  const result = await getSelfVerseViewerSuppressions({
    verseId: vid,
    recipeKey,
    viewerSubaccountId: subAcc.id,
  });
  return send(res, result);
}, "listMySuppressions");
