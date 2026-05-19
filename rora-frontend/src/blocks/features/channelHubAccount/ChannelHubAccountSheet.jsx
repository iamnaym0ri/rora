// Channel Hub subaccount overlay shell. Mounted by `actionSheetBlock` as
// the `channelHubAccount` sheet variant. Reads `runtime.channelHubAccount`
// policy from the verse manifest and decides which fields render, which
// edit controls show, and which of the five visual styles paints the
// card. See `/home/iamnaym0ri/projects/rora/docs/parking2.md` for the
// authoritative contract.
//
// The same sheet opens from every entry point: member rail, chat author
// chip, mention click, Verse strip chip. Each entry passes a `member`
// payload; this component resolves the rest from `useVerse()`.

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import "../../../verse-channel-hub-account.css";

import ChannelHubAccountCard from "./ChannelHubAccountCard.jsx";
import ChannelHubAccountEditor from "./ChannelHubAccountEditor.jsx";
import { normalizeChannelHubBadges, readChannelHubProfile } from "./helpers.js";
import { resolveChannelHubAccountPolicy } from "./policy.js";

export default function ChannelHubAccountSheet({ payload, ctx, close }) {
  const { userSubAccount, verseManifest, rawPayload, emitIntent } = useVerse();
  const bodyRef = useRef(null);
  useChannelHubSheetDragDismiss(bodyRef, close);

  const member = payload?.member || null;
  const policy = useMemo(() => resolveChannelHubAccountPolicy(verseManifest), [verseManifest]);

  const seedProfile = useMemo(
    () => readChannelHubProfile(member, userSubAccount, ctx?.verseId),
    [member, userSubAccount, ctx?.verseId],
  );

  const [profile, setProfile] = useState(seedProfile);
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState("ready");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSelfFromServer, setIsSelfFromServer] = useState(null);
  const [viewerRoleFromServer, setViewerRoleFromServer] = useState(null);

  // Re-seed when payload changes (different entry point, same sheet).
  useEffect(() => {
    setProfile(seedProfile);
    setEditing(false);
  }, [seedProfile]);

  // Hydrate fully from the dedicated read endpoint so the overlay sees
  // server-projected `publicFields`, role, badges, and moderation status
  // without depending on the rail payload's shape. Falls back to the
  // seeded profile when the endpoint is unavailable (older backends or
  // network failure) so the user never sees an empty card.
  useEffect(() => {
    let aborted = false;
    const verseId = ctx?.verseId;
    const subaccountId = seedProfile?.subaccountId;
    if (!verseId) return undefined;
    // parking3 §15.5 — applicant cards (no subaccount yet). Render the
    // seeded card without hitting the read endpoint; edit affordances
    // stay hidden because `isSelf === false`. Skipping the fetch keeps
    // the overlay snappy and avoids a guaranteed 400/404.
    if (!subaccountId) {
      setState("ready");
      return undefined;
    }
    setState("loading");
    (async () => {
      try {
        const res = await axios.get(`/verses/${encodeURIComponent(verseId)}/accounts/${encodeURIComponent(subaccountId)}`);
        if (aborted) return;
        const account = res?.data?.account;
        if (account) {
          setProfile((prev) => ({
            ...prev,
            displayName: account.displayName ?? prev.displayName,
            pfp:         account.pfp ?? prev.pfp ?? "",
            banner:      account.banner ?? prev.banner ?? "",
            bio:         account.bio ?? prev.bio ?? "",
            links:       Array.isArray(account.links) ? account.links : prev.links,
            role:        account.role || prev.role,
            badges:      Array.isArray(account.badges) ? normalizeChannelHubBadges(account.badges) : (prev.badges || []),
            joinedAt:    account.joinedAt || account.joined_at || prev.joinedAt || null,
            metadata: { ...(prev.metadata || {}), ...(account.metadata || {}) },
            moderation:  account.moderation && typeof account.moderation === "object" ? account.moderation : (prev.moderation || {}),
          }));
        }
        if (typeof res?.data?.isSelf === "boolean") {
          setIsSelfFromServer(res.data.isSelf);
        }
        if (typeof res?.data?.viewerRole === "string") {
          setViewerRoleFromServer(res.data.viewerRole);
        }
        if (res?.data?.deactivated) {
          setState("deactivated");
        } else {
          setState("ready");
        }
      } catch (err) {
        if (aborted) return;
        // Falling back to seed profile is fine — the overlay still works.
        // Only surface a hard error when even the seed is missing data.
        if (!seedProfile?.displayName) {
          setState("error");
          setErrorMessage(err?.response?.data?.error || err?.message || "Failed to load account.");
        } else {
          setState("ready");
        }
      }
    })();
    return () => { aborted = true; };
  }, [ctx?.verseId, seedProfile?.subaccountId, seedProfile?.displayName]);

  const isSelf = isSelfFromServer !== null ? isSelfFromServer : seedProfile.isSelf;

  // The verse manifest's recipe id; used for the `verseType` argument the
  // patch + media endpoints require. Fall back to the well-known string
  // so the call still works when the manifest hasn't finished hydrating.
  const verseType = useMemo(() => (
    rawPayload?.verse?.template_key
      || verseManifest?.family
      || userSubAccount?.versetype
      || "channel_hub"
  ), [rawPayload, verseManifest, userSubAccount]);

  const onSaved = (savedAccount) => {
    if (savedAccount) {
      setProfile((prev) => ({
        ...prev,
        displayName: savedAccount.displayName ?? prev.displayName,
        pfp:         savedAccount.pfp ?? prev.pfp,
        banner:      savedAccount.banner ?? prev.banner,
        bio:         savedAccount.bio ?? prev.bio,
        links:       Array.isArray(savedAccount.links) ? savedAccount.links : prev.links,
        badges:      Array.isArray(savedAccount.badges) ? normalizeChannelHubBadges(savedAccount.badges) : (prev.badges || []),
        joinedAt:    savedAccount.joinedAt || savedAccount.joined_at || prev.joinedAt || null,
        metadata:    { ...(prev.metadata || {}), ...(savedAccount.metadata || {}) },
      }));
    }
    setEditing(false);
  };

  const resolvedViewerRole = viewerRoleFromServer
    || ctx?.currentUserRole
    || (userSubAccount?.membership?.role)
    || null;
  const viewerIsModerator = resolvedViewerRole === "owner" || resolvedViewerRole === "mod";

  const openMemberTools = () => {
    // blueprint §7.4 — Owner/mod viewing another member gets a footer
    // entry into the dedicated Member Moderation Sheet (mute / kick /
    // ban / make mod). The sheet itself is a separate primitive; here
    // we just dispatch the intent and pass the target subaccount.
    emitIntent({
      type: "OPEN_MEMBER_MODERATION_SHEET",
      from: "ChannelHubAccountSheet",
      payload: {
        verseId: ctx?.verseId,
        subaccount_id: profile?.subaccountId,
        user_id:       profile?.userId,
        display_name:  profile?.displayName,
        role:          profile?.role,
      },
    });
  };

  return (
    <div
      ref={bodyRef}
      className="v-sheet-body v-ch-account"
      data-role="channel-hub-account"
      data-account-style={policy.style}
    >
      <ChannelHubAccountCard
        profile={profile}
        policy={policy}
        style={policy.style}
        state={state}
        errorMessage={errorMessage}
        viewerRole={resolvedViewerRole}
        isSelf={isSelf}
        badges={profile?.badges || []}
      />

      {state === "ready" && isSelf && editing ? (
        <ChannelHubAccountEditor
          profile={profile}
          policy={policy}
          verseId={ctx?.verseId}
          verseType={verseType}
          onSaved={onSaved}
          onCancel={() => setEditing(false)}
        />
      ) : null}

      {state === "ready" && isSelf && !editing ? (
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn secondary" onClick={close}>Close</button>
          <button type="button" className="v-sheet-btn primary" onClick={() => setEditing(true)}>
            Edit account
          </button>
        </div>
      ) : null}

      {state === "ready" && !isSelf ? (
        <div className="v-sheet-foot">
          {viewerIsModerator ? (
            <button
              type="button"
              className="v-sheet-btn ghost"
              data-role="member-tools"
              onClick={openMemberTools}
              title="Open Member tools (moderate this member)"
            >
              Member tools
            </button>
          ) : null}
          <button type="button" className="v-sheet-btn secondary" onClick={close}>Close</button>
        </div>
      ) : null}

      {state === "deactivated" ? (
        <div className="v-sheet-foot">
          <button type="button" className="v-sheet-btn primary" onClick={close}>Close</button>
        </div>
      ) : null}
    </div>
  );
}

// blueprint §8.3 / parking3 §15.2 — drag-to-dismiss for the mobile bottom
// sheet. Attaches pointer listeners to the closest overlay panel so the
// user can drag the sheet down past a threshold (40% of the panel height
// OR a velocity > 0.6 px/ms) to close. Desktop/tablet viewports >=768px
// bypass the effect — the centered modal does not benefit from
// drag-down dismissal. The hook does not push browser history; the
// existing backdrop tap + Esc fallbacks remain functional.
function useChannelHubSheetDragDismiss(bodyRef, close) {
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; }, [close]);

  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return undefined;
    const panel = bodyEl.closest(".v-overlay-panel.v-overlay-ch-account");
    if (!panel) return undefined;

    let pointerId = null;
    let startY = 0;
    let startTime = 0;
    let lastY = 0;
    let lastTime = 0;
    let dragging = false;
    let baselineTransition = "";

    function isMobile() {
      return window.matchMedia("(max-width: 767px)").matches;
    }

    function shouldStartDrag(target) {
      // Only start drag when the user pulls from the top of the sheet
      // (top 80px) or directly on the head bar. Avoids hijacking scroll
      // for users reading the bio/links lower down.
      if (!isMobile()) return false;
      const rect = panel.getBoundingClientRect();
      const localY = (window.event?.clientY ?? lastY) - rect.top;
      if (localY <= 80) return true;
      const head = panel.querySelector(".v-sheet-head");
      if (head && head.contains(target)) return true;
      return false;
    }

    function onPointerDown(e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!isMobile()) return;
      if (panel.scrollTop > 0) return;
      if (!shouldStartDrag(e.target)) return;
      pointerId = e.pointerId;
      startY = e.clientY;
      lastY = e.clientY;
      startTime = performance.now();
      lastTime = startTime;
      dragging = true;
      baselineTransition = panel.style.transition;
      panel.style.transition = "none";
      try {
        panel.setPointerCapture(pointerId);
      } catch { /* iOS Safari occasionally rejects capture — non-fatal */ }
    }

    function onPointerMove(e) {
      if (!dragging || e.pointerId !== pointerId) return;
      const delta = e.clientY - startY;
      lastY = e.clientY;
      lastTime = performance.now();
      if (delta <= 0) {
        panel.style.transform = "";
        return;
      }
      panel.style.transform = `translateY(${delta}px)`;
    }

    function endDrag(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      const totalDelta = Math.max(0, lastY - startY);
      const elapsed = Math.max(1, lastTime - startTime);
      const velocity = totalDelta / elapsed;
      const threshold = Math.max(120, panel.getBoundingClientRect().height * 0.4);
      try { panel.releasePointerCapture(pointerId); } catch { /* see above */ }
      pointerId = null;
      panel.style.transition = baselineTransition;
      panel.style.transform = "";
      if (totalDelta >= threshold || velocity >= 0.6) {
        try { closeRef.current?.(); } catch { /* close failure surfaced upstream */ }
      }
    }

    panel.addEventListener("pointerdown", onPointerDown);
    panel.addEventListener("pointermove", onPointerMove);
    panel.addEventListener("pointerup", endDrag);
    panel.addEventListener("pointercancel", endDrag);

    return () => {
      panel.removeEventListener("pointerdown", onPointerDown);
      panel.removeEventListener("pointermove", onPointerMove);
      panel.removeEventListener("pointerup", endDrag);
      panel.removeEventListener("pointercancel", endDrag);
      panel.style.transform = "";
      panel.style.transition = baselineTransition;
    };
  }, [bodyRef]);
}
