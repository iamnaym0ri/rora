import { roomCreationAllowed } from "../../verses/roomCreationCapability.js";
// PHASE 11UX v2 — Channel Hub: empty-channel stage.
// Core spec contract #5: every empty channel renders BOTH a one-line
// restatement of its purpose AND a primary forward action. Generic
// "Be the first to chat!" is a contract violation.
//
// `ui.kind` selects the variant. Variants drive off `(channel.kind, role,
// restriction)` per gap report §8.6:
//
//   | kind                 | copy                                   | primary               | secondary           |
//   |----------------------|----------------------------------------|-----------------------|---------------------|
//   | text                 | Be the first.                          | start the channel     | —                   |
//   | announcements (own)  | Post the first announcement.           | start writing         | —                   |
//   | announcements (mem)  | Owners post here. Reactions are open.  | react ✶               | jump to #general    |
//   | rules                | Set the tone. Pin a rules post.        | write rules           | —                   |
//   | media                | Drop the first image or link.          | attach                | —                   |
//   | restricted-no-access | Members only.                          | request access        | read the rules      |
//   | support-degraded     | Service is catching up.                | retry                 | see status          |
//
// A skin may replace the surface; the (restatement, action) contract holds.
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const VARIANTS = {
  text: {
    title:    "Be the first.",
    body:     "This channel is open. Type something to get it started.",
    primary:  { label: "Start the channel", intent: "FOCUS_COMPOSER" },
    secondary: null,
  },
  text_member: {
    title:    "Quiet so far.",
    body:     "You can break the ice — say hi or share a link.",
    primary:  { label: "Say hi", intent: "FOCUS_COMPOSER" },
    secondary: { label: "See pinned", intent: "OPEN_PINNED_PANEL" },
  },
  announcements_owner: {
    title:    "Post the first announcement.",
    body:     "Only you can post here. Members will see this when they join.",
    primary:  { label: "Start writing", intent: "FOCUS_COMPOSER" },
    secondary: null,
  },
  announcements_member: {
    title:    "Owners post here. Reactions are open.",
    body:     "You can't post in this channel, but you can react to announcements.",
    primary:  { label: "React ✶",         intent: "OPEN_REACTION_PICKER" },
    secondary: { label: "Jump to #general", intent: "JUMP_TO_CHANNEL", payload: { channelSlug: "general" } },
  },
  rules_owner: {
    title:    "Set the tone. Pin a rules post.",
    body:     "Write the rules of this Verse — what's welcome, what's off-limits.",
    primary:  { label: "Write rules", intent: "FOCUS_COMPOSER" },
    secondary: null,
  },
  rules_member: {
    title:    "Rules will appear here.",
    body:     "The owner hasn't posted rules yet. Check back soon.",
    primary:  { label: "Jump to #general", intent: "JUMP_TO_CHANNEL", payload: { channelSlug: "general" } },
    secondary: null,
  },
  media: {
    title:    "Drop the first image or link.",
    body:     "Share what caught your eye — art, screenshots, music, articles.",
    primary:  { label: "Attach",  intent: "OPEN_ATTACH_PICKER" },
    secondary: { label: "Paste a link", intent: "FOCUS_COMPOSER" },
  },
  restricted_no_access: {
    title:    "Members only.",
    body:     "You don't have access to this channel.",
    primary:  { label: "Request access", intent: "REQUEST_CHANNEL_ACCESS" },
    secondary: { label: "Read the rules", intent: "JUMP_TO_RULES" },
  },
  support_degraded: {
    title:    "Service is catching up.",
    body:     "Chat is reconnecting. Your draft is safe.",
    primary:  { label: "Retry",     intent: "RETRY_CHAT_CONNECTION" },
    secondary: { label: "See status", intent: "OPEN_STATUS_PAGE" },
  },
  // Compatibility aliases for the older `kind` strings emitted before
  // the v2 patch. These map to the new variants so older fixtures still
  // render something honest.
  no_messages:        { _alias: "text" },
  no_channels:        {
    title:   "No channels here yet.",
    body:    "Owners can add channels from the owner menu.",
    primary: { label: "+ new channel", intent: "OPEN_CHANNEL_CREATE_SHEET" },
    secondary: null,
  },
  no_rooms: {
    title:   "No rooms yet.",
    body:    "Add a room to start the conversation.",
    primary: { label: "+ new room", intent: "OPEN_ROOM_CREATE_SHEET" },
    secondary: null,
  },
  restricted_read:    { _alias: "restricted_no_access" },
  restricted_write:   {
    title:   "Read-only for your role.",
    body:    "Owners and moderators can post here.",
    primary: { label: "Jump to #general", intent: "JUMP_TO_CHANNEL", payload: { channelSlug: "general" } },
    secondary: null,
  },
  announcement_only:  { _alias: "announcements_member" },
  loading:            { title: "Loading…", body: "", primary: null, secondary: null },
  generic:            {
    title:   "Nothing here yet.",
    body:    "This channel is waiting for its first message.",
    primary: { label: "Start the channel", intent: "FOCUS_COMPOSER" },
    secondary: null,
  },
};

function resolveVariant(kind) {
  let v = VARIANTS[kind] || VARIANTS.generic;
  if (v && v._alias) v = VARIANTS[v._alias] || VARIANTS.generic;
  return v;
}

export default function ChannelEmptyStateBlock({ ui }) {
  const { emitIntent, currentUserRole, rawPayload, recipeState } = useVerse();
  const canCreateRooms = currentUserRole === "owner" && roomCreationAllowed(rawPayload?.verse?.capabilities, recipeState?.capabilities);
  const baseVariant = resolveVariant(ui?.kind || "generic");
  const variant = ui?.kind === "no_rooms" && !canCreateRooms ? { ...baseVariant, body: "", primary: null } : baseVariant;
  const fire = (action) => {
    if (!action || !action.intent) return;
    emitIntent({
      type: action.intent,
      from: "ChannelEmptyStateBlock",
      payload: action.payload || {},
    });
  };
  return (
    <div
      className="v-channel-empty"
      data-role="channelStage"
      data-state="empty"
      data-empty-kind={ui?.kind || "generic"}
    >
      <div className="v-channel-empty-title" data-role="empty-restatement">
        {ui?.title || variant.title}
      </div>
      {(ui?.body || variant.body) && (
        <div className="v-channel-empty-body">
          {ui?.body || variant.body}
        </div>
      )}
      <div className="v-channel-empty-actions">
        {variant.primary && (
          <button
            type="button"
            className="v-channel-empty-action primary"
            data-role="empty-primary-action"
            onClick={() => fire(variant.primary)}
          >
            {variant.primary.label}
          </button>
        )}
        {variant.secondary && (
          <button
            type="button"
            className="v-channel-empty-action secondary"
            data-role="empty-secondary-action"
            onClick={() => fire(variant.secondary)}
          >
            {variant.secondary.label}
          </button>
        )}
      </div>
    </div>
  );
}
