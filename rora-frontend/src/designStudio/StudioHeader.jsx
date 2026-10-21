// Variant Layer — Design Studio — header.
//
// Identity, the draft-status truth, history, compare and close. On a flow plate
// the header keeps only ☰ · mark · status · ✕, and history/compare move into the
// context row — so Close is never the control that gets crowded out.

import { DRAFT_LABELS } from "./state/designStudioDraftStore.js";

export function draftStatusText({ labelState, presetLabel, issueCount }) {
  const base = labelState === DRAFT_LABELS.CLEAN
    ? "Recipe default"
    : labelState === DRAFT_LABELS.CUSTOM
      ? "Custom"
      : labelState === DRAFT_LABELS.PRESET_MODIFIED
        ? `${presetLabel} · modified`
        : presetLabel;
  if (issueCount > 0) {
    return `${base} · ${issueCount} design ${issueCount === 1 ? "issue" : "issues"}`;
  }
  return base;
}

function Icon({ d, size = 15 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export const STUDIO_ICONS = Object.freeze({
  undo: "M3 8h7a3 3 0 010 6H7M3 8l3-3M3 8l3 3",
  redo: "M13 8H6a3 3 0 000 6h3M13 8l-3-3M13 8l-3 3",
  compare: "M2 5h12M2 11h12M6 2L3 5l3 3M10 8l3 3-3 3",
  close: "M4 4l8 8M12 4l-8 8",
  menu: "M2.5 4h11M2.5 8h11M2.5 12h11",
});

/**
 * Undo · redo · compare. One component, rendered by the header on roomy plates
 * and by the context row on flow plates, so the capability never disappears.
 */
export function StudioHistoryControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  compare,
  onToggleCompare,
}) {
  return (
    <>
      <button
        type="button"
        className="dsx-ico"
        disabled={!canUndo}
        onClick={onUndo}
        aria-label="Undo last change"
      >
        <Icon d={STUDIO_ICONS.undo} />
      </button>
      <button
        type="button"
        className="dsx-ico"
        disabled={!canRedo}
        onClick={onRedo}
        aria-label="Redo last undone change"
      >
        <Icon d={STUDIO_ICONS.redo} />
      </button>
      <button
        type="button"
        className="dsx-ico"
        aria-pressed={compare}
        onClick={onToggleCompare}
        aria-label="Compare the recipe base and your preview"
      >
        <Icon d={STUDIO_ICONS.compare} />
      </button>
    </>
  );
}

export function StudioHeader({
  verseName,
  recipeLabel,
  labelState,
  presetLabel,
  issueCount,
  onClose,
  mode = null,
  onOpenMap = null,
  sheetOpen = false,
  history = null,
  headingId,
}) {
  const flow = mode === "flow";
  const dirty = labelState !== DRAFT_LABELS.CLEAN;
  const status = draftStatusText({ labelState, presetLabel, issueCount });
  const tone = issueCount > 0 ? " bad" : dirty ? " dirty" : "";
  return (
    <header className="dsx-head" data-landmark="banner">
      {onOpenMap && (
        <button
          type="button"
          className="dsx-ico"
          onClick={onOpenMap}
          aria-expanded={sheetOpen}
          aria-label="Open design map"
        >
          <Icon d={STUDIO_ICONS.menu} />
        </button>
      )}
      <span className="dsx-mark" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
          <rect x="2" y="2.8" width="12" height="10.4" rx="1.6" />
          <path d="M6.6 2.8v10.4" />
        </svg>
      </span>
      {flow ? (
        <><h1 id={headingId} className="dsx-sr">Design Studio</h1><span className="dsx-verse-name">{verseName}</span></>
      ) : (
        // Identity reads as identity: the title carries the weight, the Verse
        // name is prose rather than a machine string, and the recipe is a chip
        // so the eye separates "which Verse" from "which recipe" without a
        // middot to parse.
        <span className="dsx-id">
          <h1 id={headingId}>Design Studio</h1>
          <span className="sub">
            <span className="vn" title={verseName}>{verseName}</span>
            <span className="rc">{recipeLabel}</span>
          </span>
        </span>
      )}
      <span
        className={`dsx-pill${tone}`}
        aria-live="polite"
        style={flow ? { flex: 1, minWidth: 0 } : undefined}
      >
        <span className="dot" aria-hidden="true" />
        <b>{status}</b>
      </span>
      <span className="dsx-hsp" />
      {history}
      <button
        type="button"
        className="dsx-ico close"
        onClick={onClose}
        aria-label="Close Design Studio"
      >
        <Icon d={STUDIO_ICONS.close} />
      </button>
    </header>
  );
}
