import { useCallback, useId } from "react";
import toast from "react-hot-toast";
import LoadingState from "../../../components/LoadingState.jsx";
import ErrorToast from "../../../platform/ErrorToast.jsx";
import { useUserModeration } from "../../moderation/userModerationContext.js";
import { toastApiError } from "../../verseSettings/components/SettingsToastErrors.jsx";
import SettingsSectionCard from "./SettingsSectionCard.jsx";
import useBlockedUsers from "./useBlockedUsers.js";

// Release 2.2.19 (owner item 19): Blocked Users is a platform-level safety list, so it lives in Main Settings beside
// Privacy, not in Verse Settings. Each person shows their name and handle (long ones wrap); the internal account id
// is not shown. The lookup is an exact username, and says so.

function displayNameForBlock(block) {
  const username = String(block?.user?.username || "").trim();
  const name = String(block?.user?.name || "").trim();
  return { primary: name || (username ? `@${username}` : "Rora member"), secondary: name && username ? `@${username}` : "" };
}

function BlockRow({ row, pending, actionLabel, busyLabel, onAction }) {
  const targetId = Number(row?.blockedUserId);
  const { primary, secondary } = displayNameForBlock(row);
  return (
    <li className="main-settings-blocked-row">
      <div className="main-settings-blocked-copy">
        <p>{primary}</p>
        {secondary ? <small>{secondary}</small> : null}
      </div>
      <button
        type="button"
        className="main-settings-blocked-btn"
        disabled={pending === `unblock:${targetId}`}
        aria-label={`${actionLabel} ${primary}`}
        onClick={() => { void onAction(targetId); }}
      >
        {pending === `unblock:${targetId}` ? busyLabel : actionLabel}
      </button>
    </li>
  );
}

export default function SettingsBlockedUsers({ sectionKey = "blockedUsers", title = "Blocked Users", innerRef }) {
  const inputId = useId();
  const {
    loading,
    loadError,
    blocks,
    restricted,
    pendingUserId,
    query,
    setQuery,
    searching,
    searchError,
    notFound,
    candidate,
    removeBlock,
    reload,
  } = useBlockedUsers();
  const { openBlock } = useUserModeration();

  // Settings hands off to the ONE platform modal instead of blocking outright.
  // Someone reaching Settings to block a person is exactly who should be shown
  // that restrict exists, and what the two actually do.
  const handleAddBlock = useCallback(async (candidateUser) => {
    const result = await openBlock({
      id: candidateUser?.id ?? candidateUser,
      username: candidateUser?.username,
      name: candidateUser?.name,
    });
    if (result) {
      setQuery("");
      await reload();
    }
  }, [openBlock, reload, setQuery]);

  const handleRemove = useCallback(async (targetUserId, kind) => {
    try {
      const ok = await removeBlock(targetUserId, kind);
      if (ok) toast.success(kind === "restrict" ? "Restriction removed" : "User unblocked");
    } catch (error) {
      toastApiError(error, kind === "restrict" ? "Failed to remove the restriction." : "Failed to unblock user.");
    }
  }, [removeBlock]);

  return (
    <SettingsSectionCard
      id="settings-blocked-users"
      sectionKey={sectionKey}
      title={title}
      description="People you block or restrict, across all of Rora: Main, messages and every Verse."
      innerRef={innerRef}
    >
      <div className="main-settings-blocked-search">
        <label htmlFor={inputId}>Block or restrict someone</label>
        <input
          id={inputId}
          type="text"
          className="main-settings-text-input"
          value={query}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Exact username"
        />
        <p className="main-settings-blocked-hint">Type their exact username; partial names aren't searched.</p>
        {searching ? <p className="main-settings-blocked-hint" role="status">Looking them up…</p> : null}
        <ErrorToast message={searchError} id="settings-blocked-users-search-error" />
        {!searching && notFound && query.trim() ? (
          <p className="main-settings-blocked-hint" role="status">No one has that exact username.</p>
        ) : null}

        {candidate ? (
          <div className="main-settings-blocked-candidate">
            <div className="main-settings-blocked-copy">
              <p>{candidate.name || `@${candidate.username}`}</p>
              {candidate.name ? <small>@{candidate.username}</small> : null}
            </div>
            <button
              type="button"
              className="main-settings-blocked-btn is-warning"
              disabled={pendingUserId === `block:${candidate.id}`}
              onClick={() => { void handleAddBlock(candidate); }}
            >
              {pendingUserId === `block:${candidate.id}` ? "Blocking…" : "Block or restrict"}
            </button>
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="main-settings-blocked-state">
          <LoadingState />
        </div>
      ) : loadError ? (
        <div className="main-settings-blocked-state is-error" role="alert">
          <p>{loadError}</p>
          <button type="button" className="main-settings-blocked-btn" onClick={() => { void reload(); }}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <p className="main-settings-blocked-subhead">Blocked</p>
          {blocks.length === 0 ? (
            <div className="main-settings-blocked-state">
              <p>No blocked users.</p>
            </div>
          ) : (
            <ul className="main-settings-blocked-list">
              {blocks.map((block) => (
                <BlockRow
                  key={`block-${block?.blockedUserId}`}
                  row={block}
                  pending={pendingUserId}
                  actionLabel="Unblock"
                  busyLabel="Unblocking…"
                  onAction={(id) => handleRemove(id, "block")}
                />
              ))}
            </ul>
          )}

          {restricted.length > 0 ? (
            <>
              <p className="main-settings-blocked-subhead">
                Restricted — their messages still arrive, silently. They are never told.
              </p>
              <ul className="main-settings-blocked-list">
                {restricted.map((row) => (
                  <BlockRow
                    key={`restrict-${row?.blockedUserId}`}
                    row={row}
                    pending={pendingUserId}
                    actionLabel="Un-restrict"
                    busyLabel="Removing…"
                    onAction={(id) => handleRemove(id, "restrict")}
                  />
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </SettingsSectionCard>
  );
}
