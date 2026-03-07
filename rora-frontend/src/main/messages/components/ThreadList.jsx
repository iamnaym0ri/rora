import { Loader2, Plus, RefreshCcw } from "lucide-react";
import { formatShortDate } from "../../utils/verseVisuals.js";
import { threadAvatar, userLabel } from "../lib/messageNormalize.js";

export default function ThreadList({
  loadingThreads,
  threads = [],
  viewerDisplayName = "Your",
  selectedThreadId,
  onSelectThread,
  contactQuery,
  onChangeContactQuery,
  contacts = [],
  onStartDm,
  startingDmId,
  onRefresh,
  groupDraftOpen,
  onToggleGroupDraft,
  groupTitle,
  onChangeGroupTitle,
  groupMembers = [],
  onToggleGroupMember,
  onCreateGroup,
  creatingGroup,
}) {
  const titleOwner = String(viewerDisplayName || "").trim() || "Your";
  const dmTitle = `${titleOwner}'s DM's`;

  return (
    <>
      <div className="main-messages-header-stack">
        <h2 className="main-dm-title">{dmTitle}</h2>
        <div className="main-messages-toolbar">
          <input
            value={contactQuery}
            onChange={(e) => onChangeContactQuery?.(e.target.value)}
            placeholder="Search contacts"
          />
          <button
            type="button"
            className="main-icon-btn"
            onClick={onRefresh}
            aria-label="Refresh DM threads"
            title="Refresh DM threads"
          >
            <RefreshCcw size={14} />
          </button>
          <button
            type="button"
            className="main-icon-btn"
            onClick={onToggleGroupDraft}
            aria-label={groupDraftOpen ? "Close group creation form" : "Create new group chat"}
            aria-pressed={groupDraftOpen}
            aria-expanded={groupDraftOpen}
            aria-controls="main-group-draft-panel"
            title={groupDraftOpen ? "Close group creation form" : "Create new group chat"}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {String(contactQuery || "").trim().length > 0 ? (
        <div className="main-contact-grid main-contact-grid-inline">
          {(contacts || []).slice(0, 8).map((contact) => (
            <button
              key={contact.id}
              type="button"
              className="main-contact-chip"
              onClick={() => onStartDm?.(contact)}
              disabled={startingDmId === contact.id}
            >
              {startingDmId === contact.id ? "Starting..." : `@${contact.username || contact.name}`}
            </button>
          ))}
        </div>
      ) : null}

      <div
        id="main-group-draft-panel"
        className={`main-group-draft${groupDraftOpen ? " is-open" : ""}`}
        aria-hidden={!groupDraftOpen}
      >
        <input
          value={groupTitle}
          onChange={(e) => onChangeGroupTitle?.(e.target.value)}
          placeholder="Group title"
          disabled={!groupDraftOpen}
        />
        <p>Select at least 2 members:</p>
        <div className="main-group-grid">
          {(contacts || []).slice(0, 18).map((contact) => (
            <button
              key={`grp-${contact.id}`}
              type="button"
              className={`main-contact-chip${groupMembers.includes(contact.id) ? " is-on" : ""}`}
              onClick={() => onToggleGroupMember?.(contact.id)}
              disabled={!groupDraftOpen}
            >
              @{contact.username || contact.name}
            </button>
          ))}
        </div>
        <button type="button" onClick={onCreateGroup} disabled={!groupDraftOpen || creatingGroup}>
          {creatingGroup ? "Creating..." : "Create Group"}
        </button>
      </div>

      <div className="main-thread-list">
        {loadingThreads ? (
          <div className="main-empty-state">
            <Loader2 size={14} className="spin" />
            <p>Loading threads...</p>
          </div>
        ) : threads.length === 0 ? (
          <div className="main-empty-state">
            <p>No conversations yet.</p>
          </div>
        ) : (
          threads.map((thread) => {
            const avatar = threadAvatar(thread);
            const name = thread.title || userLabel(thread.counterpart);
            const selected = String(selectedThreadId) === String(thread.id);
            return (
              <button
                key={thread.id}
                type="button"
                className={`main-thread-row${selected ? " is-selected" : ""}`}
                onClick={() => onSelectThread?.(thread.id)}
              >
                <div className="main-thread-row-body">
                  {avatar ? (
                    <img src={avatar} alt={name} className="main-thread-avatar" />
                  ) : (
                    <span className="main-thread-avatar is-fallback">{String(name || "U").charAt(0).toUpperCase()}</span>
                  )}
                  <div className="main-thread-row-copy">
                    <div className="main-thread-row-top">
                      <span>{name}</span>
                      {thread.unreadCount > 0 ? <small>{thread.unreadCount}</small> : null}
                    </div>
                    <p>{thread.lastMessage?.body === "[attachment]" ? "Attachment sent" : (thread.lastMessage?.body || "No messages yet")}</p>
                    <time>{formatShortDate(thread.lastMessage?.createdAt || thread.updatedAt)}</time>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </>
  );
}
