import VerseSettingsSectionCard from "./VerseSettingsSectionCard.jsx";
import LoadingState from "../../../components/LoadingState.jsx";

function displayNameForBlock(block) {
  const username = String(block?.user?.username || "").trim();
  const name = String(block?.user?.name || "").trim();
  if (name && username) return `${name} (@${username})`;
  if (username) return `@${username}`;
  if (name) return name;
  return `User #${block?.blockedUserId || "?"}`;
}

export default function BlocksSection({
  sectionKey = "blocks",
  title = "Blocked Users",
  description = "Platform-level safety list for blocked users.",
  innerRef,
  loading = false,
  loadError = "",
  blocks = [],
  restricted = [],
  pendingUserId = "",
  query = "",
  searching = false,
  searchError = "",
  candidate = null,
  onQueryChange,
  onRetry,
  onBlock,
  onUnblock,
  onUnrestrict,
}) {
  return (
    <VerseSettingsSectionCard
      id={`verse-settings-${sectionKey}`}
      sectionKey={sectionKey}
      title={title}
      description={description}
      innerRef={innerRef}
    >
      <div className="main-verse-settings-blocks-search">
        <label htmlFor="main-verse-settings-blocks-query">Add block</label>
        <input
          id="main-verse-settings-blocks-query"
          type="text"
          value={query}
          onChange={(event) => {
            if (typeof onQueryChange === "function") onQueryChange(event.target.value);
          }}
          placeholder="Search username or user id"
        />
        {searching ? <p>Searching...</p> : null}
        {searchError ? <p className="is-error">{searchError}</p> : null}

        {candidate ? (
          <div className="main-verse-settings-block-candidate">
            <div>
              <p>{candidate.name || `@${candidate.username}`}</p>
              <small>@{candidate.username}</small>
            </div>
            <button
              type="button"
              className="main-verse-settings-inline-btn is-warning"
              disabled={pendingUserId === `block:${candidate.id}`}
              onClick={() => {
                if (typeof onBlock === "function") {
                  void onBlock(candidate);
                }
              }}
            >
              {pendingUserId === `block:${candidate.id}` ? "Blocking..." : "Block or restrict"}
            </button>
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="main-verse-settings-state">
          <LoadingState />
        </div>
      ) : loadError ? (
        <div className="main-verse-settings-state is-error">
          <p>{loadError}</p>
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
      ) : blocks.length === 0 ? (
        <div className="main-verse-settings-state">
          <p>No blocked users.</p>
        </div>
      ) : (
        <div className="main-verse-settings-block-list">
          {blocks.map((block) => {
            const targetId = Number(block?.blockedUserId);
            return (
              <div key={`block-${targetId}`} className="main-verse-settings-block-row">
                <div className="main-verse-settings-block-copy">
                  <p>{displayNameForBlock(block)}</p>
                  <small>ID: {targetId}</small>
                </div>
                <button
                  type="button"
                  className="main-verse-settings-inline-btn"
                  disabled={pendingUserId === `unblock:${targetId}`}
                  onClick={() => {
                    if (typeof onUnblock === "function") {
                      void onUnblock(targetId);
                    }
                  }}
                >
                  {pendingUserId === `unblock:${targetId}` ? "Unblocking..." : "Unblock"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {restricted.length > 0 ? (
        <>
          <p className="main-verse-settings-block-subhead">
            Restricted — their messages still arrive, silently. They are never told.
          </p>
          <div className="main-verse-settings-block-list">
            {restricted.map((row) => {
              const targetId = Number(row?.blockedUserId);
              return (
                <div key={`restrict-${targetId}`} className="main-verse-settings-block-row">
                  <div className="main-verse-settings-block-copy">
                    <p>{displayNameForBlock(row)}</p>
                    <small>ID: {targetId}</small>
                  </div>
                  <button
                    type="button"
                    className="main-verse-settings-inline-btn"
                    disabled={pendingUserId === `unblock:${targetId}`}
                    onClick={() => {
                      if (typeof onUnrestrict === "function") void onUnrestrict(targetId);
                    }}
                  >
                    {pendingUserId === `unblock:${targetId}` ? "Removing..." : "Un-restrict"}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </VerseSettingsSectionCard>
  );
}
