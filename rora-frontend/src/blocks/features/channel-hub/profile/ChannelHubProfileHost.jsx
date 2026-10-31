import { unusableFileCode, unusableFileMessage } from '../../../../platform/mediaRefusal.js';
// Channel Hub Profile Overlay — the single mount point.
//
// One host, mounted once inside the Verse runtime. Every existing profile
// intent (member rail, People row, message author chip, mention, applicant row,
// moderation target, own Verse-strip chip, deep intent with an edit hint)
// resolves to the SAME target shape and lands here, because the intent — not
// the component — is the contract.
//
// The host owns nothing but wiring: the controller owns state, the overlay owns
// presentation, and the existing Command/member authority owns moderation.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import axios from "../../../../axios.jsx";
import { useVerse } from "../../../../verseContext.js";
import { channelHubPresentationStyle } from "../runtime/channelHubPresentationTokens.js";
import ChannelHubProfileOverlay from "./ChannelHubProfileOverlay.jsx";
import { ACTION_ID, EDITABLE_FIELD } from "./profileContract.js";
import { createProfileController, PROFILE_STATE } from "./profileController.js";
import { createProfileTransport } from "./profileTransport.js";
import { clearProfileTrigger, readProfileTrigger } from "./profileTriggerRegistry.js";
import { DESTRUCTIVE_ACTION, confirmDestructive } from "../../../../commands/commandConfirmation.js";

// id → the action the EXISTING member authority understands. The profile
// dispatches; it never authorizes, and it implements no moderation logic.
const MEMBER_ACTION_DISPATCH = Object.freeze({
  [ACTION_ID.MEMBER_MUTE]: "mute",
  [ACTION_ID.MEMBER_UNMUTE]: "unmute",
  [ACTION_ID.MEMBER_KICK]: "kick",
  [ACTION_ID.MEMBER_BAN]: "ban",
  [ACTION_ID.MEMBER_UNBAN]: "unban",
});

// dispatch → the catalogued destructive action, so this overlay asks the same
// question the panel asks, in the same words, from the one catalogue.
//
// THIS SURFACE WAS OFF THE BOUNDARY. Phase 0 routed every destructive operation
// the Command Panel could reach through `confirmDestructive`, and the Members
// section carries the identical map. This overlay is the OTHER way to moderate
// somebody — it replaced the account-card sheet and brought its own dispatcher —
// so kick, ban, mute and unban were one click with no step in between, on the
// surface a moderator is most likely to use.
//
// `unmute` is absent deliberately, exactly as it is in the panel's map: it lifts
// a restriction and needs no confirmation.
const MEMBER_ACTION_CONFIRMATION = Object.freeze({
  mute: DESTRUCTIVE_ACTION.MEMBER_MUTE,
  kick: DESTRUCTIVE_ACTION.MEMBER_KICK,
  ban: DESTRUCTIVE_ACTION.MEMBER_BAN,
  unban: DESTRUCTIVE_ACTION.MEMBER_UNBAN,
});

// A target with no subaccount is not a member profile. This renders the honest
// state with zero requests rather than a fabricated card.
const NO_MEMBER_SNAPSHOT = Object.freeze({
  state: PROFILE_STATE.PERMANENT_UNAVAILABLE,
  target: null,
  view: null,
  notice: Object.freeze({
    tone: "polite",
    word: "NOT A MEMBER",
    text: "This person doesn't have a profile in this Verse yet.",
  }),
  stale: false,
  editRequested: false,
  isOpen: true,
});

function mintMediaKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function fileAttemptSignature(file) {
  return [file?.name, file?.size, file?.type, file?.lastModified].map((value) => String(value ?? "")).join("\u0000");
}

/**
 * @param {object|null} target  `{ verseId, subaccountId, edit? }` or null when closed
 * @param {function} onClose    clears the route-state key that opened us
 * @param {function} [onRosterInvalidate]  called exactly once after a member
 *                              action changes the target's truth
 */
export default function ChannelHubProfileHost({ target, onClose, onRosterInvalidate, runtimeRef }) {
  const { recipeState } = useVerse();
  const presentationStyle = useMemo(() => channelHubPresentationStyle(recipeState?.presentation?.surfaces), [recipeState?.presentation?.surfaces]);
  const transport = useMemo(() => createProfileTransport(axios), []);
  const controller = useMemo(() => createProfileController({ transport }), [transport]);

  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);

  const [actionPending, setActionPending] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  // Per-control picture state. Deliberately NOT in the draft: an upload failure
  // is about one control, and must never disturb any other dirty field.
  const [media, setMedia] = useState({});
  const triggerRef = useRef(null);
  const stagedMediaRef = useRef({});
  const mediaAttemptRef = useRef({});

  const discardStaged = useCallback((onlySlot = null) => {
    const staged = stagedMediaRef.current;
    const entries = onlySlot
      ? (staged[onlySlot] ? [[onlySlot, staged[onlySlot]]] : [])
      : Object.entries(staged);
    for (const [slot, descriptor] of entries) {
      delete stagedMediaRef.current[slot];
      void transport.discardPicture(descriptor);
    }
    if (onlySlot) {
      delete mediaAttemptRef.current[onlySlot];
      setMedia((prior) => {
        const next = { ...prior };
        delete next[onlySlot];
        return next;
      });
    } else {
      mediaAttemptRef.current = {};
      setMedia({});
    }
  }, [transport]);

  // Open / retarget / close. A target change aborts in-flight work inside the
  // controller, so a late response for the previous member can never paint.
  useEffect(() => {
    discardStaged();
    if (!target) {
      controller.close();
      return;
    }
    triggerRef.current = readProfileTrigger();
    setActionNotice(null);
    setActionPending(null);
    setMedia({});
    // Two historical entry points (an access-request applicant and a reported
    // user whose subaccount is gone) carry no subaccount. There is no member
    // profile to project for them, so nothing is requested at all — the
    // overlay states that plainly instead of inventing a card.
    if (!Number.isSafeInteger(Number(target.subaccountId)) || Number(target.subaccountId) <= 0) {
      controller.close();
      return;
    }
    controller.open(target);
    // Depending on the target's IDENTITY fields rather than the object is
    // deliberate: the route-state object is rebuilt on every patch, and
    // re-opening on a new object reference would refetch the same member.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, discardStaged, target?.verseId, target?.subaccountId, target?.edit]);

  useEffect(() => () => {
    for (const descriptor of Object.values(stagedMediaRef.current)) {
      void transport.discardPicture(descriptor);
    }
    stagedMediaRef.current = {};
  }, [transport]);

  // Reconnect refetches the current target once and clears the stale marker.
  // A live draft survives it: the refresh updates the baseline underneath the
  // editor rather than ejecting the member from it.
  useEffect(() => {
    if (!target || typeof window === "undefined") return undefined;
    const onOnline = () => controller.refresh();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [controller, target]);

  // A deep intent may carry an explicit edit hint. It is honoured ONLY when the
  // server also says this viewer is self and granted at least one field — the
  // hint alone grants nothing.
  useEffect(() => {
    if (!target?.edit) return;
    if (snapshot.state !== "ready_view") return;
    if (!snapshot.view?.viewer?.canEdit) return;
    controller.enterEdit();
  }, [controller, target?.edit, snapshot.state, snapshot.view?.viewer?.canEdit]);

  const close = useCallback(() => {
    discardStaged();
    clearProfileTrigger();
    onClose?.();
  }, [discardStaged, onClose]);

  // ── Picture lifecycle ───────────────────────────────────────────────────
  // Intake goes through the EXISTING sanctioned media endpoint. A staged
  // replacement never disturbs the accepted picture: only the DRAFT changes, so
  // a rejected or abandoned save leaves the previous descriptor standing.
  // A per-field failure is reported on that control alone and never erases any
  // other dirty field.
  const uploadPicture = useCallback(async (field, file) => {
    if (!target || !file) return;
    const slot = field === EDITABLE_FIELD.AVATAR ? "avatar" : "banner";
    const signature = fileAttemptSignature(file);
    const priorAttempt = mediaAttemptRef.current[slot];
    const attempt = priorAttempt?.signature === signature
      ? priorAttempt
      : { signature, idempotencyKey: mintMediaKey() };
    mediaAttemptRef.current[slot] = attempt;
    setMedia((prior) => ({ ...prior, [slot]: { busy: true, error: null } }));
    controller.beginResourceSelection();
    try {
      const result = await transport.uploadPicture({
        verseId: target.verseId,
        slot,
        file,
        idempotencyKey: attempt.idempotencyKey,
      });
      if (!result.ok) {
        // A received failure proves this request did not lose a success
        // response. Only network-unknown attempts retain their key for replay.
        if (result.status != null) delete mediaAttemptRef.current[slot];
        setMedia((prior) => ({
          ...prior,
          [slot]: { busy: false, error: result.status === 400 && unusableFileCode(result.code)
            ? unusableFileMessage(result.code) : "That picture couldn't be uploaded." },
        }));
        return;
      }
      const prior = stagedMediaRef.current[slot];
      delete mediaAttemptRef.current[slot];
      stagedMediaRef.current[slot] = {
        verseId: target.verseId,
        resourceId: result.descriptor.resourceId,
      };
      if (prior && prior.resourceId !== result.descriptor.resourceId) {
        void transport.discardPicture(prior);
      }
      setMedia((prior) => ({ ...prior, [slot]: { busy: false, error: null } }));
      controller.setField(field, { availability: "available", ...result.descriptor });
    } catch {
      setMedia((prior) => ({
        ...prior,
        [slot]: { busy: false, error: "That picture couldn't be uploaded." },
      }));
    } finally {
      controller.endResourceSelection();
    }
  }, [target, controller, transport]);

  const editApi = useMemo(() => ({
    enter: () => controller.enterEdit(),
    leave: () => { discardStaged(); controller.leaveEdit(); },
    setField: (field, value) => controller.setField(field, value),
    resetAll: () => { discardStaged(); controller.resetAll(); },
    save: () => controller.save(),
    retry: () => controller.save({ retry: true }),
    reload: () => { discardStaged(); controller.reloadAfterConflict(); },
    keepEditing: () => controller.keepEditing(),
    uploadPicture,
    media,
  }), [controller, discardStaged, uploadPicture, media]);

  // An accepted save refreshes the roster exactly once — the projection itself
  // came back with the write, so no second profile read is issued.
  const acceptedRef = useRef(null);
  useEffect(() => {
    if (snapshot.state !== "save_accepted") return;
    const stamp = snapshot.view?.freshness?.profileRevision ?? 0;
    if (acceptedRef.current === stamp) return;
    acceptedRef.current = stamp;
    stagedMediaRef.current = {};
    setMedia({});
    onRosterInvalidate?.();
  }, [snapshot.state, snapshot.view?.freshness?.profileRevision, onRosterInvalidate]);

  const runAction = useCallback(async (action) => {
    if (!target || actionPending) return;

    // `profile.edit` is handled inside the overlay as a local transition (it
    // costs zero requests); it never reaches this dispatcher.
    if (action.id === ACTION_ID.PROFILE_EDIT) return;

    const dispatch = MEMBER_ACTION_DISPATCH[action.id];
    if (!dispatch) return; // unknown id: nothing happens, no request is made

    // AWAITED, and the await is the whole point. `confirmDestructive` is async
    // and a Promise is always truthy, so `if (!confirmDestructive(...))` would
    // proceed WITHOUT asking — invisible to lint and to browser tests. A
    // decline leaves the profile exactly as it was and issues no request.
    const confirmation = MEMBER_ACTION_CONFIRMATION[dispatch];
    if (confirmation && !await confirmDestructive(confirmation, {
      displayName: snapshot.view?.identity?.displayName || null,
    })) return;

    setActionPending(action.id);
    setActionNotice(null);
    try {
      await axios.post(
        `/verses/${encodeURIComponent(target.verseId)}/members/${encodeURIComponent(target.subaccountId)}/moderate`,
        { action: dispatch },
      );
      setActionNotice({ tone: "polite", word: "DONE", text: `${action.label} completed.` });
      // A target-changing success re-projects to the new truth (often a
      // tombstone) rather than closing the profile silently.
      controller.refresh();
      onRosterInvalidate?.();
    } catch (error) {
      // Failure is reported in text and NEVER closes the profile.
      const message = error?.response?.data?.error;
      setActionNotice({
        tone: "assertive",
        word: "NOT DONE",
        text: typeof message === "string" && message ? message : `${action.label} didn't complete.`,
      });
    } finally {
      setActionPending(null);
    }
  }, [target, actionPending, controller, onRosterInvalidate, snapshot.view?.identity?.displayName]);

  if (!target) return null;

  const hasSubaccount = Number.isSafeInteger(Number(target.subaccountId)) && Number(target.subaccountId) > 0;

  return (
    <ChannelHubProfileOverlay
      portalHost={runtimeRef?.current}
      presentationStyle={presentationStyle}
      snapshot={hasSubaccount ? snapshot : NO_MEMBER_SNAPSHOT}
      onClose={close}
      onAction={runAction}
      actionPending={actionPending}
      actionNotice={actionNotice}
      triggerElement={triggerRef.current}
      edit={editApi}
    />
  );
}
