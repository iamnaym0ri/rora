// SELF-VERSE REBUILD — Phase 4 Runtime Kernel + Phase 5 Manifest Carrier
//                       + Phase 6 Behavior Accessor
// Owner: shared core (boundary-aware between predefined and self verse)
// Policy: Canonical runtime/kernel context for verse-aware HTTP requests.
//   `buildVerseRuntimeContext(req)` extracts (userId, verseType, verseId, mode)
//   from the request once. `attachVerseRuntimeContext` is the Express
//   middleware that places the result on `req.verseCtx`. `ensureSubaccount`
//   lazily resolves the viewer subaccount through the Phase 3 substrate.
//   `ensureManifest` (Phase 5) lazily resolves the verse's compiled manifest
//   from `verses.compiled_payload.manifest` and caches it on `ctx.manifest`.
//   `resolveBehavior` (Phase 6) returns the declared `policy` object for a
//   behavior id by reading `manifest.behaviors`; `null` on absence of
//   manifest or absence of the declared id.
//
//   Handlers consume `req.verseCtx` instead of re-parsing req.query/body.
//   The middleware never invents a verseType and never invents a verseId.
//   It never bypasses verseContentSubstrate.js for the boundary decision.
//   The manifest carrier and behavior accessor are additive: handlers that
//   do not call them are unaffected.
// Future-phase repair: Phase 7 may migrate the ~70 non-audited Mode-1
//   fetchSubAccountUser sites onto this kernel. Phase 8 may layer
//   permissions/role-derived capability fields.
// See: docs/self-verse-rebuild/phase-4/PHASE_4_RUNTIME_CONTEXT_DECISION.md
//      docs/self-verse-rebuild/phase-4/PHASE_4_ORCHESTRATION_MODEL.md
//      docs/self-verse-rebuild/phase-5/PHASE_5_RUNTIME_ENRICHMENT_MODEL.md
//      docs/self-verse-rebuild/phase-6/PHASE_6_BEHAVIOR_CONTRACT_DECISION.md

import {
  fetchSubAccountUserForRequest,
} from "./verseContentSubstrate.js";
import { fetchVersePayload } from "../verseModel.js";
import { logger } from "../../shared/logger.js";

function normalizeVerseType(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "aesthetic" ? "aesthetics" : normalized;
}

function coerceVerseId(value) {
  if (value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function pickFirst(...candidates) {
  for (const [value, source] of candidates) {
    if (value != null && value !== "") return { value, source };
  }
  return { value: null, source: "absent" };
}

/**
 * Build the canonical runtime context for a request.
 *
 * The kernel does NOT default missing fields. If `verseType` is absent the
 * handler keeps its existing 400 path. If `verseId` is absent, `mode` is
 * "predefined" and the substrate's predefined fall-through path runs.
 *
 * @param {object} req - Express request (must carry `req.user.id` after auth)
 * @returns {object} verseCtx
 */
export function buildVerseRuntimeContext(req) {
  const params = req?.params || {};
  const query = req?.query || {};
  const body = req?.body || {};
  const meta = body?.meta && typeof body.meta === "object" ? body.meta : {};

  const userId = Number(req?.user?.id) || null;

  const verseTypePick = pickFirst(
    [params.verseType, "params"],
    [query.verseType, "query"],
    [body.verseType, "body"],
    [meta.verseType, "meta"],
  );
  const verseType = normalizeVerseType(verseTypePick.value);

  const verseIdPick = pickFirst(
    [params.verseId, "params"],
    [query.verseId, "query"],
    [body.verseId, "body"],
    [meta.verseId, "meta"],
  );
  const verseId = coerceVerseId(verseIdPick.value);

  const mode = verseId != null ? "self-verse" : "predefined";

  return {
    userId,
    verseType,
    verseId,
    mode,
    source: {
      userIdFrom: userId != null ? "auth" : "absent",
      verseTypeFrom: verseType ? verseTypePick.source : "absent",
      verseIdFrom: verseId != null ? verseIdPick.source : "absent",
    },
    subaccount: null,
    // PHASE-5: lazy manifest cache. `ensureManifest(ctx)` populates this on
    // first call. `null` means either "not yet resolved" or "no manifest
    // available for this verse" (predefined rows that pre-date Phase 5).
    // Handlers must tolerate `null` and fall back to legacy behavior.
    manifest: null,
  };
}

/**
 * Express middleware: attach the runtime context to the request.
 *
 * Apply to routes whose handlers consume `req.verseCtx`. Routes not opted
 * in retain their pre-Phase-4 behavior.
 */
export function attachVerseRuntimeContext(req, _res, next) {
  req.verseCtx = buildVerseRuntimeContext(req);
  next();
}

/**
 * Lazily resolve the viewer subaccount through the Phase 3 substrate and
 * cache it on the context. Returns null when no subaccount exists.
 *
 * Handlers should call this once per request when they need the subaccount.
 * The result is memoized on `ctx.subaccount` so repeat callers within the
 * same request share the lookup.
 *
 * @param {object} ctx - req.verseCtx
 * @returns {Promise<object|null>}
 */
export async function ensureSubaccount(ctx) {
  if (!ctx) return null;
  if (ctx.subaccount) return ctx.subaccount;
  if (!ctx.userId || !ctx.verseType) return null;

  const sub = await fetchSubAccountUserForRequest({
    userId: ctx.userId,
    verseType: ctx.verseType,
    verseId: ctx.verseId,
  });
  ctx.subaccount = sub || null;
  return ctx.subaccount;
}

/**
 * Lazily resolve the verse's compiled manifest from
 * `verses.compiled_payload.manifest` and cache it on the context.
 *
 * The manifest is the canonical declarative truth this verse exposes — kind,
 * family, verseType namespace, identity coordinates, runtime preferences,
 * capabilities, declared surfaces, and the (Phase 6) behaviors slot. The
 * compiler emits it; this resolver carries it.
 *
 * Returns `null` when:
 *   - `ctx.verseId` is absent (predefined-only requests)
 *   - the verse row carries no `compiled_payload.manifest` (rows seeded
 *     before Phase 5)
 *   - the storage read fails (logged via the thrown error elsewhere)
 *
 * Mirrors `ensureSubaccount`: lazy, memoized on the context, additive.
 * Handlers that do not call this function are unaffected.
 *
 * @param {object} ctx - req.verseCtx
 * @returns {Promise<object|null>}
 */
export async function ensureManifest(ctx) {
  if (!ctx) return null;
  if (ctx.manifest) return ctx.manifest;
  if (!ctx.verseId) return null;

  let payload;
  try {
    payload = await fetchVersePayload(ctx.verseId);
  } catch (err) {
    // PHASE-10B: preserve the "return null on read failure" semantics
    // (callers depend on it for predefined rows that pre-date Phase 5),
    // but surface the failure so silent manifest-fetch errors are
    // observable in production. The Part A security report flagged
    // this as the "manifest fetch failures swallowed" observability gap.
    logger.warn(
      { err, verseId: ctx.verseId },
      "ensureManifest: payload fetch failed; returning null manifest (Phase 10B observability)"
    );
    return null;
  }
  const manifest =
    payload && typeof payload === "object" && payload.manifest && typeof payload.manifest === "object"
      ? payload.manifest
      : null;
  ctx.manifest = manifest;
  return ctx.manifest;
}

/**
 * Resolve the declared behavior policy for a behavior id.
 *
 * Behaviors are compile-time, declared truth living inside `manifest.behaviors`.
 * Each entry has the shape `{ id, kind, policy }`; this function returns the
 * `policy` object for the matching id, or `null` when:
 *   - `ctx` is missing
 *   - the manifest is absent (predefined rows that pre-date Phase 5, or any
 *     row that does not carry a manifest)
 *   - no entry with the requested `id` is declared
 *
 * The function piggybacks on `ensureManifest`'s memoization, so the storage
 * read happens at most once per request. After the manifest is resolved,
 * each `resolveBehavior` call is an in-memory array scan.
 *
 * Handlers must tolerate a `null` return and fall back to legacy literals.
 * The function never throws and never invents fallback policy.
 *
 * @param {object} ctx - req.verseCtx
 * @param {string} behaviorId - e.g. "feed.sort", "chat.presence"
 * @returns {Promise<object|null>}
 */
export async function resolveBehavior(ctx, behaviorId) {
  if (!ctx || typeof behaviorId !== "string" || !behaviorId) return null;
  const manifest = await ensureManifest(ctx);
  if (!manifest || !Array.isArray(manifest.behaviors)) return null;
  const entry = manifest.behaviors.find((b) => b && b.id === behaviorId);
  if (!entry || !entry.policy || typeof entry.policy !== "object") return null;
  return entry.policy;
}
