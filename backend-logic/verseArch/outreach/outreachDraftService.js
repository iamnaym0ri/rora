// =====================================================================
// Outreach drafts — the service (Track A / A2a)
// =====================================================================
//
// Composes the pure contract, the persistence module and the existing Verse
// lifecycle authority. FULLY INJECTABLE on the `makeVerseLifecycleService`
// pattern, so the whole matrix — reservation, binding, partial failure, read-
// time expiry, conditional transitions, the expiry job — runs offline against
// fakes. The default instance at the bottom binds the real modules.
//
// PARTIAL FAILURE (brief A2a R2). A Verse can exist even after an error or a
// lost response, so the draft record and the Verse must never drift apart.
// The approach, in order:
//
//   1. RESERVE before generating. The draft row is written first, carrying the
//      neutral slug the Verse will be born with and a null `verse_id`. From
//      this moment any Verse at that slug is "marked": the exclusion guard
//      hides it by slug and the expiry job can find it.
//   2. BIND after creation, with bounded retries. The bind is conditional on
//      the row still being an unbound active reservation, so a retry after a
//      lost response is a no-op.
//   3. If binding still fails, CLOSE the Verse through the lifecycle authority
//      (`discardVerse`, status-only, never a hard delete) and end the
//      reservation as `record_failed`.
//   4. If the request dies anywhere in between (a deploy restarting the
//      process mid-generation), the EXPIRY JOB reconciles every reservation
//      still unbound after 15 minutes: it ends the reservation as
//      `creation_incomplete` and discards any Verse found at its slug.
//
// CLOSING A DRAFT'S VERSE uses `discardVerse`, not `archiveVerse`: archive is
// the owner's own reversible put-away and lists the Verse in their archived
// shelf; discard is the platform-terminal state — never listed, never
// restorable, one status column changed. It never closes a Verse its creator
// no longer owns (A2b's claim moves ownership), and it notifies no one: the
// lifecycle notice skips the actor and a draft's only member is the operator.

import { logger as defaultLogger } from "../../shared/logger.js";
import {
  DRAFT_ENDED_REASON,
  DRAFT_STATUS,
  NAME_RETENTION_DAYS,
  OUTREACH_RECIPES,
  effectiveDraftStatus,
  generateDraftSlug,
  generatePreviewToken,
  isDraftPreviewReadable,
  isWellFormedPreviewToken,
  previewPath,
  previewTokenColumns,
  previewTokenHash,
  revealPreviewToken,
} from "./outreachDraftContract.js";

export const OUTREACH_ERROR = Object.freeze({
  STORE_UNAVAILABLE: "outreach_draft_store_unavailable",
  SLUG_UNAVAILABLE: "outreach_draft_slug_unavailable",
  NOT_FOUND: "outreach_draft_not_found",
  CLAIMED: "outreach_draft_claimed",
  BIND_FAILED: "outreach_draft_bind_failed",
});

// A generation is bounded by the UI's 180s deadline and Cloudflare's ~100s
// edge; a reservation still unbound after this long belongs to a dead request.
export const STALE_RESERVATION_MS = 15 * 60 * 1000;
// How far back the expiry job re-checks that ended drafts' Verses were closed.
export const RECLOSE_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;
/** How long a community's public name survives after its draft ends (R3). */
export const NAME_RETENTION_MS = NAME_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const SLUG_ATTEMPTS = 6;
const BIND_BACKOFF_MS = Object.freeze([150, 500]);
const UNIQUE_VIOLATION = "23505";

const TERMINAL_VERSE = new Set(["archived", "discarded", "deleted", "removed"]);

function iso(ms) {
  return new Date(ms).toISOString();
}

/**
 * @param {object} deps
 * @param {object}   deps.model            the outreachDraftModel surface
 * @param {Function} deps.discardVerse     lifecycle authority
 * @param {Function} deps.fetchVerseById   (id, { includeTerminal }) => verse row
 * @param {Function} deps.fetchVerseBySlug (slug) => { verse_id } | null, terminal rows included
 * @param {Function} [deps.onDraftSetChanged] invalidates the exclusion guard's cache
 */
export function makeOutreachDraftService(deps) {
  const {
    model,
    discardVerse,
    fetchVerseById,
    fetchVerseBySlug,
    onDraftSetChanged = () => {},
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); }),
    mintToken = generatePreviewToken,
    mintSlug = generateDraftSlug,
    tokenColumns = previewTokenColumns,
    revealToken = revealPreviewToken,
    discardOrigin = "operator_cleanup",
    logger = defaultLogger,
  } = deps || {};

  for (const [name, fn] of Object.entries({ discardVerse, fetchVerseById, fetchVerseBySlug })) {
    if (typeof fn !== "function") throw new Error(`makeOutreachDraftService: missing dep '${name}'`);
  }
  if (!model || typeof model.insertReservation !== "function") {
    throw new Error("makeOutreachDraftService: missing dep 'model'");
  }

  function changed() {
    try { onDraftSetChanged(); } catch { /* cache invalidation is best-effort */ }
  }

  /** Is the draft store reachable? Asked before any paid generation. */
  async function storeAvailable() {
    try {
      await model.probeDraftTable();
      return true;
    } catch (err) {
      logger.error({ err, where: "outreachDrafts.probe" }, "Outreach draft store is unavailable");
      return false;
    }
  }

  /**
   * Step 1 — reserve. Mints the neutral slug and the preview token and writes
   * the reservation row. Returns the raw token exactly once.
   */
  async function reserveDraft({ operatorUserId, communityName, recipeKey }) {
    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt += 1) {
      const slug = mintSlug();
      try {
        if (await fetchVerseBySlug(slug)) continue;
      } catch (err) {
        logger.error({ err, where: "outreachDrafts.reserve.slug" }, "Could not check a draft slug");
        return { ok: false, code: OUTREACH_ERROR.STORE_UNAVAILABLE };
      }
      const token = mintToken();
      try {
        const draft = await model.insertReservation({
          verse_slug: slug,
          created_by_user_id: Number(operatorUserId),
          community_public_name: communityName,
          recipe_key: recipeKey,
          ...tokenColumns({ token, verseSlug: slug }),
        });
        changed();
        return { ok: true, draft, token };
      } catch (err) {
        // A slug or token-hash collision: mint again.
        if (String(err?.code || "") === UNIQUE_VIOLATION) continue;
        logger.error({ err, where: "outreachDrafts.reserve.insert" }, "Could not reserve an outreach draft");
        return { ok: false, code: OUTREACH_ERROR.STORE_UNAVAILABLE };
      }
    }
    return { ok: false, code: OUTREACH_ERROR.SLUG_UNAVAILABLE };
  }

  /** Step 2 — bind the created Verse to its reservation, with bounded retries. */
  async function bindDraftVerse({ draft, verseId }) {
    const attempts = BIND_BACKOFF_MS.length + 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        const bound = await model.bindVerse({ draftId: draft.id, verseId: Number(verseId) });
        if (bound) {
          changed();
          return { ok: true, draft: bound };
        }
        // Nothing moved: learn whether an earlier attempt already bound it.
        const current = await model.fetchDraftById(draft.id);
        if (current && current.status === DRAFT_STATUS.ACTIVE
          && Number(current.verse_id) === Number(verseId)) {
          return { ok: true, draft: current };
        }
        return { ok: false, code: OUTREACH_ERROR.BIND_FAILED };
      } catch (err) {
        logger.warn({ err, draftId: draft.id, verseId, attempt, where: "outreachDrafts.bind" },
          "Outreach draft bind attempt failed");
        if (attempt < attempts - 1) await sleep(BIND_BACKOFF_MS[attempt]);
      }
    }
    return { ok: false, code: OUTREACH_ERROR.BIND_FAILED };
  }

  async function endDraft({ draft, toStatus, reason }) {
    try {
      const moved = await model.transitionDraft({
        draftId: draft.id, toStatus, reason, endedAt: iso(now()),
      });
      if (moved) changed();
      return moved;
    } catch (err) {
      logger.error({ err, draftId: draft.id, toStatus, where: "outreachDrafts.transition" },
        "Outreach draft transition failed");
      return null;
    }
  }

  /**
   * Resolve the Verse a draft names — by id once bound, by its reserved slug
   * while unbound — and close it through the lifecycle authority.
   */
  async function closeDraftVerse(draft) {
    let verseId = Number(draft?.verse_id) > 0 ? Number(draft.verse_id) : null;
    try {
      if (!verseId && draft?.verse_slug) {
        const found = await fetchVerseBySlug(draft.verse_slug);
        verseId = Number(found?.verse_id) > 0 ? Number(found.verse_id) : null;
      }
      if (!verseId) return { attempted: false, reason: "no_verse" };
      const verse = await fetchVerseById(verseId, { includeTerminal: true });
      if (!verse) return { attempted: false, reason: "no_verse" };
      if (TERMINAL_VERSE.has(String(verse.status || "").toLowerCase())) {
        return { attempted: false, alreadyClosed: true, verseId };
      }
      // Never close a Verse its creator no longer owns.
      if (Number(verse.owner_user_id) !== Number(draft.created_by_user_id)) {
        logger.warn({ draftId: draft.id, verseId, where: "outreachDrafts.close" },
          "Outreach draft Verse has a different owner; not closing it");
        return { attempted: false, reason: "owner_changed", verseId };
      }
      const result = await discardVerse({
        verseId,
        actorUserId: Number(verse.owner_user_id),
        origin: discardOrigin,
        detail: `outreach_draft:${draft.status || "ended"}`,
      });
      return { attempted: true, ok: result?.ok === true, code: result?.ok ? null : (result?.code || null), verseId };
    } catch (err) {
      logger.error({ err, draftId: draft?.id, verseId, where: "outreachDrafts.close" },
        "Could not close an outreach draft Verse");
      return { attempted: true, ok: false, code: "close_threw", verseId };
    }
  }

  /** Generation failed; the resolver already discarded any Verse it made. */
  async function abandonReservation({ draft, verseId = null, verseDiscarded = false }) {
    const moved = await endDraft({
      draft, toStatus: DRAFT_STATUS.DISCARDED, reason: DRAFT_ENDED_REASON.CREATION_FAILED,
    });
    // A Verse the resolver could not discard is closed here instead.
    let closure = { attempted: false };
    if (!verseDiscarded) closure = await closeDraftVerse({ ...(moved || draft), verse_id: verseId });
    return { ended: Boolean(moved), closure };
  }

  /** Step 3 — the Verse exists but could not be bound: close it. */
  async function closeUnboundVerse({ draft, verseId }) {
    const moved = await endDraft({
      draft, toStatus: DRAFT_STATUS.DISCARDED, reason: DRAFT_ENDED_REASON.RECORD_FAILED,
    });
    const closure = await closeDraftVerse({
      ...(moved || draft), status: DRAFT_STATUS.DISCARDED, verse_id: verseId,
    });
    return { ended: Boolean(moved), discarded: closure.ok === true || closure.alreadyClosed === true, closure };
  }

  /**
   * The token route's read. Status AND expiry at read time; the Verse must be
   * active, still at the reserved slug, and still owned by the draft's creator.
   */
  async function resolvePreview({ token }) {
    if (!isWellFormedPreviewToken(token)) return { ok: false, reason: "invalid" };
    const draft = await model.fetchDraftByTokenHash(previewTokenHash(token));
    if (!draft) return { ok: false, reason: "not_found" };
    if (!isDraftPreviewReadable(draft, now())) {
      return { ok: false, reason: draft.status === DRAFT_STATUS.ACTIVE ? "expired" : draft.status };
    }
    const verse = await fetchVerseById(Number(draft.verse_id));
    if (!verse || String(verse.status || "").toLowerCase() !== "active") {
      return { ok: false, reason: "verse_unavailable" };
    }
    if (verse.slug !== draft.verse_slug
      || Number(verse.owner_user_id) !== Number(draft.created_by_user_id)) {
      return { ok: false, reason: "verse_mismatch" };
    }
    return { ok: true, draft, verse };
  }

  function projectForOperator(draft) {
    const status = effectiveDraftStatus(draft, now());
    let link = null;
    let linkUnavailable = false;
    if (status === DRAFT_STATUS.ACTIVE && isDraftPreviewReadable(draft, now())) {
      try {
        link = previewPath(revealToken({ sealed: draft.preview_token_sealed, verseSlug: draft.verse_slug }));
      } catch (err) {
        linkUnavailable = true;
        logger.warn({ err, draftId: draft.id, where: "outreachDrafts.reveal" },
          "Could not reveal an outreach preview token");
      }
    }
    return {
      id: Number(draft.id),
      communityName: draft.community_public_name,
      recipeKey: draft.recipe_key,
      recipeLabel: OUTREACH_RECIPES[draft.recipe_key] || draft.recipe_key,
      createdAt: draft.created_at,
      expiresAt: draft.expires_at,
      status,
      endedReason: draft.ended_reason || null,
      tokenTail: draft.preview_token_tail,
      previewPath: link,
      linkUnavailable,
    };
  }

  async function listForOperator({ operatorUserId }) {
    const rows = await model.listDraftsByCreator(Number(operatorUserId));
    return rows.map(projectForOperator);
  }

  /**
   * The operator's discard. Conditional; a draft that already ended is
   * reported as it stands, and its Verse is still closed if it was not.
   */
  async function discardDraft({ draftId, operatorUserId }) {
    const id = Number(draftId);
    if (!(id > 0)) return { ok: false, code: OUTREACH_ERROR.NOT_FOUND, httpStatus: 404 };
    const draft = await model.fetchDraftById(id);
    if (!draft || Number(draft.created_by_user_id) !== Number(operatorUserId)) {
      return { ok: false, code: OUTREACH_ERROR.NOT_FOUND, httpStatus: 404 };
    }
    const moved = await endDraft({
      draft, toStatus: DRAFT_STATUS.DISCARDED, reason: DRAFT_ENDED_REASON.OPERATOR_DISCARDED,
    });
    const current = moved || await model.fetchDraftById(id);
    if (!current) return { ok: false, code: OUTREACH_ERROR.NOT_FOUND, httpStatus: 404 };
    if (current.status === DRAFT_STATUS.CLAIMED) {
      return { ok: false, code: OUTREACH_ERROR.CLAIMED, httpStatus: 409 };
    }
    if (current.status === DRAFT_STATUS.ACTIVE) {
      // The transition itself failed; nothing changed.
      return { ok: false, code: OUTREACH_ERROR.STORE_UNAVAILABLE, httpStatus: 503 };
    }
    const closure = await closeDraftVerse(current);
    return { ok: true, changed: Boolean(moved), draft: projectForOperator(current), closure };
  }

  /**
   * The expiry job. Idempotent: every write is conditional or a no-op on a
   * second run. Three passes:
   *   1. expire overdue active drafts (conditional) and close their Verses;
   *   2. re-close any recently ended draft whose Verse is somehow still open;
   *   3. reconcile reservations a dead request left unbound.
   */
  /**
   * Retention (R3): ninety days after a draft ends, its community name is
   * replaced by a marker. The row, its id and its timestamps survive — this
   * forgets the community, it does not erase the record. Conditional and
   * therefore idempotent; a second run redacts nothing.
   */
  async function redactEndedNames({ limit = 500 } = {}) {
    const cutoff = iso(now() - NAME_RETENTION_MS);
    const due = await model.listRedactableNames({ beforeIso: cutoff, limit });
    let redacted = 0;
    let lostRace = 0;
    for (const draft of due) {
      try {
        const updated = await model.redactCommunityName({ draftId: draft.id });
        updated ? (redacted += 1) : (lostRace += 1);
      } catch (error) {
        logger.warn({ err: error, draftId: draft.id, where: "outreachDraft.redactName" },
          "Could not retire an outreach draft's community name");
        lostRace += 1;
      }
    }
    return { due: due.length, redacted, lostRace, truncated: due.length === limit };
  }

  async function expireOverdue({ limit = 200 } = {}) {
    const startedAt = now();
    const report = {
      expired: 0, lostRace: 0, closed: 0, closeFailed: 0,
      reclosed: 0, reconciled: 0, reconciledVerses: 0,
      namesRedacted: 0, namesDue: 0,
    };

    const overdue = await model.listOverdueActive({ nowIso: iso(startedAt), limit });
    for (const draft of overdue) {
      const moved = await endDraft({ draft, toStatus: DRAFT_STATUS.EXPIRED, reason: DRAFT_ENDED_REASON.EXPIRED });
      if (!moved) { report.lostRace += 1; continue; }
      report.expired += 1;
      const closure = await closeDraftVerse(moved);
      if (closure.attempted) closure.ok ? (report.closed += 1) : (report.closeFailed += 1);
    }

    const ended = await model.listRecentlyEnded({ sinceIso: iso(startedAt - RECLOSE_WINDOW_MS) });
    for (const draft of ended) {
      const closure = await closeDraftVerse(draft);
      if (closure.attempted) closure.ok ? (report.reclosed += 1) : (report.closeFailed += 1);
    }

    const stale = await model.listStaleUnbound({ beforeIso: iso(startedAt - STALE_RESERVATION_MS), limit });
    for (const draft of stale) {
      const moved = await endDraft({
        draft, toStatus: DRAFT_STATUS.DISCARDED, reason: DRAFT_ENDED_REASON.CREATION_INCOMPLETE,
      });
      if (!moved) continue;
      report.reconciled += 1;
      const closure = await closeDraftVerse(moved);
      if (closure.attempted) closure.ok ? (report.reconciledVerses += 1) : (report.closeFailed += 1);
    }

    const names = await redactEndedNames();
    report.namesDue = names.due;
    report.namesRedacted = names.redacted;

    return report;
  }

  return {
    storeAvailable,
    redactEndedNames,
    reserveDraft,
    bindDraftVerse,
    abandonReservation,
    closeUnboundVerse,
    closeDraftVerse,
    resolvePreview,
    listForOperator,
    discardDraft,
    expireOverdue,
    projectForOperator,
  };
}
