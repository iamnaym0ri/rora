import { useEffect, useMemo, useState } from "react";
import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";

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

// Release 2.2.19 (owner item 19): an owner can't leave their own Verse (POST /verses/leave answers 403
// VERSE_OWNER_CANNOT_LEAVE, and only after the wipe acknowledgement), so Leave is not offered on one. The joined list
// carries no owner flag yet, so ownership is read from the owned list (`ownedVerseIds`); a row flag is honoured if the
// server adds one. A predefined Verse (Aesthetic) has no owner and can always be left.
function ownsJoinedVerse(row, ownedVerseIds) {
  if (row?.isOwner === true || row?.isOwned === true) return true;
  if (row?.isPredefined === true) return false;
  const verseId = Number(row?.verseId || row?.verse_id);
  return Boolean(ownedVerseIds && Number.isInteger(verseId) && ownedVerseIds.has(verseId));
}

export default function VerseJoinedManager({
  sectionKey = "joined-manager",
  title = "Join Manager",
  description = "Choose a joined Verse, review its tags, and manage its available actions.",
  innerRef,
  loadState,
  onRetry,
  joinedRows = [],
  leavingKey = "",
  // null while the owned list is unknown (loading, or it failed): Leave waits for it rather than offering a 403.
  ownedVerseIds = null,
  ownedLoading = false,
  onOpenYourVerses,
  onLeave,
  backer = null,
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
  // Backer badges only exist for a backer (useBackerBadges is never started otherwise).
  const badgeRows = backer?.enabled ? backer.rows : null;
  const selectedBackerRow = useMemo(() => {
    if (!selectedRow || !badgeRows) return null;
    const subaccountId = Number(selectedRow.subaccountId || selectedRow.subaccount_id);
    const verseId = Number(selectedRow.verseId || selectedRow.verse_id);
    return badgeRows.find((row) => (
      (Number.isFinite(subaccountId) && subaccountId > 0 && Number(row.id) === subaccountId)
      || (Number.isFinite(verseId) && verseId > 0 && Number(row.verseId) === verseId)
    )) || null;
  }, [badgeRows, selectedRow]);
  const owned = ownsJoinedVerse(selectedRow, ownedVerseIds);
  const ownershipKnown = selectedRow?.isPredefined === true || ownedVerseIds !== null || owned;
  const selectedTags = selectedRow ? [
    owned ? "Yours" : null,
    selectedRow.isDefault ? "Default" : null,
    selectedRow.isPinned ? "Pinned" : null,
    selectedRow.isFavourite ? "Favourite" : null,
    selectedBackerRow?.isBacker
      ? selectedBackerRow.showBackerBadge ? "Backer badge visible" : "Backer badge hidden"
      : null,
  ].filter(Boolean) : [];
  const leaving = !!selectedRow && leavingKey === rowBusyKey(selectedRow);
  const savingBadge = Boolean(backer?.saving);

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
      {joinedRows.length === 0 ? (
        <div className="main-verse-settings-state">
          <p>You haven&apos;t joined a Verse yet. Verses you join appear here, ready to manage or leave.</p>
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
                disabled={leaving || savingBadge}
                onChange={(event) => setSelectedChoice(event.target.value)}
              >
                {joinedRows.map((row) => (
                  <option key={`joined-choice-${rowChoiceKey(row)}`} value={rowChoiceKey(row)}>
                    {row.label}
                  </option>
                ))}
              </select>
              {selectedTags.length > 0 ? (
                <span className="main-verse-settings-choice-tags" aria-label="Selected Verse tags">
                  {selectedTags.map((tag) => <span key={tag} className="main-verse-settings-chip">{tag}</span>)}
                </span>
              ) : null}
            </label>

            {(backer?.enabled && backer.loading) || selectedBackerRow?.isBacker || !owned ? (
              <div className="main-verse-settings-choice-actions">
                {backer?.enabled && backer.loading ? (
                  <span className="main-verse-settings-choice-action-status" role="status">Loading badge…</span>
                ) : null}
                {selectedBackerRow?.isBacker ? (
                  <button
                    type="button"
                    className={`main-backer-badge-setting__toggle${selectedBackerRow.showBackerBadge ? " is-on" : ""}`}
                    onClick={() => backer.toggle(selectedBackerRow)}
                    disabled={savingBadge || leaving}
                    aria-pressed={selectedBackerRow.showBackerBadge}
                    aria-label={`Show Backer Badge in ${selectedRow.label}`}
                  >
                    <span className="main-backer-badge-setting__track" aria-hidden="true">
                      <span className="main-backer-badge-setting__thumb" />
                    </span>
                    <span>{savingBadge ? "Saving..." : selectedBackerRow.showBackerBadge ? "Badge on" : "Badge off"}</span>
                  </button>
                ) : null}
                {owned ? null : (
                  <button
                    type="button"
                    className="main-verse-settings-inline-btn is-danger"
                    disabled={leaving || savingBadge || (!ownershipKnown && ownedLoading)}
                    onClick={() => onLeave?.(selectedRow)}
                  >
                    {leaving ? "Leaving..." : "Leave"}
                  </button>
                )}
              </div>
            ) : null}
          </div>
          {owned ? (
            <div className="main-verse-settings-owner-note">
              <p>You own this Verse, so you can&apos;t leave it. To take it out of circulation, archive it in Your Verses.</p>
              {onOpenYourVerses ? (
                <button type="button" className="main-verse-settings-inline-btn" onClick={onOpenYourVerses}>
                  Open Your Verses
                </button>
              ) : null}
            </div>
          ) : null}
          {backer?.enabled && backer.error ? (
            <p className="main-verse-settings-choice-error" role="alert">
              {backer.error}{" "}
              <button type="button" className="main-verse-settings-text-btn" onClick={() => { void backer.reload(); }}>Retry</button>
            </p>
          ) : null}
        </div>
      )}
    </VerseSettingsSectionCard>
  );
}
