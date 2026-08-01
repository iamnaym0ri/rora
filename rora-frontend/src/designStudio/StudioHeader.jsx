// Variant Layer — Design Studio DS-R3 — header.
//
// Identity, context, the draft-status truth, history and close. The words
// "saved" and "applied" do not appear here or anywhere else in the Studio: a
// local preview is all DS-R3 has, and the chip says exactly that.

import { DRAFT_LABELS } from "./state/designStudioDraftStore.js";

export function draftStatusText({ labelState, presetLabel, issueCount, compact = false }) {
  const base = labelState === DRAFT_LABELS.CLEAN
    ? "RECIPE DEFAULT"
    : labelState === DRAFT_LABELS.CUSTOM
      ? "CUSTOM"
      : presetLabel.toUpperCase();
  if (issueCount > 0) {
    return `${base} · ${issueCount} CHECK${issueCount > 1 ? "S" : ""} FAILING`;
  }
  if (labelState === DRAFT_LABELS.PRESET_MODIFIED) return `${base} · MODIFIED`;
  if (labelState === DRAFT_LABELS.CLEAN) return base;
  return compact ? base : `${base} · LOCAL PREVIEW`;
}

export function StudioHeader({
  verseName,
  recipeLabel,
  labelState,
  presetLabel,
  issueCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  compare,
  onToggleCompare,
  onClose,
  showMenu = false,
  onToggleMenu,
  compact = false,
  headingId,
}) {
  const dirty = labelState !== DRAFT_LABELS.CLEAN;
  const status = draftStatusText({ labelState, presetLabel, issueCount, compact });
  const statusClass = issueCount > 0 ? " bad" : dirty ? " dirty" : "";
  return (
    <header className="st-head">
      {showMenu && (
        <button type="button" className="st-hbtn" onClick={onToggleMenu} aria-label="Open design map">
          ☰
        </button>
      )}
      <span className="st-glyph" aria-hidden="true">◧</span>
      <span className="st-idt">
        <h1 id={headingId}>Design Studio</h1>
        <span>{verseName.toUpperCase()} · {recipeLabel.toUpperCase()}</span>
      </span>
      <span className={`st-status${statusClass}`} aria-live="polite">
        <span className="dt" aria-hidden="true" />
        <span>{status}</span>
      </span>
      <span className="st-hsp" />
      <button
        type="button"
        className="st-hbtn"
        disabled={!canUndo}
        onClick={onUndo}
        aria-label="Undo last change"
      >
        ↶<span className="hlbl"> UNDO</span>
      </button>
      <button
        type="button"
        className="st-hbtn"
        disabled={!canRedo}
        onClick={onRedo}
        aria-label="Redo last undone change"
      >
        ↷<span className="hlbl"> REDO</span>
      </button>
      <button
        type="button"
        className={`st-hbtn${compare ? " on" : ""}`}
        onClick={onToggleCompare}
        aria-pressed={compare}
        aria-label="Compare recipe base and your preview"
      >
        ⇄<span className="hlbl"> COMPARE</span>
      </button>
      <button type="button" className="st-close" onClick={onClose} aria-label="Close Design Studio">
        ✕
      </button>
    </header>
  );
}
