import { useEffect, useState } from "react";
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

  useEffect(() => {
    setAuthorDrafts(Object.fromEntries(
      ownedRows.map((row) => [String(row.verseId), row.authorDescription || ""])
    ));
  }, [ownedRows]);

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
              restored from the list below at any time.
            </p>
          </div>

          {ownedRows.length === 0 ? (
            <div className="main-verse-settings-state">
              <p>You do not own any active Verses yet.</p>
            </div>
          ) : (
            <div className="main-verse-settings-joined-table">
              {ownedRows.map((row) => {
                const busy = Number(busyVerseId) === row.verseId;
                const confirming = Number(confirmingVerseId) === row.verseId;
                return (
                  <div key={`owned-verse-${row.verseId}`} className="main-verse-settings-joined-row">
                    <div className="main-verse-settings-joined-copy">
                      <p>{row.name}</p>
                      <small>{row.slug}</small>
                    </div>
                    <div className="main-verse-settings-joined-meta">
                      {row.visibility ? (
                        <span className="main-verse-settings-chip">{row.visibility.replace(/_/g, " ")}</span>
                      ) : null}
                    </div>
                    <div className="main-verse-settings-joined-actions">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            className="main-verse-settings-inline-btn is-danger"
                            disabled={busy}
                            onClick={() => onConfirmArchive?.(row)}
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
                          onClick={() => onRequestArchive?.(row)}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                    <div className="main-verse-settings-author-editor">
                      <label htmlFor={`verse-author-description-${row.verseId}`}>
                        <span>Author description</span>
                        <textarea
                          id={`verse-author-description-${row.verseId}`}
                          value={authorDrafts[String(row.verseId)] ?? ""}
                          maxLength={280}
                          rows={2}
                          disabled={busy}
                          placeholder="Optional note shown beneath this Verse's description"
                          onChange={(event) => setAuthorDrafts((prev) => ({
                            ...prev,
                            [String(row.verseId)]: event.target.value,
                          }))}
                        />
                      </label>
                      <button
                        type="button"
                        className="main-verse-settings-inline-btn"
                        disabled={busy || (authorDrafts[String(row.verseId)] ?? "").trim() === (row.authorDescription || "")}
                        onClick={() => onSaveAuthorDescription?.(
                          row,
                          (authorDrafts[String(row.verseId)] ?? "").trim()
                        )}
                      >
                        {busy ? "Saving..." : "Save author note"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="main-verse-settings-note">
            <p>Archived</p>
          </div>

          {archivedRows.length === 0 ? (
            <div className="main-verse-settings-state">
              <p>Nothing archived.</p>
            </div>
          ) : (
            <div className="main-verse-settings-joined-table">
              {archivedRows.map((row) => {
                const busy = Number(busyVerseId) === row.verseId;
                return (
                  <div key={`archived-verse-${row.verseId}`} className="main-verse-settings-joined-row">
                    <div className="main-verse-settings-joined-copy">
                      <p>{row.name}</p>
                      <small>{row.slug}</small>
                    </div>
                    <div className="main-verse-settings-joined-meta">
                      <span className="main-verse-settings-chip">Archived</span>
                    </div>
                    <div className="main-verse-settings-joined-actions">
                      <button
                        type="button"
                        className="main-verse-settings-inline-btn"
                        disabled={busy}
                        onClick={() => onRestore?.(row)}
                      >
                        {busy ? "Restoring..." : "Restore"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </VerseSettingsSectionCard>
  );
}
