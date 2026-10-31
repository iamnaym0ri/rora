import useDismissLayer from "../../platform/useDismissLayer.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Check, EyeOff, ShieldAlert, X } from "lucide-react";
import axios from "../../axios.jsx";
import { MobileBottomSheet } from "../mobile/MobileOverlayPrimitives.jsx";
import useMobileViewport from "../mobile/useMobileViewport.js";

const MOBILE_SHEET_EXIT_MS = 270;

const CONSEQUENCES = {
  block: [
    "They can no longer message you, and you can't message them.",
    "You stop appearing in each other's search, friend lists and member lists.",
    "Your friendship ends. Re-adding them later starts from a new request.",
    "Rora never tells them they were blocked — but the effects are visible.",
  ],
  restrict: [
    "They can still message you. Their messages arrive and stay readable.",
    "Nothing rings: no badge, no notification, no realtime ping.",
    "The conversation sinks to the bottom of your list, marked Restricted.",
    "They can't see when you're active. They are never told.",
  ],
};

/**
 * Block / Restrict — one decision, two severities, one modal.
 *
 * The two live side by side rather than behind separate entry points because
 * the choice between them IS the decision: someone reaching for "block" often
 * wants the quieter option and has no idea it exists. Showing both, with what
 * each actually does, is what makes restrict findable.
 *
 * `relation` is fetched on open rather than passed in. Every call site would
 * otherwise have to know the current state, and a stale "Block" button that
 * silently re-blocks an already-blocked account is a lie about what happened.
 */
export default function BlockUserModal({ target, onClose, onResolved }) {
  const displayName = String(target?.name || target?.username || "this account").trim();
  const handle = String(target?.username || "").trim();

  const [mode, setMode] = useState("block");
  const [relation, setRelation] = useState(null);
  const [loadingRelation, setLoadingRelation] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(true);
  const closeTimerRef = useRef(null);
  const { isPhone } = useMobileViewport();

  const requestClose = useCallback(() => {
    if (!isPhone) {
      onClose?.();
      return;
    }
    setMobileSheetOpen(false);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => onClose?.(), MOBILE_SHEET_EXIT_MS);
  }, [isPhone, onClose]);
  // The phone sheet registers itself; the centred dialog registers here.
  useDismissLayer(!isPhone, () => onClose?.());

  useEffect(() => {
    setMobileSheetOpen(true);
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, [target?.id]);

  useEffect(() => {
    let cancelled = false;
    const targetUserId = Number(target?.id);
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
      setLoadingRelation(false);
      return undefined;
    }
    setLoadingRelation(true);
    axios.get(`/rora/main/settings/blocks/relation/${targetUserId}`)
      .then((res) => {
        if (cancelled) return;
        setRelation(res.data?.relation || null);
        // Open on the option that UNDOES the current state, so the primary
        // action is never a no-op restatement of what is already true.
        if (res.data?.relation === "restrict") setMode("restrict");
      })
      .catch(() => { if (!cancelled) setRelation(null); })
      .finally(() => { if (!cancelled) setLoadingRelation(false); });
    return () => { cancelled = true; };
  }, [target?.id]);

  const active = relation === mode;

  const submit = async () => {
    const targetUserId = Number(target?.id);
    if (!Number.isFinite(targetUserId) || targetUserId <= 0) {
      setError("This account can't be actioned right now.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (active) {
        await axios.delete(`/rora/main/settings/blocks/${targetUserId}?kind=${mode}`);
        onResolved?.({ action: "cleared", kind: mode, targetUserId });
      } else {
        await axios.post("/rora/main/settings/blocks", { targetUserId, kind: mode });
        onResolved?.({ action: mode, kind: mode, targetUserId });
      }
      requestClose();
    } catch (err) {
      setError(err?.response?.data?.message || "That didn't go through. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const primaryLabel = active
    ? (mode === "block" ? `Unblock ${displayName}` : `Remove restriction`)
    : (mode === "block" ? `Block ${displayName}` : `Restrict ${displayName}`);

  const card = (
      <div className="rora-mod-card" onMouseDown={(event) => event.stopPropagation()}>
        <header className="rora-mod-head">
          <div className="rora-mod-head-copy">
            <h3>Block or restrict</h3>
            <p>{handle ? `@${handle}` : displayName}</p>
          </div>
          <button type="button" className="rora-mod-close" onClick={requestClose} aria-label="Close" disabled={busy}>
            <X size={16} />
          </button>
        </header>

        <div className="rora-mod-body">
          <div className="rora-mod-choice" role="radiogroup" aria-label="Severity">
            <button
              type="button"
              role="radio"
              aria-checked={mode === "block"}
              className={`rora-mod-option${mode === "block" ? " is-on" : ""}`}
              onClick={() => setMode("block")}
              disabled={busy}
            >
              <Ban size={17} aria-hidden="true" />
              <span className="rora-mod-option-copy">
                <strong>Block</strong>
                <small>Cut them off completely</small>
              </span>
              {relation === "block" ? <em className="rora-mod-option-state">Active</em> : null}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "restrict"}
              className={`rora-mod-option${mode === "restrict" ? " is-on" : ""}`}
              onClick={() => setMode("restrict")}
              disabled={busy}
            >
              <EyeOff size={17} aria-hidden="true" />
              <span className="rora-mod-option-copy">
                <strong>Restrict</strong>
                <small>Quieter. They never find out</small>
              </span>
              {relation === "restrict" ? <em className="rora-mod-option-state">Active</em> : null}
            </button>
          </div>

          <ul className="rora-mod-consequences">
            {CONSEQUENCES[mode].map((line) => (
              <li key={line}><Check size={13} aria-hidden="true" /><span>{line}</span></li>
            ))}
          </ul>

          {active ? (
            <p className="rora-mod-note">
              <ShieldAlert size={13} aria-hidden="true" />
              <span>
                {mode === "block"
                  ? `${displayName} is already blocked. Confirming lifts it.`
                  : `${displayName} is already restricted. Confirming lifts it.`}
              </span>
            </p>
          ) : null}

          {error ? <p className="rora-mod-error">{error}</p> : null}
        </div>

        <footer className="rora-mod-foot">
          <button type="button" className="rora-mod-btn" onClick={requestClose} disabled={busy}>Cancel</button>
          <button
            type="button"
            className={`rora-mod-btn is-primary${active ? "" : " is-danger"}`}
            onClick={submit}
            disabled={busy || loadingRelation}
          >
            {busy ? "Working…" : primaryLabel}
          </button>
        </footer>
      </div>
  );

  if (isPhone) {
    return (
      <MobileBottomSheet
        open={mobileSheetOpen}
        portalToBody
        layerClassName="rora-mod-phone-layer"
        className="main-messages-action-sheet main-moderation-action-sheet"
        title="Block or restrict"
        kicker="Conversation"
        onClose={onClose}
        labelledBy="main-block-mobile-sheet-title"
      >
        {card}
      </MobileBottomSheet>
    );
  }

  return (
    <div
      className="rora-mod-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Block or restrict ${displayName}`}
    >
      {card}
    </div>
  );
}
