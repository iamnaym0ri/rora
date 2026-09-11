// RORA CONTROL PLANE — Phase 5. VERSE PLATFORM CONTAINMENT.
//
// ═══════════════════════════════════════════════════════════════════════════
// §51 — WHAT THIS CLAIMS, AND WHAT IT REFUSES TO CLAIM
// ═══════════════════════════════════════════════════════════════════════════
//
// The brief is explicit: "Do not implement a quarantine row that half the
// platform ignores. That would recreate Phase 1 false authority at a larger
// blast radius." So the first thing this file did was count. The `verses` table
// is read from 66 call sites across more than 30 files, and there is no single
// chokepoint through which all of them pass.
//
// Two honest options followed:
//
//   (a) Claim whole-platform quarantine, wire seven surfaces, and let the other
//       fifty-nine keep serving the Verse. The control panel would say
//       "quarantined" and the Verse would keep appearing in places nobody
//       checked. That is exactly the failure §51 names.
//
//   (b) Enumerate the surfaces containment actually covers, enforce it at every
//       one of them, and make the CLAIM say precisely that — the same discipline
//       the platform probe plane and the scheduler pause already use.
//
// This is (b). `CONTAINED_SURFACES` below is the whole claim. A contract test
// reads the source of each named file and fails if the call disappears, so the
// list cannot rot into a lie by deletion, and `CLAIM_TEXT` is what the Admin
// surface renders — including the sentence about what is NOT covered.
//
// ═══════════════════════════════════════════════════════════════════════════
// §49/§52 — CONTAINMENT NEVER TOUCHES WHAT THE OWNER GOVERNS
// ═══════════════════════════════════════════════════════════════════════════
//
// Not one line of this file writes `verses.visibility`, `verses.status`, a
// config row, a membership, a resource or a service binding. The state lives in
// `verse_platform_containment`, a platform-owned table the Verse runtime does
// not write. Containment changes RORA'S RELATIONSHIP to the Verse — whether the
// platform lists it, recommends it, lets a new person walk in, or serves its
// runtime — and it changes nothing inside it.
//
// The consequence is worth stating plainly: a quarantined Verse's owner keeps
// their Verse. Their data is untouched, their settings are untouched, and
// lifting containment restores the platform relationship exactly, because
// nothing about the Verse was edited to create it.

import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import {
  CLASS_POSTURE,
  GATE_MECHANISM,
  VERSE_ACCESS_SURFACES,
  blockStatesFor,
} from "./verseAccessRegistry.js";

export const CONTAINMENT_STATE = Object.freeze({
  /** No row. The absence of containment is the absence of a row, not a value. */
  NORMAL: "normal",
  /** Off the platform's shelves: no discovery, no recommendation, no new joins. Existing members keep working. */
  RESTRICTED: "restricted",
  /** The platform stops serving it: entry, preview, invites, joins and the Verse runtime all refuse. */
  QUARANTINED: "quarantined",
});

/**
 * §50 — three states, and the third is deliberately absent from the table.
 *
 * `normal` is not stored. A Verse under no containment has no row, so the
 * default for every Verse that has never been contained is the same code path
 * as a Verse whose containment was lifted — there is no way to leave a stale
 * `normal` row behind that a reader might mistake for a decision.
 */
export const STORED_STATES = Object.freeze(new Set([CONTAINMENT_STATE.RESTRICTED, CONTAINMENT_STATE.QUARANTINED]));

/**
 * THE ENFORCEMENT SURFACE. Derived, not hand-listed.
 *
 * ─── WHAT CHANGED IN THE CLOSURE PASS ───────────────────────────────────────
 *
 * Phase 5 hard-coded seven surfaces here and published the list of what they
 * did not reach. That was truthful but enumerative: the list could go stale
 * simply by somebody adding a route, and nothing would have said so.
 *
 * The closure pass replaced the list with a REGISTER (`verseAccessRegistry.js`)
 * in which every platform-facing mount is declared with an access CLASS, and
 * the class decides the posture. This export is now a projection of that
 * register, so it cannot disagree with the thing that is actually enforced, and
 * a new route inherits a posture the moment it is classified.
 *
 * `tests/verseContainmentCoverage.contract.mjs` reads the source of every
 * mounted controller and refuses to let a verse-bearing route exist that no
 * registered surface covers. That is the part that stops the next surface from
 * silently bypassing containment.
 */
export const CONTAINED_SURFACES = Object.freeze(
  VERSE_ACCESS_SURFACES
    .filter((surface) => surface.gate === GATE_MECHANISM.ROUTER_GATE || surface.gate === GATE_MECHANISM.CALL_SITE)
    .map((surface) => Object.freeze({
      surface: surface.surface,
      file: surface.file,
      site: surface.site,
      accessClass: surface.accessClass,
      blocks: blockStatesFor(surface.accessClass),
      effect: surface.covers,
    })),
);

/**
 * What containment does NOT reach, and why.
 *
 * Two kinds of entry, kept separate on purpose. The first four are classes
 * this architecture deliberately exempts — decisions with reasons, not gaps.
 * The rest are limits of the mechanism itself: things containment cannot reach
 * however many gates are added, because they are not requests Rora serves.
 */
export const NOT_CONTAINED = Object.freeze([
  ...Object.entries(CLASS_POSTURE)
    .filter(([, posture]) => posture.restricted === "allow" && posture.quarantined === "allow")
    .map(([accessClass, posture]) => `${accessClass.replaceAll("_", " ")}: ${posture.reason}`),
  "Content already delivered to a member's device, and any cached page a CDN or browser still holds.",
  "Shared media URLs already issued from storage; containment does not revoke a signed asset link.",
  "Direct messages between people who met in the Verse. Those are account-to-account and are not the Verse's.",
  "Email and push notifications already queued before containment was applied.",
]);

export const CLAIM_TEXT = Object.freeze({
  restricted:
    "RESTRICTED means Rora admits nobody new to this Verse. It is removed from discovery, recommendations and search; its preview "
    + "page and its invite links stop resolving; and no one new may join or request to join. Everything an existing member already "
    + "does keeps working, and nothing inside the Verse is changed.",
  quarantined:
    "QUARANTINED means everything RESTRICTED means, and also that Rora stops serving this Verse to anyone. Direct entry, the Verse "
    + "runtime, share links, owner and member management, and platform-delivered resources all refuse while it holds. Nothing inside "
    + "is edited or deleted — the owner's content, settings and members are exactly as they were, and lifting containment restores "
    + "platform access unchanged.",
  limits:
    "Containment governs Rora's relationship to a Verse across every classified platform surface. Moderation, Admin and background "
    + "processing are exempt by design — platform safety must reach a contained Verse, an operator must be able to inspect one to "
    + "lift it, and retention must keep running. It is not a data deletion, and it does not reach content already delivered.",
});

// ─── The read path ──────────────────────────────────────────────────
//
// A short-lived process-local cache, because the runtime gate runs on 74 routes
// and a database round trip per request is not acceptable. The TTL is 15
// seconds and applies to POSITIVE results only: a Verse found NOT contained is
// cached, a contained one is re-read every time. That asymmetry is the whole
// design — the expensive case (containment holds) stays exact, and the cheap
// case (almost every Verse, almost always) stays cheap. Applying containment
// also clears the entry, so the delay only ever affects a process that has not
// heard about a lift yet, and only for 15 seconds.

const CACHE_TTL_MS = 15_000;
const cache = new Map();

function cacheGet(verseId) {
  const entry = cache.get(String(verseId));
  if (!entry) return undefined;
  if (Date.now() > entry.expires) {
    cache.delete(String(verseId));
    return undefined;
  }
  return entry.value;
}

export function invalidateContainmentCache(verseId = null) {
  if (verseId === null) cache.clear();
  else cache.delete(String(verseId));
}

/**
 * The containment state of one Verse.
 *
 * Returns `normal` when the store is UNREACHABLE, and that direction is
 * deliberate and uncomfortable. The alternative — treat an unreadable
 * containment store as "everything is quarantined" — turns one failed query
 * into a platform-wide outage in which no Verse opens for anybody. Containment
 * is a targeted response to a specific Verse, applied to a handful at a time;
 * failing it closed would make a database blip indistinguishable from a total
 * shutdown. So the failure is logged loudly and the platform keeps serving,
 * which is the same choice `schedulerPause` makes and for the same reason.
 */
export async function containmentFor(verseId, { db = supabase, useCache = true } = {}) {
  if (!verseId) return { state: CONTAINMENT_STATE.NORMAL, contained: false };
  const key = String(verseId);
  if (useCache) {
    const cached = cacheGet(key);
    if (cached !== undefined) return cached;
  }

  const { data, error } = await db.from("verse_platform_containment")
    .select("verse_id, state, reason, applied_at, applied_by_account_id, correlation_id")
    .eq("verse_id", key).maybeSingle();

  if (error) {
    logger.error({ err: error, verseId: key, context: "containment" },
      "containment state unreadable — the platform is serving this Verse as uncontained");
    return { state: CONTAINMENT_STATE.NORMAL, contained: false, unknown: true };
  }
  if (!data || !STORED_STATES.has(data.state)) {
    const value = { state: CONTAINMENT_STATE.NORMAL, contained: false };
    if (useCache) cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
    return value;
  }
  // Containment holds until a person lifts it. There is deliberately no expiry:
  // an automatic lift is an automatic decision to stop containing a Verse
  // somebody quarantined for a reason, taken by a clock that knows nothing
  // about whether the reason still holds. §54 asks for an explicit restoration
  // operation, and `platform.verse.containment_lift` is it.
  return {
    state: data.state,
    contained: true,
    reason: data.reason,
    appliedAt: data.applied_at,
    correlationId: data.correlation_id,
  };
}

/** Containment for many Verses at once. Used by the two discovery surfaces. */
export async function containedVerseIds({ db = supabase, states = [...STORED_STATES] } = {}) {
  const { data, error } = await db.from("verse_platform_containment")
    .select("verse_id, state").in("state", states);
  if (error) {
    logger.error({ err: error, context: "containment" }, "containment list unreadable — no Verse is being withheld from discovery");
    return new Set();
  }
  return new Set((data || []).map((row) => String(row.verse_id)));
}

/**
 * The refusal, for a request path.
 *
 * Answers 451 rather than 403 or 404. 403 would say "you may not", which is
 * wrong — the person's authority is not the issue, and an owner locked out of
 * their own Verse reading "forbidden" learns nothing. 404 would lie about the
 * Verse existing. 451 says the platform is withholding it, which is exactly
 * what happened.
 */
export function containmentRefusal(containment) {
  return {
    status: 451,
    body: {
      error: "verse_contained",
      state: containment.state,
      message: containment.state === CONTAINMENT_STATE.QUARANTINED
        ? "Rora has suspended platform access to this Verse. Its contents are unchanged."
        : "This Verse is not currently open to new members.",
      appliedAt: containment.appliedAt ?? null,
    },
  };
}

/**
 * Guard a request. Returns true when it answered and the caller must stop.
 *
 * Shaped to be one line at each call site — `if (await refuseIfContained(...)) return;`
 * — because a gate that takes three lines to use is a gate somebody will
 * eventually forget to use.
 */
export async function refuseIfContained(res, verseId, { blockAt = [CONTAINMENT_STATE.QUARANTINED] } = {}) {
  const containment = await containmentFor(verseId);
  if (!containment.contained || !blockAt.includes(containment.state)) return false;
  const refusal = containmentRefusal(containment);
  res.status(refusal.status).json(refusal.body);
  return true;
}

export function describeContainment() {
  return {
    states: Object.values(CONTAINMENT_STATE),
    storedStates: [...STORED_STATES],
    surfaces: CONTAINED_SURFACES.map((entry) => ({ ...entry })),
    notContained: [...NOT_CONTAINED],
    claim: { ...CLAIM_TEXT },
  };
}

// ════════════════════════════════════════════════════════════════════════════
// THE SHARED ROUTER GATE
// ════════════════════════════════════════════════════════════════════════════
//
// One middleware factory, mounted by every router that carries a Verse
// coordinate. Phase 5 wrote this inline in `verseController.js`; the closure
// pass hoisted it here so the three gated mounts cannot drift apart, and so a
// fourth mount is one line rather than a copied forty.
//
// ─── READING THE VERSE ID FROM THE PATH, NOT FROM `req.params` ──────────────
//
// A `router.use()` middleware runs BEFORE any route pattern matches, so
// `req.params` is empty there. Phase 5 found this the hard way: the first
// version of the runtime gate read `req.params.verseId` and would have silently
// never fired. So the id is parsed from `req.path`, with the shapes each mount
// actually declares passed in — an explicit list, because guessing at path
// shapes is how a gate ends up matching a `/verses/settings-root` segment as a
// Verse id.

const NUMERIC = /^\d+$/;

/**
 * Extract a Verse id from a request, or null.
 *
 * @param {object} req
 * @param {object} options
 * @param {boolean} options.leadingSegment  `/123/...` is a Verse id (the /verses mount)
 * @param {string[]} options.pathPrefixes   `/enter/123`, `/verses/123/...` — the segment AFTER each prefix is the id
 * @param {boolean} options.body            read `verseId` from the query and body too
 */
export function verseIdFromRequest(req, { leadingSegment = false, pathPrefixes = [], body = true } = {}) {
  const segments = String(req.path || "").split("/").filter(Boolean);

  if (leadingSegment && segments.length && NUMERIC.test(segments[0])) return Number(segments[0]);

  for (const prefix of pathPrefixes) {
    const parts = prefix.split("/").filter(Boolean);
    if (segments.length <= parts.length) continue;
    if (parts.every((part, index) => segments[index] === part) && NUMERIC.test(segments[parts.length])) {
      return Number(segments[parts.length]);
    }
  }

  if (!body) return null;
  const raw = req.query?.verseId ?? req.body?.verseId ?? req.body?.meta?.verseId;
  const parsed = raw == null || raw === "" ? NaN : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Build a containment middleware for one mount.
 *
 * FAILS OPEN, deliberately and loudly. `containmentFor` already logged the
 * failure and already answered `normal`; this catch exists only so that an
 * unexpected throw in the gate cannot take down every route on the mount at
 * once. Containment is a targeted response to a handful of Verses — failing it
 * closed would make one bad query indistinguishable from a total shutdown.
 */
export function containmentRouterGate({ accessClass, ...extract }) {
  const blockAt = blockStatesFor(accessClass);
  return async function containmentGate(req, res, next) {
    const verseId = verseIdFromRequest(req, extract);
    if (!Number.isFinite(verseId) || verseId <= 0) return next();
    try {
      const containment = await containmentFor(verseId);
      if (containment.contained && blockAt.includes(containment.state)) {
        const refusal = containmentRefusal(containment);
        return res.status(refusal.status).json(refusal.body);
      }
    } catch (error) {
      logger.error({ err: error, verseId, accessClass, context: "containment" },
        "containment router gate failed open");
    }
    return next();
  };
}
