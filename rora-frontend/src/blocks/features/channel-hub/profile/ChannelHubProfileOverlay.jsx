import useDismissLayer from "../../../../platform/useDismissLayer.js";
import InfoLink from '../../../../pages/legal/InfoLink.jsx';
import useVerseFieldReveal from "../../../../platform/useVerseFieldReveal.js";
import { X } from "lucide-react";
// Channel Hub Profile Overlay — the canonical recipe-owned profile surface.
//
// Mounted as its own portal inside the Channel Hub runtime. It is NOT a route,
// NOT a second component, and NOT behind a flag: Channel Hub renders member
// profiles through this renderer unconditionally, and reverting is an ordinary
// reviewed source rollback.
//
// It deliberately does not reuse the shared overlay host, because that host
// already stamps `role="dialog"` on its own wrapper and the blueprint requires
// exactly one dialog labelled by the display-name heading. The shared
// action-sheet primitive is left completely untouched for its other consumers.
//
// Focus containment reuses the Channel Hub's certified R6A primitive
// (`switchboard/focusContainment.js`) rather than introducing a second overlay
// manager.

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  collectFocusableElements,
  resolveWrapTarget,
} from "../switchboard/focusContainment.js";
import { PROFILE_STATE } from "./profileController.js";
import { AVAILABILITY, RELATIONSHIP } from "./profileContract.js";
import { GROUP_LABEL } from "./profileDraft.js";
import ProfileEditor from "./ProfileEditor.jsx";
import { DiscardConfirm } from "./profileEditParts.jsx";
import {
  ProfileActionRail,
  ProfileBannerBand,
  ProfileCanvasLayer,
  ProfileConfirm,
  ProfileFacts,
  ProfileIdentityBlock,
  ProfileMusicPanel,
  ProfileSkeleton,
  ProfileTombstone,
  ProfileVoice,
  StatusStrip,
} from "./profileParts.jsx";
import "./profile.css";
import "./profileEdit.css";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/**
 * Make everything outside the dialog inert, reversibly. Existing `inert` /
 * `aria-hidden` attributes are preserved rather than assumed absent, so
 * unmounting cannot strip an attribute another owner set.
 */
function useInertBackground(active, dialogRootRef) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;
    const host = dialogRootRef.current;
    if (!host) return undefined;

    const siblings = [];
    let branch = host;
    while (branch?.parentElement) {
      siblings.push(...Array.from(branch.parentElement.children).filter(element => element !== branch));
      branch = branch.parentElement;
      if (branch === document.body) break;
    }
    const prior = siblings.map((element) => ({
        element,
        inert: element.hasAttribute("inert"),
        ariaHidden: element.getAttribute("aria-hidden"),
      }));

    for (const { element } of prior) {
      element.setAttribute("inert", "");
      element.setAttribute("aria-hidden", "true");
    }
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      for (const { element, inert, ariaHidden } of prior) {
        if (inert) element.setAttribute("inert", "");
        else element.removeAttribute("inert");
        if (ariaHidden == null) element.removeAttribute("aria-hidden");
        else element.setAttribute("aria-hidden", ariaHidden);
      }
      document.body.style.overflow = priorOverflow;
    };
  }, [active, dialogRootRef]);
}

export default function ChannelHubProfileOverlay({
  snapshot,
  onClose,
  onAction,
  actionPending = null,
  actionNotice = null,
  triggerElement = null,
  edit = null,
  portalHost = null,
  presentationStyle = null,
}) {
  const { state, view, notice, stale, isEditing, isDirty, dirtyGroups } = snapshot;
  const headingId = useId();
  const dialogRootRef = useRef(null);
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const [confirming, setConfirming] = useState(null);
  const [discarding, setDiscarding] = useState(false);

  const open = state !== PROFILE_STATE.CLOSED;
  useInertBackground(open, dialogRootRef);
  useVerseFieldReveal(dialogRootRef, open);

  /**
   * The one place that decides whether leaving is safe.
   *
   * Every dismissal path goes through here — Escape, the close button, the
   * backdrop, and Cancel — so unsaved changes cannot be lost by picking a
   * different exit.
   */
  const requestLeave = useCallback(({ toView = false } = {}) => {
    if (isEditing && isDirty) {
      setDiscarding({ toView });
      return;
    }
    if (isEditing && toView) {
      edit?.leave?.();
      return;
    }
    onClose?.();
  }, [isEditing, isDirty, edit, onClose]);
  // Hardware back leaves the overlay with the same unsaved-change protection
  // as every other exit.
  useDismissLayer(open, () => {
    if (confirming) { setConfirming(null); return; }
    if (discarding) { setDiscarding(false); return; }
    if (actionPending || state === PROFILE_STATE.SAVE_PENDING) return;
    requestLeave();
  });

  const confirmDiscard = useCallback(() => {
    const target = discarding;
    setDiscarding(false);
    edit?.resetAll?.();
    if (target?.toView) edit?.leave?.();
    else onClose?.();
  }, [discarding, edit, onClose]);

  // ── Focus: initial placement ─────────────────────────────────────────────
  // View mode focuses the dialog container with the close button first in tab
  // order. (Edit mode focuses the first editable field — Pass 2.)
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const id = requestAnimationFrame(() => {
      if (document.activeElement && panel.contains(document.activeElement)) return;
      panel.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [open, state]);

  // ── Focus: restoration to the EXACT trigger element ──────────────────────
  useEffect(() => {
    if (open) return undefined;
    return undefined;
  }, [open]);
  useEffect(() => () => {
    // On unmount, hand focus back to the precise element that opened us — not
    // a container, not the body.
    const target = triggerElement;
    if (target && typeof target.focus === "function" && target.isConnected) {
      target.focus({ preventScroll: true });
    }
  }, [triggerElement]);

  // ── Escape ladder ────────────────────────────────────────────────────────
  //   ① top popover (confirmation) ② …dirty-draft protection (Pass 2)
  //   ③ close the profile and restore focus.
  const handleKeyDown = useCallback((event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      // ① The topmost layer always wins.
      if (confirming) {
        event.preventDefault();
        setConfirming(null);
        return;
      }
      if (discarding) {
        event.preventDefault();
        setDiscarding(false);
        return;
      }
      // ② A pending action or save must not be duplicated or abandoned.
      if (actionPending || state === PROFILE_STATE.SAVE_PENDING) {
        event.preventDefault();
        return;
      }
      // ③ Unsaved edits are protected before ④ closing.
      event.preventDefault();
      requestLeave();
      return;
    }
    if (event.key !== "Tab") return;
    const topLayer = confirming || discarding;
    const container = topLayer ? panelRef.current?.querySelector(".chp-confirm") : panelRef.current;
    if (!container) return;
    const elements = collectFocusableElements(container);
    const wrapTarget = resolveWrapTarget({
      elements,
      active: document.activeElement,
      shiftKey: event.shiftKey,
    });
    if (wrapTarget) {
      event.preventDefault();
      wrapTarget.focus();
    }
  }, [confirming, discarding, actionPending, state, requestLeave]);

  const runAction = useCallback((action) => {
    // Entering edit mode is a local transition, not a server dispatch — it
    // costs zero requests because the projection already carries editability.
    if (action.id === "profile.edit") {
      edit?.enter?.();
      return;
    }
    if (action.confirm) {
      setConfirming(action);
      return;
    }
    onAction?.(action);
  }, [onAction, edit]);

  const confirmNow = useCallback(() => {
    const action = confirming;
    setConfirming(null);
    if (action) onAction?.(action);
  }, [confirming, onAction]);

  const mode = useMemo(() => {
    if (state === PROFILE_STATE.LOADING) return "loading";
    if (state === PROFILE_STATE.PERMANENT_UNAVAILABLE) return "unavailable";
    if (isEditing) return "edit";
    return "view";
  }, [state, isEditing]);

  // The live region says what is happening, in words. Polite for progress,
  // assertive for anything the member must act on.
  const announcement = useMemo(() => {
    switch (state) {
      case PROFILE_STATE.LOADING: return { tone: "polite", text: "Loading profile" };
      case PROFILE_STATE.READY_EDIT_CLEAN: return { tone: "polite", text: "Editing your profile" };
      case PROFILE_STATE.SAVE_PENDING: return { tone: "polite", text: "Saving" };
      case PROFILE_STATE.SAVE_ACCEPTED: return { tone: "polite", text: "Profile saved" };
      case PROFILE_STATE.SAVE_REPLAYED: return { tone: "polite", text: "Already saved" };
      case PROFILE_STATE.OFFLINE_WITH_DRAFT: return { tone: "polite", text: "Offline, your changes are kept" };
      case PROFILE_STATE.VALIDATING: return { tone: "assertive", text: "Fix the highlighted fields before saving" };
      case PROFILE_STATE.SAVE_CONFLICT: return { tone: "assertive", text: "Changed elsewhere" };
      case PROFILE_STATE.SAVE_FAILED: return { tone: "assertive", text: "Not saved" };
      case PROFILE_STATE.AUTHORITY_LOST: return { tone: "assertive", text: "No longer permitted" };
      default: return null;
    }
  }, [state]);

  if (!open || typeof document === "undefined") return null;

  const canEdit = view?.viewer?.canEdit === true;
  const isSelf = view?.viewer?.relationship === RELATIONSHIP.SELF;

  const body = (
    <div
      ref={dialogRootRef}
      className="chp-root sbw"
      style={presentationStyle}
      data-mode={mode}
      data-reduced-motion={reducedMotion ? "true" : "false"}
    >
      <div
        className="chp-backdrop"
        onMouseDown={() => {
          if (actionPending || state === PROFILE_STATE.SAVE_PENDING) return;
          // Backdrop dismissal gets the SAME unsaved-change protection as
          // every other exit.
          requestLeave();
        }}
      />
      <div
        ref={panelRef}
        className="chp-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-busy={mode === "loading" || state === PROFILE_STATE.SAVE_PENDING ? "true" : undefined}
        tabIndex={-1}
        data-relationship={view?.viewer?.relationship || "unknown"}
        data-can-edit={canEdit ? "true" : "false"}
        data-editing={isEditing ? "true" : "false"}
        data-state={state}
        onKeyDown={handleKeyDown}
      >
        <button
          ref={closeRef}
          type="button"
          className="chp-close"
          onClick={() => {
            if (actionPending || state === PROFILE_STATE.SAVE_PENDING) return;
            requestLeave();
          }}
        >
          <span className="chp-sr">Close profile</span>
          <X size={20} aria-hidden="true" />
        </button>

        {/* Two live regions, one per politeness level — a single region cannot
            be both polite and assertive, and swapping its level at runtime is
            unreliable across screen readers. */}
        <div className="chp-sr" aria-live="polite">
          {announcement?.tone === "polite" ? announcement.text : ""}
        </div>
        <div className="chp-sr" aria-live="assertive">
          {announcement?.tone === "assertive" ? announcement.text : ""}
        </div>

        {mode === "loading" ? (
          <>
            {/* The heading exists even while loading so the dialog is never
                unlabelled for assistive technology. */}
            <h2 className="chp-sr" id={headingId}>Loading profile</h2>
            <ProfileSkeleton />
          </>
        ) : null}

        {mode === "unavailable" ? (
          <>
            <ProfileTombstone headingId={headingId} notice={notice} />
            <footer className="chp-rail">
              <div className="chp-rail-actions">
                <button type="button" className="chp-btn" data-severity="neutral" onClick={onClose}>Close</button>
              </div>
            </footer>
          </>
        ) : null}

        {mode === "edit" && view ? (
          <div className="chpe-shell">
            {/* The heading still labels the dialog in edit mode; the visible
                name lives in the live preview. */}
            <h2 className="chp-sr" id={headingId}>{view.identity.displayName}</h2>

            {state === PROFILE_STATE.SAVE_CONFLICT ? (
              <div className="chpe-banner" data-tone="danger" role="alert">
                <p>
                  <span className="chpe-banner-word">CONFLICT</span>
                  This profile changed somewhere else. Your edits are still here.
                </p>
                <div className="chpe-banner-actions">
                  <button type="button" className="chp-btn" data-severity="neutral" onClick={() => edit?.keepEditing?.()}>
                    Keep editing
                  </button>
                  <button type="button" className="chp-btn" data-severity="elevated" onClick={() => edit?.reload?.()}>
                    Reload the newer version
                  </button>
                </div>
              </div>
            ) : null}

            {state === PROFILE_STATE.OFFLINE_WITH_DRAFT ? (
              <div className="chpe-banner" data-tone="caution" role="status">
                <p>
                  <span className="chpe-banner-word">OFFLINE</span>
                  You&apos;re offline. Your changes are kept and you can save when you reconnect.
                </p>
              </div>
            ) : null}

            {state === PROFILE_STATE.AUTHORITY_LOST ? (
              <div className="chpe-banner" data-tone="danger" role="alert">
                <p>
                  <span className="chpe-banner-word">NOT PERMITTED</span>
                  You&apos;re no longer able to edit this profile. Your text is still here so you can copy it.
                </p>
              </div>
            ) : null}

            {state === PROFILE_STATE.SAVE_FAILED ? (
              <div className="chpe-banner" data-tone="danger" role="alert">
                <p>
                  <span className="chpe-banner-word">{snapshot.saveError?.uncertain ? 'NOT CONFIRMED' : 'NOT SAVED'}</span>
                  {snapshot.saveError?.message || "Your profile wasn't saved."} Nothing was lost.
                </p>
                {snapshot.saveError?.guidelinesPath ? <InfoLink to="/community-guidelines" target="_blank" rel="noopener noreferrer">Community guidelines (opens separately)</InfoLink> : null}
                <div className="chpe-banner-actions">
                  <button type="button" className="chp-btn" data-severity="neutral" onClick={() => edit?.keepEditing?.()}>
                    Keep editing
                  </button>
                  <button type="button" className="chp-btn" data-severity="primary" onClick={() => edit?.retry?.()}>
                    Try again
                  </button>
                </div>
              </div>
            ) : null}

            <ProfileEditor
              snapshot={snapshot}
              headingId={headingId}
              media={edit?.media || {}}
              onField={edit?.setField}
              onMedia={edit?.uploadPicture}
              onResetAll={() => edit?.resetAll?.()}
              onCancel={() => requestLeave({ toView: true })}
              onSave={() => edit?.save?.()}
            />
          </div>
        ) : null}

        {(state === PROFILE_STATE.SAVE_ACCEPTED || state === PROFILE_STATE.SAVE_REPLAYED) && view ? (
          <div className="chpe-saved-strip" role="status">
            <span className="chpe-banner-word">{state === PROFILE_STATE.SAVE_REPLAYED ? "ALREADY SAVED" : "SAVED"}</span>
            <span>{notice?.text}</span>
            <button type="button" className="chp-btn" data-severity="neutral" onClick={() => edit?.enter?.()}>
              Keep editing
            </button>
            <button type="button" className="chp-btn" data-severity="primary" onClick={onClose}>Close</button>
          </div>
        ) : null}

        {mode === "view" && view ? (
          <>
            <ProfileBannerBand
              availability={view.identity.bannerAvailability}
              descriptor={view.identity.bannerDescriptor}
            />
            <div className="chp-plate">
              <ProfileCanvasLayer paint={view.appearance.profileBackgroundPaint} />
              <div className="chp-plate-body">
                <ProfileIdentityBlock view={view} headingId={headingId} />

                {stale ? (
                  <StatusStrip
                    word={notice?.word || "STALE"}
                    text={notice?.text || "Showing what was last loaded."}
                    tone="caution"
                  />
                ) : null}

                {view.viewer.relationship === RELATIONSHIP.RESTRICTED ? (
                  <StatusStrip word="LIMITED" text="You can see only this member's name here." tone="neutral" />
                ) : null}

                <div className="chp-columns">
                  <div className="chp-column-voice">
                    <ProfileVoice bio={view.content.bio} availability={view.content.bioAvailability} />
                    <ProfileFacts view={view} />
                  </div>
                  <ProfileMusicPanel music={view.content.music} availability={view.content.musicAvailability} />
                </div>

                {actionNotice ? (
                  <StatusStrip
                    word={actionNotice.word}
                    text={actionNotice.text}
                    tone={actionNotice.tone === "assertive" ? "danger" : "neutral"}
                    role={actionNotice.tone === "assertive" ? "alert" : "status"}
                  />
                ) : null}

                <ProfileActionRail
                  actions={view.viewer.availableActions}
                  identifier={view.identity.publicIdentifier}
                  pendingActionId={actionPending}
                  onAction={runAction}
                />

                {/* Self with no granted field, or any viewer with no granted
                    action, gets a single neutral line — never a ghost button. */}
                {view.viewer.availableActions.length === 0 && isSelf ? (
                  <p className="chp-quiet">Editing isn&apos;t available for this profile.</p>
                ) : null}
              </div>
            </div>
          </>
        ) : null}

        {confirming ? (
          <div className="chp-confirm-layer">
            <ProfileConfirm
              action={confirming}
              memberName={view?.identity?.displayName || "this member"}
              onConfirm={confirmNow}
              onCancel={() => setConfirming(null)}
            />
          </div>
        ) : null}

        {discarding ? (
          <div className="chp-confirm-layer">
            <DiscardConfirm
              groups={(dirtyGroups || []).map((group) => GROUP_LABEL[group] || group)}
              onDiscard={confirmDiscard}
              onKeep={() => setDiscarding(false)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );

  return createPortal(body, portalHost || document.body);
}

export { AVAILABILITY };
