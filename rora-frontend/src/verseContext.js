// VerseContext.js
//
// PHASE-4 Runtime Kernel (frontend half) + PHASE-5 Manifest Selector
//                                        + PHASE-6 Behavior Selector
//                                        + PHASE-10B-A3 Block Mode Seal.
// `useVerse()` returns the full provider value (UI state + helpers).
// `useVerseRuntime()` returns the canonical runtime-truth slice every
// block should consume instead of inventing fallback chains for verse
// identity. The selector reads from the same provider — no new context.
// `useVerseManifest()` returns the compiled manifest for this verse, or
// `null` when no manifest is available (predefined rows that pre-date
// Phase 5). Consumers must tolerate `null` and fall back to legacy props.
// `useVerseBehavior(id)` returns the declared `policy` object for a
// behavior id from `manifest.behaviors`, or `null` when manifest is
// absent or the id is not declared. Mirrors `resolveBehavior(ctx, id)`
// on the backend.
// `useVerseBlockMode()` returns 'predefined' | 'self_verse'. Predefined
// blocks must NOT read adaptive context — `useVerseBlockAdaptation`,
// `useVerseRegionPolicy`, and `useVerseBehavior` are sealed for them.
//
// See: docs/self-verse-rebuild/phase-5/PHASE_5_RUNTIME_ENRICHMENT_MODEL.md
//      docs/self-verse-rebuild/phase-6/PHASE_6_BEHAVIOR_CONTRACT_DECISION.md
//      docs/self-verse-rebuild/phase-10/PHASE_10B_A3_*
import { createContext, useContext } from "react";

export const BLOCK_MODE_PREDEFINED = "predefined";
export const BLOCK_MODE_SELF_VERSE = "self_verse";

const INERT_REGION_POLICY = Object.freeze({
  shape: "predefined",
  regions: [],
  acceptedBlockRoles: [],
  sharedDataHints: [],
});

const INERT_BLOCK_ADAPTATION = Object.freeze({
  blockMode:          BLOCK_MODE_PREDEFINED,
  regionId:           null,
  regionRole:         "predefined",
  regionPriority:     "predefined",
  regionDensity:      "predefined",
  archetype:          null,
  styleProfile:       null,
  defaultSurface:     null,
  regionShape:        null,
  acceptedBlockRoles: [],
  sharedDataHints:    [],
});

export const VerseContext = createContext(null);

export function useVerse() {
  const ctx = useContext(VerseContext);
  if (!ctx) {
    throw new Error("useVerse must be used inside VerseContext.Provider");
  }
  return ctx;
}

export function useVerseRuntime() {
  const ctx = useContext(VerseContext);
  if (!ctx) {
    throw new Error("useVerseRuntime must be used inside VerseContext.Provider");
  }
  if (ctx.verseRuntime) return ctx.verseRuntime;
  // Defensive fallback: if a provider hasn't been updated to publish
  // verseRuntime yet, derive a best-effort slice from the legacy fields.
  const sub = ctx.userSubAccount || null;
  const manifest = ctx.verseManifest !== undefined
    ? ctx.verseManifest
    : (ctx.rawPayload && typeof ctx.rawPayload === "object" && (
      (ctx.rawPayload.manifest && typeof ctx.rawPayload.manifest === "object")
      || (ctx.rawPayload.verse?.manifest && typeof ctx.rawPayload.verse.manifest === "object")
    )
      ? (ctx.rawPayload.manifest || ctx.rawPayload.verse?.manifest)
      : null);
  const verseId = ctx.verseId ?? null;
  const verseType =
    sub?.versetype ??
    manifest?.verseType ??
    ctx.rawPayload?.verseType ??
    "";
  const manifestMode =
    manifest?.kind === "self-verse"
      ? "self-verse"
      : manifest?.kind === "predefined"
      ? "predefined"
      : null;
  return {
    userId: ctx.userId ?? null,
    verseId,
    verseName: ctx.verseName ?? null,
    verseType,
    subaccountId: sub?.id ?? null,
    subaccount: sub,
    mode: manifestMode || (verseId != null ? "self-verse" : "predefined"),
  };
}

export function useVerseManifest() {
  const ctx = useContext(VerseContext);
  if (!ctx) {
    throw new Error("useVerseManifest must be used inside VerseContext.Provider");
  }
  return manifestFromContext(ctx);
}

function manifestFromContext(ctx) {
  if (ctx.verseManifest !== undefined) return ctx.verseManifest;
  // Defensive fallback: if a provider hasn't been updated to publish
  // verseManifest yet, derive it from rawPayload.manifest if present.
  const fromRaw = ctx.rawPayload && typeof ctx.rawPayload === "object"
    ? (ctx.rawPayload.manifest || ctx.rawPayload.verse?.manifest || null)
    : null;
  return fromRaw && typeof fromRaw === "object" ? fromRaw : null;
}

// PHASE 10B-A3 Task 2 — block mode resolver. Returns 'self_verse' when
// the active manifest is a self-verse manifest (kind === 'self-verse' or
// runtime.blockMode === 'self_verse'); 'predefined' otherwise. This is
// the single source of truth for sealing predefined blocks against
// adaptive inputs.
export function useVerseBlockMode() {
  const manifest = useVerseManifest();
  return blockModeFromManifest(manifest);
}

function blockModeFromManifest(manifest) {
  if (!manifest || typeof manifest !== "object") return BLOCK_MODE_PREDEFINED;
  if (manifest.runtime && manifest.runtime.blockMode === BLOCK_MODE_SELF_VERSE) {
    return BLOCK_MODE_SELF_VERSE;
  }
  if (manifest.kind === "self-verse") return BLOCK_MODE_SELF_VERSE;
  return BLOCK_MODE_PREDEFINED;
}

export function useVerseBehavior(behaviorId) {
  const blockMode = useVerseBlockMode();
  const manifest = useVerseManifest();
  // Sealed: predefined blocks ignore self-verse behavior policies.
  if (blockMode !== BLOCK_MODE_SELF_VERSE) return null;
  if (!manifest || !Array.isArray(manifest.behaviors)) return null;
  if (typeof behaviorId !== "string" || !behaviorId) return null;
  const entry = manifest.behaviors.find((b) => b && b.id === behaviorId);
  if (!entry || !entry.policy || typeof entry.policy !== "object") return null;
  return entry.policy;
}

// PHASE 10B-A2 Task 2 — region orchestration accessor.
// PHASE 10B-A3 Task 2 — sealed for predefined blocks: predefined verses
// are not adaptive, so their blocks always observe `null` here even if
// the upstream payload happened to carry a regionPolicy field.
export function useVerseRegionPolicy() {
  const blockMode = useVerseBlockMode();
  const manifest = useVerseManifest();
  if (blockMode !== BLOCK_MODE_SELF_VERSE) return null;
  const rp = manifest?.runtime?.regionPolicy;
  if (!rp || typeof rp !== "object") return null;
  return rp;
}

// PHASE 10B-A2 Task 1 — block adaptation accessor.
// PHASE 10B-A3 Task 2 — sealed for predefined blocks: returns the inert
// snapshot (no archetype, no region role) so a predefined block cannot
// accidentally adapt its presentation off self-verse adaptive context.
// Self-verse blocks resolve the active region policy as before.
export function useVerseBlockAdaptation(regionId) {
  const blockMode = useVerseBlockMode();
  const manifest = useVerseManifest();
  if (blockMode !== BLOCK_MODE_SELF_VERSE) {
    return { ...INERT_BLOCK_ADAPTATION, regionId: regionId || null };
  }
  const rp = manifest?.runtime?.regionPolicy;
  const archetype = manifest?.runtime?.archetype || null;
  const styleProfile = manifest?.runtime?.styleProfile || null;
  const defaultSurface = manifest?.runtime?.defaultSurface || null;
  const regionShape = rp?.shape || null;
  const declared = Array.isArray(rp?.regions)
    ? rp.regions.find((r) => r && r.id === regionId)
    : null;
  return {
    blockMode:      BLOCK_MODE_SELF_VERSE,
    regionId:       regionId || null,
    regionRole:     declared?.role || (regionId === "center" ? "primary-content" : "sub"),
    regionPriority: declared?.priority || (regionId === "center" ? "primary" : "sub"),
    regionDensity:  declared?.density || "normal",
    archetype,
    styleProfile,
    defaultSurface,
    regionShape,
    acceptedBlockRoles: Array.isArray(rp?.acceptedBlockRoles) ? rp.acceptedBlockRoles : [],
    sharedDataHints:    Array.isArray(rp?.sharedDataHints)    ? rp.sharedDataHints    : [],
  };
}

// PHASE 10B-A3 Task 2 — verse capability + support accessors. Sealed
// for predefined: returns null. Self-verse blocks read the manifest's
// declared capabilities and the supportAttachment slice that came in
// with the rendered payload.
export function useVerseCapabilities() {
  const blockMode = useVerseBlockMode();
  const manifest = useVerseManifest();
  if (blockMode !== BLOCK_MODE_SELF_VERSE) return null;
  return manifest?.capabilities || null;
}

export function useVerseSupportAttachment() {
  const ctx = useContext(VerseContext);
  if (!ctx) return null;
  // This accessor also works outside a provider; resolve from the context
  // already read above instead of conditionally calling another hook.
  const blockMode = blockModeFromManifest(manifestFromContext(ctx));
  if (blockMode !== BLOCK_MODE_SELF_VERSE) return null;
  const fromCtx = ctx.verseSupportAttachment;
  if (fromCtx && typeof fromCtx === "object") return fromCtx;
  const fromRaw = ctx.rawPayload?.supportAttachment;
  if (fromRaw && typeof fromRaw === "object") return fromRaw;
  return null;
}
