// OUTREACH DRAFTS — the operator's panel (Track A / A2a, R7).
//
// Lists every draft this operator has built: community name, recipe, created
// and expiry dates, status, Copy preview link, and Discard. Deliberately NOT a
// CRM — no candidates, contact details or message state live in Rora; that is
// the external audience project's job.

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, ExternalLink, X } from "lucide-react";

import useBodyScrollLock from "../../main/mobile/useBodyScrollLock.js";
import ErrorToast from "../../platform/ErrorToast.jsx";
import {
  absolutePreviewUrl, discardOutreachDraft, formatDraftDate, listOutreachDrafts,
} from "./outreachApi.js";
import "../../verse-generate.css";
import "./outreach.css";

const STATUS_LABEL = Object.freeze({
  active: "Live",
  expired: "Expired",
  discarded: "Discarded",
  claimed: "Claimed",
});

function DraftRow({ draft, onDiscarded }) {
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = draft.status === "active";
  const url = absolutePreviewUrl(draft.previewPath);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("The link could not be copied.");
    }
  };

  const discard = async () => {
    setBusy(true);
    setError("");
    try {
      const updated = await discardOutreachDraft(draft.id);
      onDiscarded(updated || { ...draft, status: "discarded", previewPath: null });
    } catch {
      setError("This draft could not be discarded. Try again.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <li className="od-row" data-status={draft.status}>
      <div className="od-rowMain">
        <strong className="od-name">{draft.communityName}</strong>
        <span className="od-meta">
          {draft.recipeLabel}
          <span aria-hidden="true"> · </span>
          Created {formatDraftDate(draft.createdAt)}
          <span aria-hidden="true"> · </span>
          {live ? `Expires ${formatDraftDate(draft.expiresAt)}` : `Expired or ended`}
        </span>
        <ErrorToast message={error} id="outreach-draft-error" />
      </div>
      <span className={`od-status is-${draft.status}`}>{STATUS_LABEL[draft.status] || draft.status}</span>
      <div className="od-actions">
        {live && url ? (
          <>
            <button type="button" className="od-btn" onClick={copy}>
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy preview link"}
            </button>
            <a className="od-btn" href={draft.previewPath} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} /> Open
            </a>
          </>
        ) : live && draft.linkUnavailable ? (
          <span className="od-meta">Link unavailable</span>
        ) : null}
        {live ? (
          confirming ? (
            <>
              <button type="button" className="od-btn is-danger" onClick={discard} disabled={busy}>
                {busy ? "Discarding…" : "Discard for good"}
              </button>
              <button type="button" className="od-btn" onClick={() => setConfirming(false)} disabled={busy}>Keep</button>
            </>
          ) : (
            <button type="button" className="od-btn" onClick={() => setConfirming(true)}>Discard</button>
          )
        ) : null}
      </div>
    </li>
  );
}

export default function OutreachDraftsPanel({ onClose }) {
  useBodyScrollLock(true);
  const [drafts, setDrafts] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setDrafts(await listOutreachDrafts());
    } catch {
      setDrafts([]);
      setError("Drafts could not be loaded.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const onDiscarded = useCallback((updated) => {
    setDrafts((current) => (current || []).map((row) => (row.id === updated.id ? { ...row, ...updated } : row)));
  }, []);

  const mount = typeof document !== "undefined"
    ? (document.querySelector(".main-shell-root") || document.body)
    : null;
  const panel = (
    <div className="vc-root vs-root vg-root od-root" role="dialog" aria-modal="true" aria-labelledby="od-title" data-testid="outreach-drafts-panel">
      <div className="vc-backdrop vs-backdrop" onClick={onClose} />
      <section className="vs-panel vg-panel od-panel">
        <header className="vs-topbar">
          <h1 id="od-title" className="vg-title">Outreach drafts</h1>
          <button type="button" className="vs-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <main className="vg-body od-body">
          <p className="vg-lede od-lede">
            Drafts you have built for communities you have not contacted yet. Each preview link
            works for 30 days. Discarding a draft ends its link and closes its Verse.
          </p>
          {error ? <div className="vs-error vg-error" role="alert">{error} <button type="button" className="od-btn" onClick={load}>Retry</button></div> : null}
          {drafts === null ? (
            <p className="od-empty">Loading drafts…</p>
          ) : drafts.length === 0 ? (
            <p className="od-empty">No outreach drafts yet. Build one from Create a Verse.</p>
          ) : (
            <ul className="od-list">
              {drafts.map((draft) => <DraftRow key={draft.id} draft={draft} onDiscarded={onDiscarded} />)}
            </ul>
          )}
        </main>
      </section>
    </div>
  );
  return mount ? createPortal(panel, mount) : panel;
}
