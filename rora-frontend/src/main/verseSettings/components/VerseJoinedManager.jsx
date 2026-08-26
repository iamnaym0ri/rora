import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { UsernameWithBadge } from "../../../components/BackerBadge.jsx";

// Every self-verse of one archetype shares a versetype, so comparing on
// `verseKey` marked all of a user's sibling Verses busy at once. Must match the
// key `useJoinedVerseList.leaveVerse` sets.
function rowBusyKey(row) {
  const verseId = Number(row?.verseId || row?.verse_id);
  return Number.isInteger(verseId) && verseId > 0 ? `id:${verseId}` : row?.verseKey;
}

export default function VerseJoinedManager({
  sectionKey = "joined-manager",
  title = "Joined Verses",
  description = "Manage joined verses and leave flow.",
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
  selectedBackerRow = null,
  savingBackerBadge = false,
  onSelectBackerRow,
  onToggleBackerBadge,
}) {
  return (
    <VerseSettingsSectionCard
      id={`verse-settings-${sectionKey}`}
      sectionKey={sectionKey}
      title={title}
      description={description}
      innerRef={innerRef}
    >
      {showBackerBadgeManager ? (
        <div className="main-verse-settings-backer-manager">
          <div className="main-verse-settings-backer-copy">
            <p>Backer badge visibility</p>
            <span>Main Rora keeps the badge permanently. Use this control to show or hide it on each joined verse subaccount.</span>
          </div>

          {backerBadgeLoading ? (
            <div className="main-verse-settings-state">
              <LoadingState compact />
            </div>
          ) : backerBadgeError ? (
            <div className="main-verse-settings-state is-error">
              <p>{backerBadgeError}</p>
            </div>
          ) : selectedBackerRow ? (
            <>
              <div className="main-verse-settings-backer-controls">
                <div className="main-verse-settings-backer-select-wrap">
                  <label htmlFor="verse-settings-backer-select">Verse subaccount</label>
                  <select
                    id="verse-settings-backer-select"
                    className="main-verse-settings-select"
                    value={String(selectedBackerRow.id)}
                    onChange={(event) => {
                      if (typeof onSelectBackerRow === "function") onSelectBackerRow(event.target.value);
                    }}
                    disabled={savingBackerBadge}
                  >
                    {backerBadgeRows.map((row) => (
                      <option key={`backer-badge-row-${row.id}`} value={String(row.id)}>
                        {row.label} · @{row.username || "subaccount"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="main-verse-settings-backer-preview">
                  <div className="main-verse-settings-backer-preview-copy">
                    <p>{selectedBackerRow.label}</p>
                    <small>
                      <UsernameWithBadge
                        username={selectedBackerRow.username || "subaccount"}
                        badgeState={selectedBackerRow}
                        badgeSize={16}
                      />
                    </small>
                  </div>
                  <span className="main-verse-settings-chip">
                    {selectedBackerRow.showBackerBadge ? "Visible on profile" : "Hidden on profile"}
                  </span>
                </div>
              </div>

              <div className="main-backer-badge-setting main-backer-badge-setting--verse">
                <div className="main-backer-badge-setting__copy">
                  <p>Show Backer Badge</p>
                  <span>Append the supporter badge to this verse username.</span>
                </div>
                <button
                  type="button"
                  className={`main-backer-badge-setting__toggle${selectedBackerRow.showBackerBadge ? " is-on" : ""}`}
                  onClick={() => {
                    if (typeof onToggleBackerBadge === "function") onToggleBackerBadge();
                  }}
                  disabled={savingBackerBadge}
                  aria-pressed={selectedBackerRow.showBackerBadge}
                >
                  <span className="main-backer-badge-setting__track" aria-hidden="true">
                    <span className="main-backer-badge-setting__thumb" />
                  </span>
                  <span>{savingBackerBadge ? "Saving..." : selectedBackerRow.showBackerBadge ? "On" : "Off"}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="main-verse-settings-state">
              <p>Join a verse to manage backer badge visibility for its subaccount.</p>
            </div>
          )}
        </div>
      ) : null}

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
            onClick={() => {
              if (typeof onRetry === "function") onRetry();
            }}
          >
            Retry
          </button>
        </div>
      ) : joinedRows.length === 0 ? (
        <div className="main-verse-settings-state">
          <p>Join a verse to manage leave and overrides.</p>
        </div>
      ) : (
        <div className="main-verse-settings-joined-table">
          {joinedRows.map((row) => (
            <div key={`joined-manager-${row.verseId || row.subaccountId || row.verseKey}`} className="main-verse-settings-joined-row">
              <div className="main-verse-settings-joined-copy">
                <p>{row.label}</p>
                <small>{row.verseKey}</small>
              </div>

              <div className="main-verse-settings-joined-meta">
                {row.isDefault ? <span className="main-verse-settings-chip">Default</span> : null}
                {row.isPinned ? <span className="main-verse-settings-chip">Pinned</span> : null}
                {row.isFavourite ? <span className="main-verse-settings-chip">Favourite</span> : null}
              </div>

              <div className="main-verse-settings-joined-actions">
                <button
                  type="button"
                  className="main-verse-settings-inline-btn is-danger"
                  disabled={leavingKey === rowBusyKey(row)}
                  onClick={() => {
                    if (typeof onLeave === "function") onLeave(row);
                  }}
                >
                  {leavingKey === rowBusyKey(row) ? "Leaving..." : "Leave"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </VerseSettingsSectionCard>
  );
}
