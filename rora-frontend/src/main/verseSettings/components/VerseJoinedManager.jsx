import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";
import LoadingState from "../../../components/LoadingState.jsx";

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
}) {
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
            <div key={`joined-manager-${row.verseKey}`} className="main-verse-settings-joined-row">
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
                  disabled={leavingKey === row.verseKey}
                  onClick={() => {
                    if (typeof onLeave === "function") onLeave(row);
                  }}
                >
                  {leavingKey === row.verseKey ? "Leaving..." : "Leave"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </VerseSettingsSectionCard>
  );
}
