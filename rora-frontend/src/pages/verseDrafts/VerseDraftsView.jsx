// Release 2.2.19e: the Drafts page inside Create Verse. Rows are separated by day like Verse posts in a profile; a
// tap opens the draft in the form. Deleting works like the Rora Main inbox: the bin in the header starts selection,
// then "Delete selected" removes the chosen drafts.
import { Fragment, useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";

import { draftContents, draftLabel, groupDraftsByDay } from "./verseDraftLogic.js";

function useDraftThumb(draft) {
  const image = draft?.images?.hero || draft?.images?.search || draft?.images?.background || null;
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!image?.data) { setUrl(""); return undefined; }
    let next = "";
    try { next = URL.createObjectURL(new Blob([image.data], { type: image.type || "" })); } catch { next = ""; }
    setUrl(next);
    return () => { if (next) URL.revokeObjectURL(next); };
  }, [image]);
  return url;
}

function DraftRow({ draft, time, isOpen, selectMode, selected, onOpen, onToggle }) {
  const thumb = useDraftThumb(draft);
  const label = draftLabel(draft);
  return (
    <li>
      <button
        type="button"
        className={`vg-draftRow${selectMode ? " is-select-mode" : ""}${selected ? " is-selected" : ""}`}
        aria-pressed={selectMode ? selected : undefined}
        aria-label={selectMode ? `${selected ? "Deselect" : "Select"} ${label}` : `Open draft ${label}`}
        onClick={() => (selectMode ? onToggle(draft.id) : onOpen(draft))}
      >
        {selectMode ? (
          <span className="vg-draftCheck" aria-hidden="true">
            <span className={`main-inbox-row-checkbox${selected ? " is-checked" : ""}`}><Check size={12} strokeWidth={3} /></span>
          </span>
        ) : null}
        <span className={`vg-draftThumb${thumb ? " has-image" : ""}`} aria-hidden="true"
          style={thumb ? { backgroundImage: `url(${thumb})` } : undefined}>
          {thumb ? null : <span className="vg-glyphBlocks"><i /><i /><i /><i /></span>}
        </span>
        <span className="vg-draftText">
          <span className="vg-draftTitle">{label}</span>
          <span className="vg-draftMeta">
            {isOpen ? <span className="vg-draftOpen">Open now. </span> : null}
            {draftContents(draft)}
          </span>
        </span>
        <time className="vg-draftTime" dateTime={new Date(Number(draft.updatedAt)).toISOString()}>{time}</time>
      </button>
    </li>
  );
}

export default function VerseDraftsView({
  drafts, failed = false, selectMode, selectedIds, onToggle, onSelectAll, onDeselectAll, onDeleteSelected, onOpen, onStartNew,
  openId = null,
}) {
  const groups = useMemo(() => groupDraftsByDay(drafts || []), [drafts]);
  const allSelected = Boolean(drafts?.length) && drafts.every((draft) => selectedIds.has(draft.id));

  if (failed) {
    return (
      <div className="vg-drafts is-empty">
        <p className="vg-draftsEmptyTitle">Drafts can&apos;t be opened on this device right now</p>
        <p className="vg-draftsEmptyNote">Your browser isn&apos;t letting Rora keep files here. Anything you type stays in the form while it is open.</p>
        <button type="button" className="vg-draftsStart" onClick={onStartNew}>Back to your Verse</button>
      </div>
    );
  }
  if (!drafts) return <div className="vg-drafts is-loading" aria-busy="true" />;
  if (!drafts.length) {
    return (
      <div className="vg-drafts is-empty">
        <span className="vg-draftsEmptyMark" aria-hidden="true"><span className="vg-glyphBlocks"><i /><i /><i /><i /></span></span>
        <p className="vg-draftsEmptyTitle">No drafts yet</p>
        <p className="vg-draftsEmptyNote">When you leave Create Verse partway through, what you have so far is kept here so you can pick it up later.</p>
        <button type="button" className="vg-draftsStart" onClick={onStartNew}>Start a Verse</button>
      </div>
    );
  }

  return (
    <div className="vg-drafts">
      {selectMode ? (
        <div className="main-inbox-select-bar vg-draftsSelectBar">
          <span className="main-inbox-select-count" role="status">{selectedIds.size} selected</span>
          <div className="main-inbox-select-actions">
            <button type="button" className="main-inline-btn" onClick={allSelected ? onDeselectAll : onSelectAll}>
              {allSelected ? "Deselect all" : "Select all"}
            </button>
            <button type="button" className="main-inline-btn is-danger" disabled={!selectedIds.size} onClick={onDeleteSelected}>
              Delete selected
            </button>
          </div>
        </div>
      ) : (
        <p className="vg-draftsLede">Saved on this device. Tap a draft to carry on where you left off.</p>
      )}
      {groups.map((group) => (
        <Fragment key={group.key}>
          <div className="vg-draftDay" role="separator" aria-label={group.label}><span>{group.label}</span></div>
          <ul className="vg-draftList">
            {group.drafts.map(({ draft, time }) => (
              <DraftRow
                key={draft.id}
                draft={draft}
                time={time}
                isOpen={draft.id === openId}
                selectMode={selectMode}
                selected={selectedIds.has(draft.id)}
                onOpen={onOpen}
                onToggle={onToggle}
              />
            ))}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}
