import { SERVICE_COPY } from "../../../../api/servicePresentation.js";
// Channel Hub Profile Overlay — the state machine.
//
// FRAMEWORK-FREE. No React, no DOM, no direct network: the transport is
// injected. One controller per open profile, one draft, one save.
//
// Cross-target discipline is the load-bearing invariant here: every request
// carries a generation, and a response is applied ONLY when its
// `(verseId, subaccountId, generation)` still matches the live target. A late
// response for a member the viewer has navigated away from is discarded, so a
// previous member's content can never appear under a new name.
//
// Pass 1 implements the read side of the machine. The edit/save states are
// declared here (so the vocabulary is fixed once) and driven in Pass 2.

import { PROFILE_FAILURE } from "./profileTransport.js";
import { isTombstone, toProfileView } from "./profileContract.js";
import { summarizeDraft, toPatchPayload } from "./profileDraft.js";

export const PROFILE_STATE = Object.freeze({
  CLOSED: "closed",
  LOADING: "loading",
  READY_VIEW: "ready_view",
  READY_EDIT_CLEAN: "ready_edit_clean",
  READY_EDIT_DIRTY: "ready_edit_dirty",
  VALIDATING: "validating",
  RESOURCE_SELECTING: "resource_selecting",
  SAVE_REVIEW: "save_review",
  SAVE_PENDING: "save_pending",
  SAVE_ACCEPTED: "save_accepted",
  SAVE_REPLAYED: "save_replayed",
  SAVE_CONFLICT: "save_conflict",
  SAVE_FAILED: "save_failed",
  OFFLINE_WITH_DRAFT: "offline_with_draft",
  AUTHORITY_LOST: "authority_lost",
  PERMANENT_UNAVAILABLE: "permanent_unavailable",
});

// Failures that mean "this profile is gone or forbidden". Protected content is
// CLEARED from state rather than merely hidden, so it cannot be inspected.
const PERMANENT_FAILURES = new Set([
  PROFILE_FAILURE.DENIED,
  PROFILE_FAILURE.NOT_FOUND,
  PROFILE_FAILURE.UNAUTHORIZED,
  // H03 — permanent for this Verse, so it belongs with the permanent failures
  // rather than with the "showing what was last loaded" transient set.
  PROFILE_FAILURE.RECIPE_UNSUPPORTED,
]);

// Failures that are transient. Known same-target content may stay visible, but
// it is explicitly marked stale rather than silently trusted.
const TRANSIENT_FAILURES = new Set([
  PROFILE_FAILURE.OFFLINE,
  PROFILE_FAILURE.RATE_LIMITED,
  PROFILE_FAILURE.UNAVAILABLE,
  PROFILE_FAILURE.FAILED,
  PROFILE_FAILURE.MALFORMED,
]);

const NOTICE = Object.freeze({
  [PROFILE_FAILURE.DENIED]: { tone: "assertive", word: "UNAVAILABLE", text: "This profile isn't available to you." },
  [PROFILE_FAILURE.NOT_FOUND]: { tone: "polite", word: "UNAVAILABLE", text: "This profile is no longer available." },
  [PROFILE_FAILURE.UNAUTHORIZED]: { tone: "assertive", word: "SIGNED OUT", text: "Sign in again to view this profile." },
  [PROFILE_FAILURE.OFFLINE]: { tone: "polite", word: "CONNECTION", text: `${SERVICE_COPY.uncertain.title}. Showing what was last loaded.` },
  [PROFILE_FAILURE.RATE_LIMITED]: { tone: "polite", word: "SLOW DOWN", text: "Too many requests. Try again shortly." },
  [PROFILE_FAILURE.UNAVAILABLE]: { tone: "polite", word: "STALE", text: "Profile service is unavailable right now." },
  [PROFILE_FAILURE.RECIPE_UNSUPPORTED]: { tone: "polite", word: "NOT HERE", text: "This kind of Verse doesn't have member account cards." },
  [PROFILE_FAILURE.FAILED]: { tone: "polite", word: "STALE", text: "Couldn't refresh this profile." },
  [PROFILE_FAILURE.MALFORMED]: { tone: "polite", word: "STALE", text: "Couldn't read this profile." },
});

// How long a same-target projection may be reused before an explicit open
// refetches. Deliberately short: this is a reuse window, not a cache.
export const PROFILE_REUSE_WINDOW_MS = 30_000;

// Every state in which the editor is on screen and the draft is live.
const EDIT_STATES = new Set([
  PROFILE_STATE.READY_EDIT_CLEAN,
  PROFILE_STATE.READY_EDIT_DIRTY,
  PROFILE_STATE.VALIDATING,
  PROFILE_STATE.RESOURCE_SELECTING,
  PROFILE_STATE.SAVE_REVIEW,
  PROFILE_STATE.SAVE_PENDING,
  PROFILE_STATE.SAVE_CONFLICT,
  PROFILE_STATE.SAVE_FAILED,
  PROFILE_STATE.OFFLINE_WITH_DRAFT,
  PROFILE_STATE.AUTHORITY_LOST,
]);

function sameTarget(a, b) {
  return !!a && !!b
    && Number(a.verseId) === Number(b.verseId)
    && Number(a.subaccountId) === Number(b.subaccountId);
}

// A save attempt owns ONE idempotency key. Every retry of that attempt reuses
// it, so a replay returns the same revision instead of writing twice; a new
// attempt mints a fresh one.
function mintIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function createProfileController({ transport, now = () => Date.now() }) {
  let state = PROFILE_STATE.CLOSED;
  let target = null;          // { verseId, subaccountId }
  let view = null;            // adapted, safe view model
  let notice = null;          // { tone, word, text } — always carries a WORD
  let stale = false;
  let loadedAt = 0;
  let generation = 0;
  let inFlight = null;        // AbortController
  let editRequested = false;

  // ── Edit state ──────────────────────────────────────────────────────────
  // ONE draft. It is never cleared by a failure, a conflict, going offline, or
  // losing authority — only by an explicit discard or an accepted save.
  let draft = {};
  let saveError = null;       // { field, message } from the server
  let saveKey = null;         // the current attempt's idempotency key
  let conflictRevision = null;
  let savePending = false;
  // Set when a conflict reload is in flight, so the member lands back in the
  // editor against the newer truth rather than being ejected to view mode.
  let resumeEditAfterLoad = false;

  const listeners = new Set();

  // `useSyncExternalStore` compares snapshots by REFERENCE and re-renders
  // whenever it sees a new one. A `getSnapshot` that builds a fresh object on
  // every call therefore never converges: React re-reads, sees a different
  // object, re-renders, re-reads… until it gives up with "Maximum update depth
  // exceeded" and the whole surface — not just this overlay — fails to mount.
  //
  // So the snapshot is built ONCE per state change and handed out by reference
  // until something actually changes. `invalidate()` is the single place that
  // marks it stale, and every mutator goes through `emit()`, which invalidates.
  let cachedSnapshot = null;

  function draftSummary() {
    return summarizeDraft({ view, draft });
  }

  function invalidate() {
    cachedSnapshot = null;
  }

  function snapshot() {
    if (cachedSnapshot) return cachedSnapshot;
    const summary = draftSummary();
    cachedSnapshot = {
      state,
      target,
      view,
      notice,
      stale,
      editRequested,
      isOpen: state !== PROFILE_STATE.CLOSED,

      draft,
      dirtyFields: summary.dirtyFields,
      dirtyGroups: summary.dirtyGroups,
      fieldErrors: summary.errors,
      isDirty: summary.isDirty,
      // Save is impossible while an error stands, while a save is in flight,
      // while offline, or once authority is gone.
      canSave: summary.canSave
        && !savePending
        && state !== PROFILE_STATE.OFFLINE_WITH_DRAFT
        && state !== PROFILE_STATE.AUTHORITY_LOST,
      saveError,
      conflictRevision,
      isEditing: EDIT_STATES.has(state),
    };
    return cachedSnapshot;
  }

  function emit() {
    invalidate();
    const current = snapshot();
    for (const listener of listeners) listener(current);
  }

  function abortInFlight() {
    if (inFlight) {
      try { inFlight.abort(); } catch { /* already settled */ }
      inFlight = null;
    }
  }

  async function load({ force }) {
    const requestTarget = target;
    const requestGeneration = generation;
    // Captured HERE, before the state moves to `loading`. Reading it after the
    // response would always see `loading` and silently eject a member from an
    // open editor on every reconnect refresh.
    const wasEditing = EDIT_STATES.has(state) || resumeEditAfterLoad;

    // A fresh same-target projection is reused — an explicit re-open inside the
    // window costs zero requests.
    if (!force && view && sameTarget(view, requestTarget) && (now() - loadedAt) < PROFILE_REUSE_WINDOW_MS) {
      state = isTombstone(view) ? PROFILE_STATE.PERMANENT_UNAVAILABLE : PROFILE_STATE.READY_VIEW;
      stale = false;
      notice = null;
      emit();
      return;
    }

    abortInFlight();
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    inFlight = controller;

    state = PROFILE_STATE.LOADING;
    notice = null;
    emit();

    const result = await transport.readProfile({
      verseId: requestTarget.verseId,
      subaccountId: requestTarget.subaccountId,
      signal: controller?.signal,
    });

    // The single most important guard in this file: a response that outlived
    // its target is dropped on the floor.
    if (requestGeneration !== generation || !sameTarget(requestTarget, target)) return;
    inFlight = null;

    if (result.ok) {
      const adapted = toProfileView(result.payload);
      if (!adapted) {
        notice = NOTICE[PROFILE_FAILURE.MALFORMED];
        stale = !!view;
        state = view ? PROFILE_STATE.READY_VIEW : PROFILE_STATE.PERMANENT_UNAVAILABLE;
        emit();
        return;
      }
      // The adapter must also agree the payload is about the target we asked
      // for. A server that answers with a different member is not trusted.
      if (!sameTarget(adapted, requestTarget)) {
        notice = NOTICE[PROFILE_FAILURE.MALFORMED];
        state = PROFILE_STATE.PERMANENT_UNAVAILABLE;
        view = null;
        emit();
        return;
      }
      resumeEditAfterLoad = false;
      view = adapted;
      loadedAt = now();
      stale = false;
      notice = null;
      if (isTombstone(adapted)) {
        // The target became unavailable while we were looking at it. Protected
        // content is cleared; a draft for a profile that no longer exists goes
        // with it.
        resetEditState();
        state = PROFILE_STATE.PERMANENT_UNAVAILABLE;
      } else if (wasEditing) {
        // A refresh underneath an open editor (reconnect, or the reload after a
        // conflict) must not eject the member from edit mode or drop the draft.
        if (!adapted.viewer.canEdit) {
          state = PROFILE_STATE.AUTHORITY_LOST;
          notice = { tone: "assertive", word: "NOT PERMITTED", text: "You're no longer able to edit this profile." };
        } else {
          const summary = draftSummary();
          state = summary.hasErrors
            ? PROFILE_STATE.VALIDATING
            : (summary.isDirty ? PROFILE_STATE.READY_EDIT_DIRTY : PROFILE_STATE.READY_EDIT_CLEAN);
        }
      } else {
        state = PROFILE_STATE.READY_VIEW;
      }
      emit();
      return;
    }

    if (result.failure === PROFILE_FAILURE.ABORTED) return;

    if (PERMANENT_FAILURES.has(result.failure)) {
      // Cleared, not hidden.
      view = null;
      stale = false;
      notice = NOTICE[result.failure];
      state = PROFILE_STATE.PERMANENT_UNAVAILABLE;
      emit();
      return;
    }

    if (TRANSIENT_FAILURES.has(result.failure)) {
      notice = NOTICE[result.failure];
      stale = !!view;
      state = view ? PROFILE_STATE.READY_VIEW : PROFILE_STATE.PERMANENT_UNAVAILABLE;
      emit();
    }
  }

  return Object.freeze({
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot());
      return () => listeners.delete(listener);
    },

    getSnapshot: snapshot,

    /**
     * Explicit open. Changing target aborts in-flight work and clears the
     * previous projection BEFORE anything renders, so no cross-member bleed is
     * possible even for one frame.
     */
    open({ verseId, subaccountId, edit = false }) {
      const next = { verseId: Number(verseId), subaccountId: Number(subaccountId) };
      if (!Number.isSafeInteger(next.verseId) || !Number.isSafeInteger(next.subaccountId)) return;

      const changed = !sameTarget(target, next);
      generation += 1;
      if (changed) {
        abortInFlight();
        view = null;
        loadedAt = 0;
        stale = false;
        notice = null;
        // Cross-target discipline extends to the draft: a previous member's
        // edits may never carry over. Callers confirm the discard BEFORE
        // retargeting; by the time we get here the decision is made.
        resetEditState();
      }
      target = next;
      editRequested = edit === true;
      void load({ force: changed });
    },

    /** Explicit refetch of the current target (reconnect, or after a save). */
    refresh() {
      if (!target) return;
      generation += 1;
      void load({ force: true });
    },

    close() {
      abortInFlight();
      generation += 1;
      state = PROFILE_STATE.CLOSED;
      target = null;
      view = null;
      notice = null;
      stale = false;
      loadedAt = 0;
      editRequested = false;
      resetEditState();
      emit();
    },

    // ── Editing ───────────────────────────────────────────────────────────

    /**
     * Enter edit mode. Costs ZERO requests: the projection already carries
     * `editableFields`, so there is no second "editable profile" fetch.
     * Refuses unless the SERVER says this viewer is self and granted a field.
     */
    enterEdit() {
      if (!view?.viewer?.canEdit) return false;
      // "Keep editing" after an accepted or replayed save re-enters the editor
      // against the freshly saved truth.
      const ENTERABLE = new Set([
        PROFILE_STATE.READY_VIEW,
        PROFILE_STATE.SAVE_ACCEPTED,
        PROFILE_STATE.SAVE_REPLAYED,
      ]);
      if (!ENTERABLE.has(state)) return false;
      state = PROFILE_STATE.READY_EDIT_CLEAN;
      saveError = null;
      conflictRevision = null;
      notice = null;
      emit();
      return true;
    },

    /** Leave edit mode. Callers must handle discard confirmation first. */
    leaveEdit() {
      if (!EDIT_STATES.has(state)) return;
      resetEditState();
      state = PROFILE_STATE.READY_VIEW;
      emit();
    },

    /**
     * Set one field's draft value. A value equal to the committed baseline
     * makes the draft clean again — typing a character and deleting it leaves
     * nothing dirty.
     */
    setField(field, value) {
      if (!EDIT_STATES.has(state)) return;
      if (!view?.viewer?.editableFields?.includes(field)) return;
      if (savePending) return; // inputs are locked while a save is in flight
      draft = { ...draft, [field]: value };
      saveError = null;
      const summary = draftSummary();
      if (state === PROFILE_STATE.READY_EDIT_CLEAN || state === PROFILE_STATE.READY_EDIT_DIRTY
        || state === PROFILE_STATE.VALIDATING || state === PROFILE_STATE.SAVE_FAILED) {
        state = summary.hasErrors
          ? PROFILE_STATE.VALIDATING
          : (summary.isDirty ? PROFILE_STATE.READY_EDIT_DIRTY : PROFILE_STATE.READY_EDIT_CLEAN);
      }
      emit();
    },

    /** Drop one field's override, returning it to its committed value. */
    resetField(field) {
      if (!EDIT_STATES.has(state) || savePending) return;
      if (!Object.prototype.hasOwnProperty.call(draft, field)) return;
      const next = { ...draft };
      delete next[field];
      draft = next;
      saveError = null;
      const summary = draftSummary();
      state = summary.hasErrors
        ? PROFILE_STATE.VALIDATING
        : (summary.isDirty ? PROFILE_STATE.READY_EDIT_DIRTY : PROFILE_STATE.READY_EDIT_CLEAN);
      emit();
    },

    /** Drop every override. Stays in edit mode. */
    resetAll() {
      if (!EDIT_STATES.has(state) || savePending) return;
      draft = {};
      saveError = null;
      state = PROFILE_STATE.READY_EDIT_CLEAN;
      emit();
    },

    /** A resource picker is open; the save is held until it settles. */
    beginResourceSelection() {
      if (!EDIT_STATES.has(state) || savePending) return;
      state = PROFILE_STATE.RESOURCE_SELECTING;
      emit();
    },

    endResourceSelection() {
      if (state !== PROFILE_STATE.RESOURCE_SELECTING) return;
      const summary = draftSummary();
      state = summary.hasErrors
        ? PROFILE_STATE.VALIDATING
        : (summary.isDirty ? PROFILE_STATE.READY_EDIT_DIRTY : PROFILE_STATE.READY_EDIT_CLEAN);
      emit();
    },

    /**
     * Commit the draft.
     *
     * One authoritative write per confirmed attempt. A duplicate submit while
     * one is pending is IGNORED rather than queued. A retry reuses the attempt's
     * idempotency key, so a replay returns the same revision instead of writing
     * twice.
     */
    async save({ retry = false } = {}) {
      if (!EDIT_STATES.has(state)) return;
      if (savePending) return; // duplicate submit protection
      // `canSave` on the snapshot is the single source of truth for whether a
      // write may be attempted, so the button's enablement and the guard here
      // can never disagree. It already accounts for offline and lost authority,
      // both of which must refuse BEFORE any request is made.
      if (!snapshot().canSave) {
        if (draftSummary().hasErrors) {
          state = PROFILE_STATE.VALIDATING;
          emit();
        }
        return;
      }
      if (!view?.viewer?.canEdit) {
        state = PROFILE_STATE.AUTHORITY_LOST;
        emit();
        return;
      }

      const requestTarget = target;
      const requestGeneration = generation;
      const patch = toPatchPayload({ view, draft });
      if (!retry || !saveKey) saveKey = mintIdempotencyKey();

      savePending = true;
      state = PROFILE_STATE.SAVE_PENDING;
      saveError = null;
      emit();

      const result = await transport.saveProfile({
        verseId: requestTarget.verseId,
        patch,
        expectedRevision: view.freshness.profileRevision,
        idempotencyKey: saveKey,
      });

      // A save that outlived its target is dropped, exactly like a read.
      if (requestGeneration !== generation || !sameTarget(requestTarget, target)) return;
      savePending = false;

      if (result.ok) {
        const refreshed = result.payload?.profile ? toProfileView(result.payload.profile) : null;
        if (refreshed && sameTarget(refreshed, requestTarget)) {
          view = refreshed;
          loadedAt = now();
          stale = false;
        }
        // Only an ACCEPTED save clears the draft.
        draft = {};
        saveKey = null;
        conflictRevision = null;
        saveError = null;
        state = result.payload?.replayed ? PROFILE_STATE.SAVE_REPLAYED : PROFILE_STATE.SAVE_ACCEPTED;
        notice = result.payload?.replayed
          ? { tone: "polite", word: "ALREADY SAVED", text: "That change was already saved." }
          : { tone: "polite", word: "SAVED", text: "Your profile is saved." };
        emit();
        return;
      }

      // ── Every failure path below PRESERVES the draft verbatim ──────────
      if (result.failure === PROFILE_FAILURE.TEXT_SCREENING) {
        saveError = { field: null, message: result.screening.message,
          guidelinesPath: result.screening.guidelinesPath || null };
        state = PROFILE_STATE.SAVE_FAILED;
        notice = { tone: "assertive", word: "NOT SAVED", text: saveError.message };
        emit();
        return;
      }

      if (result.failure === PROFILE_FAILURE.CONFLICT) {
        conflictRevision = result.currentRevision ?? null;
        state = PROFILE_STATE.SAVE_CONFLICT;
        notice = { tone: "assertive", word: "CONFLICT", text: "This profile changed somewhere else." };
        emit();
        return;
      }

      if (result.failure === PROFILE_FAILURE.OFFLINE) {
        state = PROFILE_STATE.OFFLINE_WITH_DRAFT;
        notice = { tone: "polite", word: "CONNECTION", text: `${SERVICE_COPY.uncertain.title}. Your changes are kept.` };
        emit();
        return;
      }

      if (result.failure === PROFILE_FAILURE.DENIED || result.failure === PROFILE_FAILURE.UNAUTHORIZED) {
        state = PROFILE_STATE.AUTHORITY_LOST;
        notice = { tone: "assertive", word: "NOT PERMITTED", text: "You're no longer able to edit this profile." };
        emit();
        return;
      }

      saveError = result.failure === PROFILE_FAILURE.MALFORMED
        ? { field: null, uncertain: true, message: "This profile change couldn't be confirmed. Your edits are kept." }
        : result.validation
        ? { field: result.validation.field || null, message: result.validation.message }
        : { field: null, message: "Your profile wasn't saved." };
      state = PROFILE_STATE.SAVE_FAILED;
      notice = { tone: "assertive", word: saveError.uncertain ? "NOT CONFIRMED" : "NOT SAVED", text: saveError.message };
      emit();
    },

    /** After a conflict: take the server's newer truth and drop the draft. */
    reloadAfterConflict() {
      if (state !== PROFILE_STATE.SAVE_CONFLICT) return;
      draft = {};
      saveKey = null;
      conflictRevision = null;
      saveError = null;
      notice = null;
      generation += 1;
      resumeEditAfterLoad = true;
      state = PROFILE_STATE.LOADING;
      emit();
      void load({ force: true });
    },

    /** After a conflict/failure: keep editing with the draft intact. */
    keepEditing() {
      if (!EDIT_STATES.has(state)) return;
      const summary = draftSummary();
      state = summary.hasErrors
        ? PROFILE_STATE.VALIDATING
        : (summary.isDirty ? PROFILE_STATE.READY_EDIT_DIRTY : PROFILE_STATE.READY_EDIT_CLEAN);
      notice = null;
      emit();
    },

    /** Authority disappeared mid-session: controls go inert, the draft stays
     *  visible and copyable. */
    markAuthorityLost() {
      if (!EDIT_STATES.has(state)) return;
      state = PROFILE_STATE.AUTHORITY_LOST;
      notice = { tone: "assertive", word: "NOT PERMITTED", text: "You're no longer able to edit this profile." };
      emit();
    },

    /** Test/introspection seam — never used by presentation. */
    __debug: () => ({ generation, loadedAt, saveKey, savePending }),
  });

  function resetEditState() {
    draft = {};
    saveError = null;
    saveKey = null;
    conflictRevision = null;
    savePending = false;
  }
}
