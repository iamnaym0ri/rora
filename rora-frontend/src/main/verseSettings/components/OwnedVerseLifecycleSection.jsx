import { VerseCommentsSetting } from '../../engagement/VerseOwnerControls.jsx';
import { useEffect, useMemo, useState } from "react";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";
import LoadingState from "../../../components/LoadingState.jsx";

// Translation Layer V2 / A4 — the minimal owner entry point for the Verse
// lifecycle authority, placed where Verse settings already live rather than in a
// new surface. Archive is reversible and says so; restore is its only inverse.
//
// Confirmation is deliberately a two-step on the button itself rather than a
// modal: archiving loses nothing, and a modal would overstate the consequence.
// (`LeaveVerseModal` next door is a modal because leaving a Verse you joined is
// not reversible by you.)

export default function OwnedVerseLifecycleSection({
  sectionKey = "verse-lifecycle",
  title = "Your Verses",
  description = "Archive a Verse you own to take it out of circulation, or restore one you archived.",
  innerRef,
  loading = false,
  error = "",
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
    >
      {loading ? (
        <div className="main-verse-settings-state">
          <LoadingState />
        </div>
      ) : error ? (
        <div className="main-verse-settings-state is-error">
          <p>{error}</p>
          <button type="button" className="main-verse-settings-inline-btn" onClick={() => onRetry?.()}>
            Retry
          </button>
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

          {choices.length === 0 ? (
            <div className="main-verse-settings-state">
              <p>You do not own any Verses yet.</p>
            </div>
          ) : (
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
                            {row.name}{row.slug ? ` — ${row.slug}` : ""}
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                    {archivedRows.length > 0 ? (
                      <optgroup label="Archived Verses">
                        {archivedRows.map((row) => (
                          <option key={`archived-choice-${row.verseId}`} value={`archived:${row.verseId}`}>
                            {row.name}{row.slug ? ` — ${row.slug}` : ""}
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
          )}
        </>
      )}
    </VerseSettingsSectionCard>
  );
}
