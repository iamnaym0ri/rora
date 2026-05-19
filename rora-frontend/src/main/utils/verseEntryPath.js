// SELF-VERSE REBUILD — Phase 10B Task 2 helper
// Owner: shared frontend utility
// Policy: Single source of truth for "what URL do I navigate to when I enter
//   this verse?" Reads the compiled manifest's `runtime.defaultSurface` when
//   present and falls back to `/feed` only when the manifest is unavailable.
//   All entry-point call sites (myverses showcase, invite-accept, inbox
//   accept) MUST go through this helper rather than hardcoding `/feed`.
//
// Accepted verse shapes:
//   - `verse.compiled_payload.manifest.runtime.defaultSurface` (canonical,
//     emitted by the Phase 5 compiler)
//   - `verse.manifest.runtime.defaultSurface`                  (already-flat)
//   - `verse.runtime.defaultSurface`                           (one-level flat)
//   - `verse.defaultSurface`                                   (server-rolled, camelCase)
//   - `verse.default_surface`                                  (server-rolled, snake_case from RPC)
//
// See: docs/self-verse-rebuild/phase-10/PHASE_10B_CLAUDE_REPAIR_PLAN.md
//      docs/self-verse-rebuild/phase-5/PHASE_5_RUNTIME_ENRICHMENT_MODEL.md

const KNOWN_SURFACES = new Set([
  "feed",
  "explore",
  "messages",
  "board",
  "profile",
  "chat",
  "lobby",
]);

// Surface inference from a row's compiled `routes`. The `/verses/mine` RPC
// historically omitted manifest.runtime.defaultSurface, so when the explicit
// fields are missing we look at the routes the compiler actually emitted and
// pick the highest-priority surface that exists. The order encodes intent:
//   - `messages` first, because chat_community / channel_hub recipes live
//     here and their `feed` route is a generic chatLobby fallback (the
//     channel hub does NOT render on /feed).
//   - `board` before `feed`, because boards_collection archetypes default to
//     /board (and their /feed is also a fallback).
//   - `feed` last, because every archetype has one but it is the wrong
//     landing for the recipes above.
const ROUTES_PREFERENCE = ["messages", "board", "feed", "explore", "profile"];

function pickSurfaceFromRoutes(verse) {
  const routes = verse?.routes && typeof verse.routes === "object" ? verse.routes : null;
  if (!routes) return null;
  for (const candidate of ROUTES_PREFERENCE) {
    if (routes[candidate]) return candidate;
  }
  return null;
}

function pickDefaultSurface(verse) {
  if (!verse || typeof verse !== "object") return null;
  const candidates = [
    verse?.compiled_payload?.manifest?.runtime?.defaultSurface,
    verse?.manifest?.runtime?.defaultSurface,
    verse?.runtime?.defaultSurface,
    verse?.defaultSurface,
    verse?.default_surface,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim().toLowerCase();
  }
  const fromRoutes = pickSurfaceFromRoutes(verse);
  if (fromRoutes) return fromRoutes;
  return null;
}

export function resolveDefaultSurface(verse, { fallback = "feed" } = {}) {
  const picked = pickDefaultSurface(verse);
  if (picked && KNOWN_SURFACES.has(picked)) return picked;
  return fallback;
}

/**
 * Build the entry-route path for a verse.
 *
 * Honors `compiled_payload.manifest.runtime.defaultSurface`; falls back to
 * `/feed` (or the caller's `fallback`) when no surface is declared.
 *
 * @param {object} verse  Verse row (must carry `slug`).
 * @param {object} [opts]
 * @param {string} [opts.fallback]  Surface to use when none is declared. Default `"feed"`.
 * @returns {string|null}  e.g. "/verse/lush/board". Returns `null` when slug is missing.
 */
export function resolveVerseEntryPath(verse, { fallback = "feed" } = {}) {
  const slug = String(verse?.slug || "").trim();
  if (!slug) return null;
  const surface = resolveDefaultSurface(verse, { fallback });
  return `/verse/${encodeURIComponent(slug)}/${surface}`;
}

/**
 * Build the entry-route path from a slug + an explicit surface (or verse).
 * Handy when the caller already has the slug in hand but wants the same
 * fallback semantics.
 */
export function resolveVerseEntryPathFromSlug(slug, verse, { fallback = "feed" } = {}) {
  const trimmed = String(slug || "").trim();
  if (!trimmed) return null;
  const surface = resolveDefaultSurface(verse, { fallback });
  return `/verse/${encodeURIComponent(trimmed)}/${surface}`;
}
