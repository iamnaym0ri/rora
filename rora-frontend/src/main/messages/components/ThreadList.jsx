import UnreadBadge from './UnreadBadge.jsx';
import { unreadNumber } from '../lib/unreadCounts.js';
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import { Plus, ShieldOff } from "lucide-react";
import { formatShortDate } from "../../utils/verseVisuals.js";
import { isImageMime, isImageUrl, messageMedia, threadAvatar, userLabel } from "../lib/messageNormalize.js";
import LoadingState from "../../../components/LoadingState.jsx";
import useMessageListPosition from "../hooks/useMessageListPosition.js";

function threadPreviewText(thread = {}) {
  const unreadCount = unreadNumber(thread?.unreadCount) ?? 0;
  if (unreadCount > 5) return "5+ new messages";
  if (unreadCount > 1) return `${unreadCount} new messages`;
  if (unreadCount === 1) return "1 new message";

  const lastMessage = thread?.lastMessage || {};
  const body = String(lastMessage?.body || "").trim();
  if (body && body !== "[attachment]") return body;

  const media = messageMedia(lastMessage);
  const hasImage = media.some((item) => isImageMime(item?.type) || isImageUrl(item?.url));
  if (body === "[attachment]" || media.length > 0) {
    return hasImage || media.length === 0 ? "sent a pic" : "sent a file";
  }

  return "No messages yet";
}

export default function ThreadList({
  accountId,
  visible = true,
  loadingThreads,
  threads = [],
  viewerDisplayName = "Your",
  selectedThreadId,
  onSelectThread,
  onOpenProfile,
  contactQuery,
  onChangeContactQuery,
  contacts = [],
  onStartDm,
  startingDmId,
  onCreateGroup,
}) {
  const titleOwner = String(viewerDisplayName || "").trim() || "Your";
  const dmTitle = `${titleOwner}'s DM's`;
  const listPosition = useMessageListPosition({ accountId, tab: 'dms', ready: !loadingThreads, visible });

  return (
    <>
      <div className="main-messages-header-stack">
        <h2 className="main-dm-title">{dmTitle}</h2>
        <div className="main-messages-toolbar">
          <input
            value={contactQuery}
            onChange={(e) => onChangeContactQuery?.(e.target.value)}
            placeholder="Search contacts"
            aria-label="Search contacts"
          />
          <button
            type="button"
            className="main-icon-btn"
            onClick={onCreateGroup}
            aria-label="Create a group chat"
            title="Create a group chat"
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

      <div className="main-thread-list" {...listPosition}>
        {loadingThreads ? (
          <div className="main-empty-state">
            <LoadingState />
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
              <div
                key={thread.id}
                data-message-list-id={thread.id}
                className={`main-thread-row${selected ? " is-selected" : ""}${thread.restricted ? " is-restricted" : ""}`}
                onClick={() => onSelectThread?.(thread.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectThread?.(thread.id);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <div className="main-thread-row-body">
                  {/* The name is right beside it: VoiceOver read it twice. */}
                  {avatar ? (
                    <ProtectedImage src={avatar} alt="" className="main-thread-avatar" />
                  ) : (
                    <span className="main-thread-avatar is-fallback" aria-hidden="true">{String(name || "U").charAt(0).toUpperCase()}</span>
                  )}
                  <div className="main-thread-row-copy">
                    <div className="main-thread-row-top">
                      {thread.kind !== "group" && thread?.counterpart ? (
                        <button
                          type="button"
                          className="main-thread-profile-link"
                          onClick={(event) => {
                            event.stopPropagation();
                            onOpenProfile?.(thread.counterpart);
                          }}
                          onKeyDown={(event) => event.stopPropagation()}
                        >
                          {name}
                        </button>
                      ) : (
                        <span>{name}</span>
                      )}
                      {thread.restricted ? (
                        <small className="main-thread-restricted" title="You restricted this person. Their messages arrive silently.">
                          <ShieldOff size={11} aria-hidden="true" /> Restricted
                        </small>
                      ) : thread.unreadCount > 0 ? (
                        <UnreadBadge count={thread.unreadCount} />
                      ) : null}
                    </div>
                    <p className={!thread.restricted && unreadNumber(thread.unreadCount) > 0 ? "is-unread" : undefined}>{threadPreviewText(thread)}</p>
                    <time>{formatShortDate(thread.lastMessage?.createdAt || thread.updatedAt)}</time>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
