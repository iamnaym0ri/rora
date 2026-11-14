import { VerseCommentsSetting } from '../../engagement/VerseOwnerControls.jsx';
import { useEffect, useMemo, useState } from "react";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";

// Translation Layer V2 / A4 — the minimal owner entry point for the Verse
// lifecycle authority, placed where Verse settings already live rather than in a
// new surface. Archive is reversible and says so; restore is its only inverse.
//
// Confirmation is deliberately a two-step on the button itself rather than a
// modal: archiving loses nothing, and a modal would overstate the consequence.
// (`LeaveVerseModal` next door is a modal because leaving a Verse you joined is
// not reversible by you.)
//
// Release 2.2.19 (owner item 19): only a self-made Verse has an owner, so someone who owns none is told that here
// rather than shown an empty picker. The section's load state is the card's (VerseSettingsSectionCard); a failed
// refresh after Archive or Restore keeps the list and says so beside it.

const NO_OWNED_VERSES_COPY = "You don't own a Verse yet. Verses you create appear here. Predefined Verses, like Aesthetic, have no owner.";

export default function OwnedVerseLifecycleSection({
  sectionKey = "verse-lifecycle",
  title = "Your Verses",
  description = "Archive a Verse you own to take it out of circulation, or restore one you archived.",
  innerRef,
  loadState,
  refreshError = "",
  ownedRows = [],
  archivedRows = [],
  busyVerseId = null,
  confirmingVerseId = null,
  onRequestArchive,
  onCancelArchive,
  onConfirmArchive,
  onRestore,
  onSaveAuthorDescription,
  onRetry,
}) {
  const [authorDrafts, setAuthorDrafts] = useState({});
  const [selectedChoice, setSelectedChoice] = useState("");

  useEffect(() => {
    setAuthorDrafts(Object.fromEntries(
      ownedRows.map((row) => [String(row.verseId), row.authorDescription || ""])
    ));
  }, [ownedRows]);

  const choices = useMemo(() => [
    ...ownedRows.map((row) => ({ key: `active:${row.verseId}`, state: "active", row })),
    ...archivedRows.map((row) => ({ key: `archived:${row.verseId}`, state: "archived", row })),
  ], [archivedRows, ownedRows]);

  useEffect(() => {
    setSelectedChoice((current) => {
      if (choices.some((choice) => choice.key === current)) return current;
      const currentVerseId = Number(String(current).split(":")[1]);
      const sameVerse = Number.isFinite(currentVerseId)
        ? choices.find((choice) => choice.row.verseId === currentVerseId)
        : null;
      return sameVerse?.key || choices[0]?.key || "";
    });
  }, [choices]);

  const selected = useMemo(
    () => choices.find((choice) => choice.key === selectedChoice) || choices[0] || null,
    [choices, selectedChoice]
  );
  const selectedRow = selected?.row || null;
  const busy = !!selectedRow && Number(busyVerseId) === selectedRow.verseId;
  const confirming = selected?.state === "active"
    && !!selectedRow
    && Number(confirmingVerseId) === selectedRow.verseId;
  // Each Verse by its name; its address only tells apart two Verses that share a name.
  const sharedNames = useMemo(() => {
    const counts = new Map();
    for (const choice of choices) counts.set(choice.row.name, (counts.get(choice.row.name) || 0) + 1);
    return new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name));
  }, [choices]);
  const optionLabel = (row) => (sharedNames.has(row.name) && row.slug ? `${row.name} — ${row.slug}` : row.name);
  const selectedTags = selected?.state === "archived"
    ? ["Archived"]
    : selectedRow?.visibility
      ? [String(selectedRow.visibility).replace(/_/g, " ")]
      : [];

  return (
    <VerseSettingsSectionCard
      id={`verse-settings-${sectionKey}`}
      sectionKey={sectionKey}
      title={title}
      description={description}
      innerRef={innerRef}
      variant="panel"
      loadState={loadState}
      onRetry={onRetry}
    >
      {choices.length === 0 ? (
        <div className="main-verse-settings-state">
          <p>{NO_OWNED_VERSES_COPY}</p>
        </div>
      ) : (
        <>
          <div className="main-verse-settings-note">
            <p>
              Archiving keeps everything — works, members, settings and design.
              The Verse stops resolving, stops appearing anywhere, and can be
              restored from the selector below at any time.
            </p>
          </div>

          {refreshError ? (
            <p className="main-verse-settings-choice-error" role="alert">
              {refreshError}{" "}
              <button type="button" className="main-verse-settings-text-btn" onClick={() => onRetry?.()}>Retry</button>
            </p>
          ) : null}

          <div className="main-verse-settings-choice-workspace">
            <div className="main-verse-settings-choice-toolbar">
              <label className="main-verse-settings-choice-select" htmlFor="owned-verse-action-select">
                <span>Verse</span>
                <select
                  id="owned-verse-action-select"
                  className="main-verse-settings-select"
                  value={selected?.key || ""}
                  disabled={busy}
                  onChange={(event) => {
                    onCancelArchive?.();
                    setSelectedChoice(event.target.value);
                  }}
                >
                  {ownedRows.length > 0 ? (
                    <optgroup label="Active Verses">
                      {ownedRows.map((row) => (
                        <option key={`owned-choice-${row.verseId}`} value={`active:${row.verseId}`}>
                          {optionLabel(row)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {archivedRows.length > 0 ? (
                    <optgroup label="Archived Verses">
                      {archivedRows.map((row) => (
                        <option key={`archived-choice-${row.verseId}`} value={`archived:${row.verseId}`}>
                          {optionLabel(row)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
                {selectedTags.length > 0 ? (
                  <span className="main-verse-settings-choice-tags" aria-label="Selected Verse tags">
                    {selectedTags.map((tag) => <span key={tag} className="main-verse-settings-chip">{tag}</span>)}
                  </span>
                ) : null}
              </label>

              <div className="main-verse-settings-choice-actions">
                {selected?.state === "archived" ? (
                  <button
                    type="button"
                    className="main-verse-settings-inline-btn"
                    disabled={busy}
                    onClick={() => onRestore?.(selectedRow)}
                  >
                    {busy ? "Restoring..." : "Restore"}
                  </button>
                ) : confirming ? (
                  <>
                    <button
                      type="button"
                      className="main-verse-settings-inline-btn is-danger"
                      disabled={busy}
                      onClick={() => onConfirmArchive?.(selectedRow)}
                    >
                      {busy ? "Archiving..." : "Confirm archive"}
                    </button>
                    <button
                      type="button"
                      className="main-verse-settings-inline-btn"
                      disabled={busy}
                      onClick={() => onCancelArchive?.()}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="main-verse-settings-inline-btn"
                    disabled={busy}
                    onClick={() => onRequestArchive?.(selectedRow)}
                  >
                    Archive
                  </button>
                )}
              </div>
            </div>

            {selected?.state === "active" ? <VerseCommentsSetting verseId={selectedRow.verseId} /> : null}
            {selected?.state === "active" ? (
              <div className="main-verse-settings-author-editor">
                <label htmlFor={`verse-author-description-${selectedRow.verseId}`}>
                  <span>Author description</span>
                  <textarea
                    id={`verse-author-description-${selectedRow.verseId}`}
                    value={authorDrafts[String(selectedRow.verseId)] ?? ""}
                    maxLength={280}
                    rows={2}
                    disabled={busy}
                    placeholder="Optional note shown beneath this Verse's description"
                    onChange={(event) => setAuthorDrafts((prev) => ({
                      ...prev,
                      [String(selectedRow.verseId)]: event.target.value,
                    }))}
                  />
                </label>
                <button
                  type="button"
                  className="main-verse-settings-inline-btn"
                  disabled={busy || (authorDrafts[String(selectedRow.verseId)] ?? "").trim() === (selectedRow.authorDescription || "")}
                  onClick={() => onSaveAuthorDescription?.(
                    selectedRow,
                    (authorDrafts[String(selectedRow.verseId)] ?? "").trim()
                  )}
                >
                  {busy ? "Saving..." : "Save author note"}
                </button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </VerseSettingsSectionCard>
  );
}
