/**
 * Look Into communication-medium registry.
 *
 * A self-Verse recipe owns its communication model. The shared
 * `aesthetic_club` template is never interpreted as proof that a recipe has
 * DMs. Main only exposes a medium when an adapter is registered here; unknown
 * future recipes fail closed until they declare how participation, reads and
 * writes are authorized.
 */

export const LOOK_INTO_MEDIUM = Object.freeze({
  DIRECT_MESSAGE: "direct_message",
  CHANNEL: "channel",
  WORK_DISCUSSION: "work_discussion",
  NONE: "none",
});

const RECIPE_COMMUNICATION = Object.freeze({
  channel_hub: Object.freeze({
    recipeKey: "channel_hub",
    medium: LOOK_INTO_MEDIUM.CHANNEL,
    adapterId: "channel_hub.channel.v1",
    surfaceLabel: "Channels",
    targetLabel: "Channel",
    participationRule: "viewer_sent_message",
    nativeRendererId: "ChannelHubConversation",
    canSendMedia: true,
    supportsReplies: true,
  }),
  reader: Object.freeze({
    recipeKey: "reader",
    medium: LOOK_INTO_MEDIUM.WORK_DISCUSSION,
    adapterId: "reader.work_discussion.v1",
    surfaceLabel: "Work discussions",
    targetLabel: "Work",
    participationRule: "viewer_commented",
    nativeRendererId: "ReaderDiscussion",
    canSendMedia: false,
    supportsReplies: true,
  }),
  showcase_wall: Object.freeze({
    recipeKey: "showcase_wall",
    medium: LOOK_INTO_MEDIUM.WORK_DISCUSSION,
    adapterId: "showcase.work_discussion.v1",
    surfaceLabel: "Work discussions",
    targetLabel: "Work",
    participationRule: "viewer_commented",
    nativeRendererId: "ShowcaseDiscussion",
    canSendMedia: false,
    supportsReplies: true,
  }),
});

const PREDEFINED_DM = Object.freeze({
  recipeKey: null,
  medium: LOOK_INTO_MEDIUM.DIRECT_MESSAGE,
  adapterId: "verse.direct_message.v2",
  surfaceLabel: "Direct messages",
  targetLabel: "Contact",
  participationRule: "viewer_is_thread_member",
  nativeRendererId: "VerseDirectMessage",
  canSendMedia: true,
  supportsReplies: true,
});

const UNSUPPORTED = Object.freeze({
  recipeKey: null,
  medium: LOOK_INTO_MEDIUM.NONE,
  adapterId: null,
  surfaceLabel: "Communication",
  targetLabel: "Conversation",
  participationRule: "adapter_required",
  nativeRendererId: null,
  canSendMedia: false,
  supportsReplies: false,
});

export function resolveLookIntoCommunicationProfile({ recipeKey, isPredefined = false } = {}) {
  if (isPredefined === true) return PREDEFINED_DM;
  const key = String(recipeKey || "").trim().toLowerCase();
  return RECIPE_COMMUNICATION[key] || { ...UNSUPPORTED, recipeKey: key || null };
}

export function isLookIntoCommunicationEligible(profile) {
  return !!profile?.adapterId && profile.medium !== LOOK_INTO_MEDIUM.NONE;
}

export function buildCommunicationTargetId(kind, id) {
  const prefix = String(kind || "").trim().toLowerCase();
  const value = String(id == null ? "" : id).trim();
  if (!prefix || !value || prefix.includes(":") || value.includes(":")) return null;
  return `${prefix}:${value}`;
}

export function listLookIntoCommunicationProfiles() {
  return [PREDEFINED_DM, ...Object.values(RECIPE_COMMUNICATION)];
}

