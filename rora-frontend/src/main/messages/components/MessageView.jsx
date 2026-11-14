import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import NativeVerseTitle from '../../feed/NativeVerseTitle.jsx';
import { verseDisplayPacket } from '../../utils/verseDisplay.js';
import { ArrowUpRight, FileText, Phone, PhoneIncoming } from "lucide-react";
import { formatShortDate, getVerseMeta } from "../../utils/verseVisuals.js";
import { dateKeyFromIso, formatDateHeading } from "../lib/cursorUtils.js";
import { isImageMime, isImageUrl, messageMedia, normalizeMessageMeta } from "../lib/messageNormalize.js";
import CallBanner from "./CallBanner.jsx";
import LoadingState from "../../../components/LoadingState.jsx";
import { personaPresenceLabel } from "../../../platform/personaPresence.js";

function linkifyMessage(text) {
  const source = String(text || "");
  if (!source) return null;
  const regex = /(https?:\/\/[^\s]+)/g;
  const nodes = [];
  let lastIndex = 0;
  let idx = 0;
  let match = regex.exec(source);
  while (match) {
    const url = match[0];
    const start = match.index;
    if (start > lastIndex) nodes.push(source.slice(lastIndex, start));
    nodes.push(
      <a
        key={`msg-link-${idx++}`}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {url}
      </a>
    );
    lastIndex = start + url.length;
    match = regex.exec(source);
  }
  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

function DateSeparator({ label }) {
  return (
    <div className="main-chat-date-separator">
      <span>{label}</span>
    </div>
  );
}

function UnreadMarker() {
  return (
    <div className="main-chat-unread-marker">
      <span>Unread messages</span>
    </div>
  );
}

function MainBubble({ message, mine, selectedMainThreadName, messages, userId }) {
  const media = messageMedia(message, "main");
  const messageMeta = normalizeMessageMeta(message?.meta);
  const replyId = messageMeta.replyToMessageId || messageMeta.replyToId || null;
  const replyTarget = replyId
    ? messages.find((row) => String(row.id) === String(replyId))
    : null;
  const replyName = messageMeta.replyToName
    || (replyTarget
      ? (String(replyTarget.senderId) === String(userId) ? "You" : selectedMainThreadName)
      : "Message");
  const replySnippetRaw = messageMeta.replyToSnippet || replyTarget?.body || "";
  const replySnippet = String(replySnippetRaw || "").trim() || "Reply";
  const hideBody = String(message.body || "").trim() === "[attachment]" && media.length > 0;

  return (
    <article className={`main-chat-bubble${mine ? " from-self" : ""}`}>
      {replyId ? (
        <div className="main-chat-reply-preview">
          <div className="main-chat-reply-preview-line" />
          <div className="main-chat-reply-preview-copy">
            <strong>{replyName}</strong>
            <span>{replySnippet.slice(0, 120)}</span>
          </div>
        </div>
      ) : null}

      {media.length > 0 ? (
        <div className={`main-chat-media${media.length > 1 ? " is-grouped-media" : ""}`} data-media-count={media.length}>
          {media.map((item, idx) => {
            const imageLike = isImageMime(item?.type) || isImageUrl(item?.url);
            const key = `${message.id}-m-${idx}`;
            if (imageLike && item?.url) {
              return (
                <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" className="main-chat-attachment-link is-image">
                  <ProtectedImage src={item.url} alt={item?.name || "attachment"} />
                </a>
              );
            }
            if (item?.url) {
              return (
                <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" className="main-chat-attachment-link is-file">
                  <FileText size={14} />
                  <span>{item?.name || "attachment"}</span>
                </a>
              );
            }
            return (
              <span key={key} className="main-chat-attachment-link is-file">
                <FileText size={14} />
                <span>{item?.name || "attachment"}</span>
              </span>
            );
          })}
        </div>
      ) : null}

      {message.body && !hideBody ? <p className="main-chat-text">{linkifyMessage(message.body)}</p> : null}
      <time>{message.pending ? "Sending..." : formatShortDate(message.createdAt)}</time>
    </article>
  );
}

function LookIntoBubble({ message, mine }) {
  const media = messageMedia(message, "lookInto");
  const hideBody = String(message.text || "").trim() === "[attachment]" && media.length > 0;

  return (
    <article className={`main-chat-bubble${mine ? " from-self" : ""}`}>
      <div className="main-chat-author">
        {message.senderPfp ? (
          <ProtectedImage src={message.senderPfp} alt={message.senderDisplayName || "Sender"} className="main-chat-author-avatar" />
        ) : (
          <span className="main-chat-author-avatar is-fallback">{String((message.senderDisplayName || "U").charAt(0)).toUpperCase()}</span>
        )}
        <div className="main-chat-author-copy">
          <strong>{mine ? "You" : (message.senderDisplayName || "Unknown")}</strong>
          {mine && message.senderDisplayName ? <small>{message.senderDisplayName}</small> : null}
        </div>
      </div>

      {media.length > 0 ? (
        <div className={`main-chat-media${media.length > 1 ? " is-grouped-media" : ""}`} data-media-count={media.length}>
          {media.map((item, idx) => {
            const imageLike = isImageMime(item?.type) || isImageUrl(item?.url);
            const key = `${message.id || message.messageId}-m-${idx}`;
            if (imageLike && item?.url) {
              return (
                <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" className="main-chat-attachment-link is-image">
                  <ProtectedImage src={item.url} alt={item?.name || "attachment"} />
                </a>
              );
            }
            if (item?.url) {
              return (
                <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" className="main-chat-attachment-link is-file">
                  <FileText size={14} />
                  <span>{item?.name || "attachment"}</span>
                </a>
              );
            }
            return (
              <span key={key} className="main-chat-attachment-link is-file">
                <FileText size={14} />
                <span>{item?.name || "attachment"}</span>
              </span>
            );
          })}
        </div>
      ) : null}

      {message.text && !hideBody ? <p className="main-chat-text">{linkifyMessage(message.text)}</p> : null}
      <time>{message.pending ? "Sending..." : formatShortDate(message.createdAt)}</time>
    </article>
  );
}

export default function MessageView({
  activeMode,
  selectedMainThreadName,
  selectedMainThreadAvatar,
  lookIntoThread,
  lookIntoParticipants,
  metaMap,
  messages,
  lookIntoMessages,
  userId,
  lookIntoSelfSubaccountId,
  loadingThread,
  loadingLookIntoThread,
  threadError,
  lookIntoThreadError,
  hasMore,
  loadingOlder,
  onLoadOlder,
  unreadMarkerMessageId,
  bottomRef,
  composerCanEnterVerse,
  onEnterVerse,
  callBusy,
  activeCall,
  activeCallThreadId,
  onStartCall,
  onJoinCall,
  callNotice,
  realtimeState,
  realtimeEnabled,
  realtimeFallback,
  realtimeDetail,
  showDevRealtimeLabel,
}) {
  const activeLookIntoVerseMeta = getVerseMeta(lookIntoThread?.verseKey, metaMap);
  const lookIntoPresence = personaPresenceLabel(lookIntoThread?.presence || lookIntoThread?.thread?.presence || null);
  const activeMessages = activeMode === "main" ? messages : lookIntoMessages;
  const isLoading = activeMode === "main" ? loadingThread : loadingLookIntoThread;
  const activeError = activeMode === "main" ? threadError : lookIntoThreadError;
  const hasHeader = activeMode === "main" ? !!selectedMainThreadName : !!lookIntoThread?.threadId;

  let previousDate = "";

  return (
    <div className="main-messages-center">
      {!hasHeader ? (
        <div className="main-empty-state">
          <p>Select a conversation to start chatting.</p>
        </div>
      ) : (
        <>
          <header className="main-chat-head" style={activeMode === "lookInto" ? { borderBottomColor: `${lookIntoThread?.accentColor || "#8ea0b9"}66` } : undefined}>
            <div className="main-chat-head-main">
              {activeMode === "main" ? (
                <>
                  {selectedMainThreadAvatar ? <ProtectedImage src={selectedMainThreadAvatar} alt={selectedMainThreadName} className="main-thread-avatar main-chat-head-avatar" /> : null}
                  <h3>{selectedMainThreadName}</h3>
                </>
              ) : (
                <div className="main-look-into-head-copy">
                  <h3 className={activeLookIntoVerseMeta?.fontClass || ""}>
                    {lookIntoThread?.title || lookIntoThread?.thread?.title || activeLookIntoVerseMeta?.displayName || "Look Into"}
                  </h3>
                  <p>
                    <span className="main-verse-badge" style={{ borderColor: `${lookIntoThread?.accentColor || "#8ea0b9"}88`, color: lookIntoThread?.accentColor || "#d7deec" }}>
                      <NativeVerseTitle packet={verseDisplayPacket(lookIntoThread)}>{lookIntoThread?.verseName || activeLookIntoVerseMeta?.displayName || lookIntoThread?.verseKey}</NativeVerseTitle>
                    </span>
                    {lookIntoParticipants ? ` ${lookIntoParticipants}` : ""}
                    {/* Release 2.2.18 (owner item 20): the other persona's activity shows here as it does in the
                        Verse, so reading through Look Into tells the same story. */}
                    {lookIntoPresence ? <span className="main-look-into-presence"> · {lookIntoPresence}</span> : null}
                  </p>
                </div>
              )}
            </div>

            <div className="main-chat-head-right">
              {activeMode === "lookInto" && composerCanEnterVerse ? (
                <button type="button" className="main-inline-btn main-enter-verse-btn" onClick={onEnterVerse}>
                  Enter Verse <ArrowUpRight size={13} />
                </button>
              ) : null}
              <div className="main-vc-ready main-vc-ready-inline">
                <p>{activeCall?.participantCount ? `${activeCall.participantCount} in call` : "Voice Call"}</p>
                <div className="main-vc-actions">
                  <button type="button" onClick={onStartCall} disabled={callBusy || !activeCallThreadId}>
                    <Phone size={12} /> Start
                  </button>
                  <button type="button" onClick={onJoinCall} disabled={callBusy || !activeCall?.id}>
                    <PhoneIncoming size={12} /> Join
                  </button>
                </div>
              </div>
            </div>
          </header>

          <CallBanner
            callNotice={callNotice}
            realtimeState={realtimeState}
            realtimeEnabled={realtimeEnabled}
            realtimeFallback={realtimeFallback}
            realtimeDetail={realtimeDetail}
            showDevRealtimeLabel={showDevRealtimeLabel}
          />

          <div className="main-chat-body">
            {activeMode === "main" && hasMore ? (
              <button type="button" className="main-inline-btn" onClick={onLoadOlder} disabled={loadingOlder}>
                {loadingOlder ? "Loading..." : "Load older messages"}
              </button>
            ) : null}

            {isLoading ? (
              <div className="main-empty-state">
                <LoadingState />
              </div>
            ) : activeError ? (
              <div className="main-empty-state is-error">
                <p>{activeError}</p>
              </div>
            ) : activeMessages.length === 0 ? (
              <div className="main-chat-empty-center">
                <p>No messages yet.</p>
              </div>
            ) : (
              activeMessages.map((message) => {
                const currentDate = dateKeyFromIso(message.createdAt);
                const shouldShowDate = currentDate && currentDate !== previousDate;
                if (shouldShowDate) previousDate = currentDate;

                const key = String(message.id || message.messageId || Math.random());
                const mine = activeMode === "main"
                  ? String(message.senderId) === String(userId)
                  : String(message.senderSubaccountId) === String(lookIntoSelfSubaccountId);

                return (
                  <div key={`wrap-${key}`}>
                    {shouldShowDate ? <DateSeparator label={formatDateHeading(message.createdAt)} /> : null}
                    {unreadMarkerMessageId && String(unreadMarkerMessageId) === String(key) ? <UnreadMarker /> : null}
                    {activeMode === "main" ? (
                      <MainBubble
                        message={message}
                        mine={mine}
                        selectedMainThreadName={selectedMainThreadName}
                        messages={messages}
                        userId={userId}
                      />
                    ) : (
                      <LookIntoBubble message={message} mine={mine} />
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>
        </>
      )}
    </div>
  );
}
