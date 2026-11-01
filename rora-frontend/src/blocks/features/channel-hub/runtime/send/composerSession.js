// Channel Hub Switchboard — reliable composer session (Phase 4A-R4B).
//
// The non-React core of the composer's controller lifecycle. It owns exactly
// ONE reliable-send controller for a mounted presentation/account lifecycle,
// exposes a mapped presentation snapshot, forwards typed user events to the
// controller (never to a transport), drives the Retry-After countdown, and
// reconciles against the canonical selected-stage message IDs. React binds to
// it through `useReliableComposer`; tests drive it directly with an injected
// controller factory — no DOM required.
//
// This module NEVER generates an action UUID, calls Axios/storage, appends an
// optimistic row, persists a draft/URL, or reinterprets retry semantics. The
// R4A controller remains the sole behavior authority.

import { createReliableSendController } from "./reliableSendController.js";
import { createScopedDraftMemory } from "./scopedDraftMemory.js";
import { mapComposerViewModel } from "./composerPresentationAdapter.js";

// NOTE: the concrete browser (Axios/CSRF) transport is intentionally NOT
// imported here. It pulls in a `.jsx` module that only Vite can load; importing
// it would make this pure session un-runnable under plain Node contract tests.
// The React hook injects `reliableSendTransport`; tests inject a fake.

export const COMPOSER_COUNTDOWN_INTERVAL_MS = 1000;

function isChannelScope({ accountId, verseId, roomId, channelId }) {
  return [accountId, verseId, roomId, channelId].every((v) => Number.isSafeInteger(v) && v > 0);
}

function scopeKeyOf({ accountId, verseId, roomId, channelId }) {
  return isChannelScope({ accountId, verseId, roomId, channelId })
    ? `${accountId}:${verseId}:${roomId}:${channelId}`
    : null;
}

export const EMPTY_COMPOSER_SNAPSHOT = mapComposerViewModel({});

export function createComposerSession({
  createController = createReliableSendController,
  transport,
  draftMemory = createScopedDraftMemory(),
  actionStore = null,
  stageStore = null,
  setIntervalImpl = (fn, ms) => setInterval(fn, ms),
  clearIntervalImpl = (id) => clearInterval(id),
} = {}) {
  const controller = createController({ transport, draftMemory, actionStore, stageStore });
  const listeners = new Set();
  let raw = controller.getViewModel();
  let snapshot = mapComposerViewModel(raw);
  let lastScopeKey = null;
  let countdownTimer = null;
  let disposed = false;

  function syncCountdown() {
    const waiting = Number.isFinite(raw?.failure?.retryAfterMs) && raw.failure.retryAfterMs > 0;
    if (waiting && countdownTimer == null) {
      countdownTimer = setIntervalImpl(() => {
        if (!disposed) controller.refreshTime();
      }, COMPOSER_COUNTDOWN_INTERVAL_MS);
    } else if (!waiting && countdownTimer != null) {
      clearIntervalImpl(countdownTimer);
      countdownTimer = null;
    }
  }

  const unsubscribeController = controller.subscribe((vm) => {
    raw = vm;
    snapshot = mapComposerViewModel(vm);
    syncCountdown();
    for (const listener of listeners) listener(snapshot);
  });

  return Object.freeze({
    getSnapshot: () => snapshot,
    getRawViewModel: () => raw,
    subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("Listener must be a function");
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    // Binds the current channel scope + connectivity/write truth. Floor / no
    // channel leaves the last binding intact so per-channel drafts survive a
    // visit to the Floor. Only a genuine channel-scope change rebinds; within a
    // channel, connectivity/write changes propagate without a rebind.
    update({ accountId, verseId, roomId, channelId, online = true, canWrite = false } = {}) {
      if (disposed) return snapshot;
      const scope = { accountId, verseId, roomId, channelId };
      const key = scopeKeyOf(scope);
      if (!key) return snapshot; // floor / incomplete scope — do not disturb controller
      if (key !== lastScopeKey) {
        lastScopeKey = key;
        controller.bindScope(scope, { isOnline: online === true, canWrite: canWrite === true });
        void controller.checkReview?.();
        return snapshot;
      }
      controller.setOnline(online === true);
      controller.setWriteAvailable(canWrite === true);
      return snapshot;
    },

    // Reconcile pending sends against the canonical selected-stage source. The
    // controller settles by matching its receipt message UUID; unrelated ids or
    // a foreign target are ignored inside the controller.
    observeCanonicalStage(stage) {
      if (disposed || !stage) return snapshot;
      controller.observeCanonicalStage({
        verseId: stage.verseId,
        roomId: stage.roomId,
        channelId: stage.channelId,
        messageIds: Array.isArray(stage.messages) ? stage.messages.map((m) => m?.id) : [],
      });
      return snapshot;
    },

    // Typed user events — the ONLY mutation path. Each maps to one controller
    // method; none constructs identity, freezes payload, or calls a transport.
    changeDraft(text) { return controller.setDraftText(text); },
    setReply(messageId) { return controller.setReplyTarget(messageId); },
    send() { return controller.send(); },
    retry() { return controller.retry(); },
    cancel() { return controller.cancel(); },
    abandon() { return controller.abandon(); },
    checkReview() { return controller.checkReview(); },
    withdrawReview() { return controller.withdrawReview(); },
    revise() { return controller.revise(); },
    discardUnknown() { return controller.discardUnknown(); },
    dismissTerminal() { return controller.dismissTerminal(); },
    restoreDraft(draft) { return controller.restoreDraft(draft); },
    selectFiles(files) { return controller.selectAttachments(files); },
    removeAttachment(id) { return controller.removeAttachment(id); },
    retryAttachment(id) { return controller.retryAttachment(id); },

    dispose() {
      if (disposed) return;
      disposed = true;
      if (countdownTimer != null) {
        clearIntervalImpl(countdownTimer);
        countdownTimer = null;
      }
      unsubscribeController();
      controller.dispose();
      listeners.clear();
    },
    get isDisposed() { return disposed; },
  });
}
