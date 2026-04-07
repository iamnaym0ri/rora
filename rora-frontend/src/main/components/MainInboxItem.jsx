import {
  Bell,
  Check,
  Heart,
  LibraryBig,
  MessageCircle,
  UserRoundCheck,
  UserRoundPlus,
  UserRoundX,
  X,
} from "lucide-react";
import {
  getInboxBodyPreview,
  getInboxBucketLabel,
  normalizeInboxActionPayload,
  getInboxActorInitial,
  getInboxActorName,
  getInboxEventMeta,
  isActionableStatus,
  isUnreadLikeStatus,
} from "../inbox/inboxEventRegistry.js";
import { formatInboxRelativeTime } from "../inbox/inboxTime.js";

const ICON_MAP = {
  Bell,
  Check,
  Heart,
  LibraryBig,
  MessageCircle,
  UserRoundCheck,
  UserRoundPlus,
  UserRoundX,
};

export default function MainInboxItem({
  event,
  pending = false,
  selectMode = false,
  selected = false,
  onToggleSelect,
  onOpen,
  onMarkRead,
  onDismiss,
  onAction,
}) {
  const meta = getInboxEventMeta(event?.event_type);
  const Icon = ICON_MAP[meta.icon] || Bell;
  const unread = isUnreadLikeStatus(event?.status);
  const actionable = isActionableStatus(event?.status) && meta.actionable;
  const messageText = String(event?.message || "").trim();
  const resolvedText = String(event?.resolved_message || "").trim();
  const showResolved = resolvedText && resolvedText !== messageText;
  const bodyPreview = getInboxBodyPreview(event);
  const bucketLabel = getInboxBucketLabel(event?.bucket);
  const sourceDomain = String(event?.source_domain || "main").trim().toUpperCase();
  const primaryText = resolvedText || messageText || "Activity update";
  const actorName = getInboxActorName(event);
  const actorInitial = getInboxActorInitial(event);
  const avatar = String(event?.actor_pfp || "").trim();
  const actionPayload = normalizeInboxActionPayload(event?.action_payload) || {};
  const isVerseInvite = String(event?.event_type || "").trim().toLowerCase() === "verse_invite_received";
  const inviteVerseName = String(actionPayload?.verseName || actionPayload?.verse_name || "").trim();
  const inviteTagline = String(actionPayload?.verseTagline || actionPayload?.verse_tagline || "").trim();
  const inviteExpiresAt = String(actionPayload?.expiresAt || actionPayload?.expires_at || "").trim();

  const handleOpen = () => {
    if (pending) return;
    if (selectMode) {
      onToggleSelect?.(event?.id);
      return;
    }
    onOpen?.(event);
  };

  return (
    <article
      className={`main-inbox-row${unread ? " is-unread" : ""}${actionable ? " is-actionable" : ""}${selectMode ? " is-select-mode" : ""}${selected ? " is-selected" : ""} bucket-${String(event?.bucket || "social").toLowerCase()}`}
      onClick={handleOpen}
      tabIndex={0}
      role="button"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleOpen();
        }
      }}
      aria-label={selectMode ? `${selected ? "Deselect" : "Select"} ${primaryText}` : primaryText}
    >
      {selectMode ? (
        <div className="main-inbox-row-checkWrap">
          <span className={`main-inbox-row-checkbox${selected ? " is-checked" : ""}`}>
            {selected ? <Check size={14} /> : null}
          </span>
        </div>
      ) : (
        <div className="main-inbox-row-avatarWrap">
          <span className="main-inbox-row-avatar">
            {avatar ? <img src={avatar} alt={actorName} /> : actorInitial}
          </span>
          <span className="main-inbox-row-icon">
            <Icon size={13} />
          </span>
        </div>
      )}

      <div className="main-inbox-row-body">
        <div className="main-inbox-row-head">
          <p>{primaryText}</p>
          <time>{formatInboxRelativeTime(event?.created_at)}</time>
        </div>

        {showResolved ? <p className="main-inbox-row-sub">{messageText}</p> : null}
        {isVerseInvite ? (
          <div className="main-inbox-verseInvite">
            <strong>{inviteVerseName || "Verse invite"}</strong>
            <span>{inviteTagline || "A domain invite is waiting for you in Rora."}</span>
            {inviteExpiresAt ? <em>Expires {new Date(inviteExpiresAt).toLocaleDateString()}</em> : null}
          </div>
        ) : null}
        {bodyPreview ? <p className="main-inbox-row-preview">{bodyPreview}</p> : null}

        <div className="main-inbox-row-meta">
          <span>{bucketLabel}</span>
          <span>{meta.label}</span>
          <span>{sourceDomain}</span>
          {unread ? <span className="main-inbox-unread-dot" aria-hidden="true" /> : null}
        </div>

        {!selectMode ? (
          <div className="main-inbox-row-actions">
            {actionable ? (
              <>
                <button
                  type="button"
                  className="main-inline-btn"
                  disabled={pending}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction?.(event, "accept");
                  }}
                >
                  {pending ? "..." : "Accept"}
                </button>
                <button
                  type="button"
                  className="main-inline-btn is-danger"
                  disabled={pending}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAction?.(event, "reject");
                  }}
                >
                  {pending ? "..." : "Reject"}
                </button>
              </>
            ) : null}

            {unread && !actionable ? (
              <button
                type="button"
                className="main-inline-btn"
                disabled={pending}
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkRead?.(event);
                }}
              >
                Mark read
              </button>
            ) : null}

            <button
              type="button"
              className="main-inbox-row-dismiss"
              aria-label="Dismiss notification"
              title="Dismiss"
              disabled={pending}
              onClick={(e) => {
                e.stopPropagation();
                onDismiss?.(event);
              }}
            >
              <X size={14} />
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
