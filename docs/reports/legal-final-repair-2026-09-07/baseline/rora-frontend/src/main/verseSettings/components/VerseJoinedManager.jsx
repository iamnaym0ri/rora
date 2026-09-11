import { useEffect, useMemo, useState } from "react";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";
import LoadingState from "../../../components/LoadingState.jsx";

// Every self-verse of one archetype shares a versetype, so comparing on
// `verseKey` marked all of a user's sibling Verses busy at once. Must match the
// key `useJoinedVerseList.leaveVerse` sets.
function rowBusyKey(row) {
  const verseId = Number(row?.verseId || row?.verse_id);
  return Number.isInteger(verseId) && verseId > 0 ? `id:${verseId}` : row?.verseKey;
}

function rowChoiceKey(row) {
  const verseId = Number(row?.verseId || row?.verse_id);
  if (Number.isInteger(verseId) && verseId > 0) return `id:${verseId}`;
  const subaccountId = Number(row?.subaccountId || row?.subaccount_id);
  if (Number.isInteger(subaccountId) && subaccountId > 0) return `subaccount:${subaccountId}`;
  return `key:${String(row?.verseKey || "")}`;
}

export default function VerseJoinedManager({
  sectionKey = "joined-manager",
  title = "Joined Verses",
  description = "Choose a joined Verse, review its tags, and manage its available actions.",
  innerRef,
  loading = false,
  error = "",
  joinedRows = [],
  leavingKey = "",
  onRetry,
  onLeave,
  showBackerBadgeManager = false,
  backerBadgeLoading = false,
  backerBadgeError = "",
  backerBadgeRows = [],
  savingBackerBadge = false,
  onToggleBackerBadge,
}) {
  const [selectedChoice, setSelectedChoice] = useState("");

  useEffect(() => {
    setSelectedChoice((current) => {
      if (joinedRows.some((row) => rowChoiceKey(row) === current)) return current;
      return joinedRows[0] ? rowChoiceKey(joinedRows[0]) : "";
    });
  }, [joinedRows]);

  const selectedRow = useMemo(
    () => joinedRows.find((row) => rowChoiceKey(row) === selectedChoice) || joinedRows[0] || null,
    [joinedRows, selectedChoice]
  );
  const selectedBackerRow = useMemo(() => {
    if (!selectedRow) return null;
    const subaccountId = Number(selectedRow.subaccountId || selectedRow.subaccount_id);
    const verseId = Number(selectedRow.verseId || selectedRow.verse_id);
    return backerBadgeRows.find((row) => (
      (Number.isFinite(subaccountId) && Number(row.id) === subaccountId)
      || (Number.isFinite(verseId) && Number(row.verseId || row.verse_id) === verseId)
    )) || null;
  }, [backerBadgeRows, selectedRow]);
  const selectedTags = selectedRow ? [
    selectedRow.isDefault ? "Default" : null,
    selectedRow.isPinned ? "Pinned" : null,
    selectedRow.isFavourite ? "Favourite" : null,
    showBackerBadgeManager && selectedBackerRow?.isBacker
      ? selectedBackerRow.showBackerBadge ? "Backer badge visible" : "Backer badge hidden"
      : null,
  ].filter(Boolean) : [];
  const leaving = !!selectedRow && leavingKey === rowBusyKey(selectedRow);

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
          <button
            type="button"
            className="main-verse-settings-inline-btn"
            onClick={() => onRetry?.()}
          >
            Retry
          </button>
        </div>
      ) : joinedRows.length === 0 ? (
        <div className="main-verse-settings-state">
          <p>Join a verse to manage leave and overrides.</p>
        </div>
      ) : (
        <div className="main-verse-settings-choice-workspace">
          <div className="main-verse-settings-choice-toolbar">
            <label className="main-verse-settings-choice-select" htmlFor="joined-verse-action-select">
              <span>Joined Verse</span>
              <select
                id="joined-verse-action-select"
                className="main-verse-settings-select"
                value={selectedRow ? rowChoiceKey(selectedRow) : ""}
                disabled={leaving || savingBackerBadge}
                onChange={(event) => setSelectedChoice(event.target.value)}
              >
                {joinedRows.map((row) => (
                  <option key={`joined-choice-${rowChoiceKey(row)}`} value={rowChoiceKey(row)}>
                    {row.label}{row.verseKey ? ` — ${row.verseKey}` : ""}
                  </option>
                ))}
              </select>
              {selectedTags.length > 0 ? (
                <span className="main-verse-settings-choice-tags" aria-label="Selected Verse tags">
                  {selectedTags.map((tag) => <span key={tag} className="main-verse-settings-chip">{tag}</span>)}
                </span>
              ) : null}
            </label>

            <div className="main-verse-settings-choice-actions">
              {showBackerBadgeManager && backerBadgeLoading ? (
                <span className="main-verse-settings-choice-action-status">Loading badge…</span>
              ) : null}
              {showBackerBadgeManager && selectedBackerRow?.isBacker ? (
                <button
                  type="button"
                  className={`main-backer-badge-setting__toggle${selectedBackerRow.showBackerBadge ? " is-on" : ""}`}
                  onClick={() => onToggleBackerBadge?.(selectedBackerRow)}
                  disabled={savingBackerBadge || leaving}
                  aria-pressed={selectedBackerRow.showBackerBadge}
                  aria-label={`Show Backer Badge in ${selectedRow.label}`}
                >
                  <span className="main-backer-badge-setting__track" aria-hidden="true">
                    <span className="main-backer-badge-setting__thumb" />
                  </span>
                  <span>{savingBackerBadge ? "Saving..." : selectedBackerRow.showBackerBadge ? "Badge on" : "Badge off"}</span>
                </button>
              ) : null}
              <button
                type="button"
                className="main-verse-settings-inline-btn is-danger"
                disabled={leaving || savingBackerBadge}
                onClick={() => onLeave?.(selectedRow)}
              >
                {leaving ? "Leaving..." : "Leave"}
              </button>
            </div>
          </div>
          {showBackerBadgeManager && backerBadgeError ? (
            <p className="main-verse-settings-choice-error">{backerBadgeError}</p>
          ) : null}
        </div>
      )}
    </VerseSettingsSectionCard>
  );
}
