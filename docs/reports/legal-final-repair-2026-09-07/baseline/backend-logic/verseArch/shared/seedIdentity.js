/**
 * Seed identity contract — Phase 0 of the Aesthetic + Self-Verse data pipeline
 * reconstruction.
 *
 * WHY THIS EXISTS
 *
 * A displayed aesthetic label and the vector actually queried could diverge,
 * silently. Two independent paths were proven live against production:
 *
 *   1. Synthetic ids. `buildExploreSeedFromAesthetic` emits `id: "seed_scene"`
 *      with `kind: "aesthetic"`, but the canonical row's `seed_key` is `scene`.
 *      Live check: `seed_key = 'scene'` exists with an embedding;
 *      `seed_key = 'seed_scene'` returns zero rows, and NO seed_key anywhere
 *      carries a `seed_` prefix. So the lookup always missed.
 *
 *   2. Unhandled kinds. Explore forwards `kind` verbatim, so a database
 *      emergent card sends `kind: "emergent"` (real keys look like
 *      `emg_aesthetics_06fda36c560a`). `getFeed` only resolved the seed table
 *      for `kind === "aesthetic"`, so emergent fell through to the search
 *      -history branch and found nothing.
 *
 * In both cases the old code then fell back to the viewer's general
 * `taste_emb` while the chosen label stayed on screen — the user is told they
 * are looking at "Scene" and served their own generic taste instead.
 *
 * THE CONTRACT
 *
 *   seed = { seedKey, kind, sourcePostId? }
 *   kind ∈ canonical | emergent | post_backed | search
 *
 * Rules this module enforces:
 *
 *   - `seed_`-prefixed synthetic ids are NOT part of backend identity. They are
 *     accepted on input for backward compatibility, normalized away, and never
 *     produced.
 *   - A resolver either resolves the requested seed EXACTLY, or returns an
 *     explicit unresolved reason.
 *   - There is NO fallback to viewer taste inside seed resolution. Callers that
 *     want an unseeded feed must ask for one; they must never get one by
 *     accident because a seed failed to resolve.
 *
 * This module is deliberately dependency-injected (the caller passes the model
 * functions) so it is unit-testable without a database and so it can be reused
 * by the SQL-backed candidate path in later phases.
 */

/** Canonical seed kinds. `search` is included because the feed's seed slot also
 *  carries search-history seeds; it resolves through a different store. */
export const SEED_KINDS = Object.freeze({
  CANONICAL: "canonical",
  EMERGENT: "emergent",
  POST_BACKED: "post_backed",
  SEARCH: "search",
});

const VALID_KINDS = new Set(Object.values(SEED_KINDS));

/** Reasons a seed can fail to resolve. These are returned to the caller so the
 *  surface can render an explicit state instead of quietly serving something
 *  else. */
export const SEED_UNRESOLVED = Object.freeze({
  NO_SEED: "no_seed",
  UNKNOWN_KIND: "unknown_kind",
  NOT_FOUND: "not_found",
  NO_EMBEDDING: "no_embedding",
  LOOKUP_FAILED: "lookup_failed",
});

/** Legacy synthetic prefix emitted by the old explore seed builder. */
const LEGACY_SYNTHETIC_PREFIX = /^seed_/i;

/** Post-backed seeds ride in seedText as `__post:<id>`. */
const POST_BACKED_PATTERN = /^__post:(\d+)$/;

/**
 * Normalize whatever the client sent into the canonical seed reference.
 *
 * Accepts the legacy shapes (`seedId: "seed_scene"`, `kind: "aesthetic"`,
 * `seedText: "__post:123"`) and returns the contract shape. Never throws.
 *
 * @returns {{ok: true, seed: {seedKey: string, kind: string, sourcePostId: number|null}}
 *          | {ok: false, reason: string}}
 */
export function parseSeedRef({ seedId = null, seedKind = null, seedText = null } = {}) {
  // Post-backed seeds are identified by their seedText payload, not seedId, so
  // they are checked first — a post-backed seed may arrive with no seedId.
  const text = typeof seedText === "string" ? seedText.trim() : "";
  const postMatch = text.match(POST_BACKED_PATTERN);
  if (postMatch) {
    return {
      ok: true,
      seed: {
        seedKey: text,
        kind: SEED_KINDS.POST_BACKED,
        sourcePostId: Number(postMatch[1]),
      },
    };
  }

  const rawId = seedId == null ? "" : String(seedId).trim();
  if (!rawId) return { ok: false, reason: SEED_UNRESOLVED.NO_SEED };

  // Strip the legacy synthetic prefix. `seed_scene` and `scene` are the same
  // aesthetic; only the unprefixed form is a real `seed_key`.
  const seedKey = rawId.replace(LEGACY_SYNTHETIC_PREFIX, "").trim();
  if (!seedKey) return { ok: false, reason: SEED_UNRESOLVED.NO_SEED };

  const kind = normalizeSeedKind(seedKind, seedKey);
  if (!kind) return { ok: false, reason: SEED_UNRESOLVED.UNKNOWN_KIND };

  return { ok: true, seed: { seedKey, kind, sourcePostId: null } };
}

/**
 * Map an incoming kind onto the contract vocabulary.
 *
 * The legacy wire value `"aesthetic"` means "a row in verse_aesthetics_seed",
 * which today is either canonical or emergent. Rather than guess, it maps to
 * `canonical` and the resolver falls through to emergent on miss — the lookup
 * is keyed on `(verse_type, seed_key)` regardless of kind, so a single query
 * settles it and the returned row reports its own true kind.
 */
export function normalizeSeedKind(seedKind, seedKey = "") {
  const k = String(seedKind || "").trim().toLowerCase();
  if (VALID_KINDS.has(k)) return k;
  if (k === "aesthetic" || k === "") {
    // Emergent keys are machine-generated with an `emg_` prefix; recognizing
    // them keeps telemetry honest even though resolution does not depend on it.
    return /^emg_/i.test(seedKey) ? SEED_KINDS.EMERGENT : SEED_KINDS.CANONICAL;
  }
  if (k === "search" || k === "history") return SEED_KINDS.SEARCH;
  return null;
}

/**
 * Resolve a seed reference to its query embedding.
 *
 * Dependencies are injected so this is testable without a database:
 *   - `loadSeedRow(verseType, seedKey)`   → verse_aesthetics_seed row | null
 *   - `loadPostEmbedding(postId)`          → number[] | null
 *   - `loadSearchEmbedding(seedKey)`       → number[] | null
 *   - `parseVector(value)`                 → number[] | null
 *
 * Returns the embedding plus the provenance of where it came from, so callers
 * and logs can prove label-and-query agreement.
 *
 * CRITICAL: on any failure this returns `ok: false`. It NEVER substitutes the
 * viewer's taste vector. That substitution is the defect this module exists to
 * remove.
 */
export async function resolveSeedVector(seedRef, deps = {}) {
  const {
    verseType,
    loadSeedRow = null,
    loadPostEmbedding = null,
    loadSearchEmbedding = null,
    parseVector = (v) => (Array.isArray(v) ? v : null),
  } = deps;

  if (!seedRef || !seedRef.seedKey) {
    return { ok: false, reason: SEED_UNRESOLVED.NO_SEED };
  }

  try {
    if (seedRef.kind === SEED_KINDS.POST_BACKED) {
      if (!loadPostEmbedding || !seedRef.sourcePostId) {
        return { ok: false, reason: SEED_UNRESOLVED.NOT_FOUND, seed: seedRef };
      }
      const emb = await loadPostEmbedding(seedRef.sourcePostId);
      if (!emb) return { ok: false, reason: SEED_UNRESOLVED.NO_EMBEDDING, seed: seedRef };
      return {
        ok: true,
        embedding: emb,
        source: "post_backed",
        resolvedKind: SEED_KINDS.POST_BACKED,
        seed: seedRef,
      };
    }

    if (seedRef.kind === SEED_KINDS.SEARCH) {
      if (!loadSearchEmbedding) {
        return { ok: false, reason: SEED_UNRESOLVED.NOT_FOUND, seed: seedRef };
      }
      const emb = await loadSearchEmbedding(seedRef.seedKey);
      if (!emb) return { ok: false, reason: SEED_UNRESOLVED.NO_EMBEDDING, seed: seedRef };
      return {
        ok: true,
        embedding: emb,
        source: "search_history",
        resolvedKind: SEED_KINDS.SEARCH,
        seed: seedRef,
      };
    }

    // canonical | emergent — one lookup keyed on (verse_type, seed_key). The
    // row reports its own kind, so a card that claimed "canonical" but is
    // actually emergent still resolves correctly instead of falling through.
    if (!loadSeedRow) {
      return { ok: false, reason: SEED_UNRESOLVED.NOT_FOUND, seed: seedRef };
    }
    const row = await loadSeedRow(verseType, seedRef.seedKey);
    if (!row) return { ok: false, reason: SEED_UNRESOLVED.NOT_FOUND, seed: seedRef };

    const emb =
      parseVector(row.seed_emb) ||
      (Array.isArray(row.seed_emb_arr) ? row.seed_emb_arr : null) ||
      null;
    if (!emb) return { ok: false, reason: SEED_UNRESOLVED.NO_EMBEDDING, seed: seedRef };

    return {
      ok: true,
      embedding: emb,
      source: "aesthetic_seed",
      resolvedKind: row.kind === SEED_KINDS.EMERGENT ? SEED_KINDS.EMERGENT : SEED_KINDS.CANONICAL,
      seedRow: row,
      seed: seedRef,
    };
  } catch {
    return { ok: false, reason: SEED_UNRESOLVED.LOOKUP_FAILED, seed: seedRef };
  }
}

/**
 * Build the explore/discovery card identity for a canonical aesthetic.
 *
 * This replaces `buildExploreSeedFromAesthetic`'s `seed_${id}` form. The id IS
 * the `seed_key`, so the card a user clicks and the row the resolver looks up
 * are the same string.
 */
export function buildSeedRef(seedKey, kind = SEED_KINDS.CANONICAL) {
  const key = String(seedKey || "").trim().replace(LEGACY_SYNTHETIC_PREFIX, "");
  return { seedKey: key, kind: VALID_KINDS.has(kind) ? kind : SEED_KINDS.CANONICAL, sourcePostId: null };
}

/**
 * Observability helper: a compact, log-safe description of what a surface
 * displayed versus what it queried. The label/query agreement gate asserts on
 * this, so a regression is caught by a test rather than by a user.
 */
export function describeSeedResolution(displayedLabel, resolution) {
  return {
    displayedLabel: displayedLabel == null ? null : String(displayedLabel),
    seedKey: resolution?.seed?.seedKey ?? null,
    requestedKind: resolution?.seed?.kind ?? null,
    resolvedKind: resolution?.resolvedKind ?? null,
    querySource: resolution?.ok ? resolution.source : null,
    resolved: Boolean(resolution?.ok),
    unresolvedReason: resolution?.ok ? null : (resolution?.reason ?? null),
  };
}
