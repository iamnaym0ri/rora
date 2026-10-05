import ProtectedImage from "../../components/media/ProtectedImage.jsx";
import {
  ArrowRightLeft,
  AtSign,
  Bell,
  Check,
  DoorClosed,
  DoorOpen,
  Heart,
  Trash2,
  LibraryBig,
  Megaphone,
  MessageCircle,
  Send,
  ShieldAlert,
  UserRoundCheck,
  UserRoundPlus,
  UserRoundX,
  UsersRound,
  X,
  Archive,
  ArchiveRestore,
} from "lucide-react";
import {
  getInboxBodyPreview,
  getInboxBucketLabel,
  normalizeInboxActionPayload,
  getInboxActorInitial,
  getInboxEventActions,
  getInboxEventMeta,
  isActionableStatus,
  isUnreadLikeStatus,
} from "../inbox/inboxEventRegistry.js";
import { conversationCopy, inboxActor, isConversationRow } from "../inbox/inboxRows.js";
import { formatInboxRelativeTime } from "../inbox/inboxTime.js";
import { DEFAULT_PFP_URL } from "../utils/profileDefaults.js";

const ICON_MAP = {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  AtSign,
  Trash2,
  Bell,
  Check,
  DoorClosed,
  DoorOpen,
  Heart,
  LibraryBig,
  Megaphone,
  MessageCircle,
  Send,
  ShieldAlert,
  UserRoundCheck,
  UserRoundPlus,
  UserRoundX,
  UsersRound,
};

export default function MainInboxItem({
  event,
  pending = false,
  dismissing = false,
  selectMode = false,
  selected = false,
  onToggleSelect,
  onOpen,
  onMarkRead,
  onDismiss,
  onAction,
  onOpenActor,
}) {
  const meta = getInboxEventMeta(event?.event_type);
  const Icon = ICON_MAP[meta.icon] || Bell;
  // One row per conversation, once the server groups direct messages
  // (inboxRows.js): its peer or its own name, and how many new messages.
  // Its unread is the conversation's, read by opening it, never by the inbox.
  const conversation = isConversationRow(event) ? event.conversation : null;
  const conversationLines = conversation ? conversationCopy(event) : null;
  const unread = conversation ? conversation.unreadCount > 0 : isUnreadLikeStatus(event?.status);
  // The action list comes from the registry, so a Verse invite offers
  // Accept/Decline and a join request offers Approve/Decline. Every actionable
  // row used to render the same hardcoded Accept/Reject.
  const eventActions = conversation ? [] : getInboxEventActions(event?.event_type);
  const actionable = !conversation && isActionableStatus(event?.status) && meta.actionable && eventActions.length > 0;
  const messageText = conversation ? "" : String(event?.message || "").trim();
  const resolvedText = conversation ? "" : String(event?.resolved_message || "").trim();
  const showResolved = resolvedText && resolvedText !== messageText;
  const rawBodyPreview = conversation ? "" : getInboxBodyPreview(event);
  const bucketLabel = getInboxBucketLabel(event?.bucket);
  const sourceDomain = String(event?.source_domain || "main").trim().toUpperCase();
  const primaryText = conversationLines?.title || resolvedText || messageText || "Activity update";
  // Who the row is from. A row that says nothing about its sender (a direct
  // message's notice, until the server sends the sender) claims no name; a
  // person without a picture gets the black default avatar (owner), Rora's
  // own notices keep their letter.
  const actor = inboxActor(event);
  const actorName = actor.name;
  const actorInitial = getInboxActorInitial(event);
  const avatar = actor.avatar || "";
  const actorUserId = Number(actor.userId || 0);
  const actorUsername = actor.username || "";
  const canOpenActor = (!conversation || conversation.kind === "dm")
    && ((Number.isFinite(actorUserId) && actorUserId > 0) || !!actorUsername);
  const avatarContent = avatar
    ? <ProtectedImage src={avatar} alt={actorName || ""} />
    : actor.group
      ? <UsersRound size={16} aria-hidden="true" />
      : actor.account
        ? <img src={DEFAULT_PFP_URL} alt="" />
        : actorInitial;
  const rowLabel = conversationLines ? `${conversationLines.title}, ${conversationLines.detail}` : primaryText;
  const actionPayload = normalizeInboxActionPayload(event?.action_payload) || {};
  const eventType = String(event?.event_type || "").trim().toLowerCase();
  const isVerseInvite = eventType === "verse_invite_received";
  const isJoinRequest = eventType === "verse_join_requested";
  const inviteVerseName = String(actionPayload?.verseName || actionPayload?.verse_name || "").trim();
  const inviteTagline = String(actionPayload?.verseTagline || actionPayload?.verse_tagline || "").trim();
  const inviteExpiresAt = String(actionPayload?.expiresAt || actionPayload?.expires_at || "").trim();
  const joinRequestNote = String(actionPayload?.requestMessage || "").trim();
  // A join request carries its note in BOTH `action_payload.requestMessage`
  // and `body_preview`, so rendering the dedicated block and the generic
  // preview line printed the same sentence twice in one card. The card block
  // wins; the generic line is suppressed only when it would be a duplicate.
  const bodyPreview = rawBodyPreview && rawBodyPreview === joinRequestNote ? "" : rawBodyPreview;
  const interactionPending = pending || dismissing;

  const handleOpen = () => {
    if (interactionPending) return;
    if (selectMode) {
      onToggleSelect?.(event?.id);
      return;
    }
    onOpen?.(event);
  };

  return (
    <article
      className={`main-inbox-row${unread ? " is-unread" : ""}${actionable ? " is-actionable" : ""}${selectMode ? " is-select-mode" : ""}${selected ? " is-selected" : ""}${dismissing ? " is-dismissing" : ""} bucket-${String(event?.bucket || "social").toLowerCase()}`}
      onClick={handleOpen}
      tabIndex={dismissing ? -1 : 0}
      role="button"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleOpen();
        }
      }}
      aria-label={selectMode ? `${selected ? "Deselect" : "Select"} ${rowLabel}` : rowLabel}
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
            {avatarContent}
          </span>
          <span className="main-inbox-row-icon">
            <Icon size={9} />
          </span>
        </div>
      )}

      <div className="main-inbox-row-body">
        <div className="main-inbox-row-head">
          <p>{primaryText}</p>
          <time>{formatInboxRelativeTime(event?.created_at)}</time>
        </div>

        {conversationLines ? <p className="main-inbox-row-sub">{conversationLines.detail}</p> : null}
        {showResolved ? <p className="main-inbox-row-sub">{messageText}</p> : null}
        {canOpenActor ? (
          <button
            type="button"
            className="main-inbox-actor-link"
            onClick={(clickEvent) => {
              clickEvent.stopPropagation();
              // The shell opens a profile from `actor_id`/`actor_username`; a
              // conversation's peer is handed over in that shape.
              onOpenActor?.(conversation ? { ...event, actor_id: actorUserId || null, actor_username: actorUsername || null } : event);
            }}
          >
            {actorName
              ? `${actorName}${actorUsername && actorName !== actorUsername ? ` · @${actorUsername}` : ""}`
              : "View profile"}
          </button>
        ) : null}
        {isVerseInvite ? (
          <div className="main-inbox-verseInvite">
            <strong>{inviteVerseName || "Verse invite"}</strong>
            <span>{inviteTagline || "A domain invite is waiting for you in Rora."}</span>
            {inviteExpiresAt ? <em>Expires {new Date(inviteExpiresAt).toLocaleDateString()}</em> : null}
          </div>
        ) : null}
        {isJoinRequest ? (
          <div className="main-inbox-verseInvite">
            <strong>{inviteVerseName || "Join request"}</strong>
            <span>
              {joinRequestNote || "Approving sends them an invitation they can accept."}
            </span>
          </div>
        ) : null}
        {bodyPreview ? <p className="main-inbox-row-preview">{bodyPreview}</p> : null}

        <div className="main-inbox-row-footer">
          <div className="main-inbox-row-meta">
            <span>{bucketLabel}</span>
            <span>{meta.label}</span>
            <span>{sourceDomain}</span>
            {unread ? <span className="main-inbox-unread-dot" aria-hidden="true" /> : null}
          </div>

          {!selectMode ? (
            <div className="main-inbox-row-actions">
              {actionable
                ? eventActions.map(({ action, label, danger }) => (
                    <button
                      key={action}
                      type="button"
                      className={`main-inline-btn${danger ? " is-danger" : ""}`}
                      disabled={interactionPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        onAction?.(event, action);
                      }}
                    >
                      {pending ? "..." : label}
                    </button>
                  ))
                : null}

              {unread && !actionable && !conversation ? (
                <button
                  type="button"
                  className="main-inline-btn"
                  disabled={interactionPending}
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
                disabled={interactionPending}
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss?.(event);
                }}
              >
                <X size={11} />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
