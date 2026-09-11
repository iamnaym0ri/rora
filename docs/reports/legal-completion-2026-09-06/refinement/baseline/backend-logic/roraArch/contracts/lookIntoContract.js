/**
 * Look Into Contract — Verse Message Summary (V2)
 *
 * Defines the data contract for the "Look Into" panel in Main Messages.
 * V2 additions: per-thread summaries, capability flags, enterVerseUrl,
 * real unread counts (via dm_members.last_read_at).
 */

/**
 * @typedef {Object} LookIntoSummary
 * @property {string} verseKey                - Verse type key
 * @property {string} verseName               - Verse display name
 * @property {string} [fontClass]             - Verse font/style class
 * @property {string} [nativeFontFamily]      - Instance-native display font stack
 * @property {string} [accentColor]           - Verse accent for widget styling
 * @property {string} [iconUrl]               - Verse icon URL
 * @property {number} subaccountId            - User's subaccount in this verse
 * @property {number} unreadCount             - Total unread messages across all verse DM threads
 * @property {MessagePreview|null} lastMessage - Preview of most recent message
 * @property {NavigationTarget} navTarget     - Where to navigate when user interacts
 * @property {boolean} hasUnread              - Quick boolean for priority sorting
 * @property {string} [lastActivityAt]        - ISO timestamp of most recent activity
 * @property {string} [enterVerseUrl]         - Canonical URL for "Enter Verse" deep link
 * @property {CapabilityFlags} [capabilities] - What actions the user can take
 * @property {ThreadSummary[]} [threads]      - Per-thread summaries (enriched mode)
 * @property {CommunicationModel} [communicationModel] - Recipe-native medium descriptor
 * @property {CommunicationTarget[]} [targets] - Participated reply targets for that medium
 */

/**
 * @typedef {Object} MessagePreview
 * @property {string} senderName              - Display name of sender
 * @property {string} [senderPfp]             - Sender profile picture
 * @property {string} body                    - Message body (truncated)
 * @property {string} sentAt                  - ISO timestamp
 * @property {string} [threadTitle]           - Thread/group name if applicable
 */

/**
 * @typedef {Object} NavigationTarget
 * @property {string} verseKey                - Target verse
 * @property {string} surface                 - "messaging" | "channel" | "discussion"
 * @property {Object} [params]                - Native target coordinates
 */

/**
 * @typedef {Object} CapabilityFlags
 * @property {boolean} canReply               - Can reply from Main
 * @property {boolean} canPreview             - Can view thread messages from Main
 * @property {boolean} canSendMedia           - Can send attachments from Main
 * @property {boolean} canEnterVerse          - Can deep-link into verse
 */

/**
 * @typedef {Object} ThreadSummary
 * @property {string} threadId
 * @property {string|null} title
 * @property {boolean} isGroup
 * @property {PartyIdentity[]} otherParties   - Other participants
 * @property {string|null} lastMessagePreview
 * @property {string|null} lastMessageAt
 * @property {number} unreadCount
 * @property {string} enterVerseUrl
 * @property {CapabilityFlags} capabilities
 */

/**
 * @typedef {Object} PartyIdentity
 * @property {number} subaccountId
 * @property {string} displayName
 * @property {string|null} pfp
 */

/**
 * @typedef {Object} NormalizedMessage
 * @property {number} messageId
 * @property {number} threadId
 * @property {number} senderSubaccountId
 * @property {string} senderDisplayName
 * @property {string|null} senderPfp
 * @property {string|null} text
 * @property {Attachment[]} attachments
 * @property {number|null} replyToMessageId
 * @property {string} createdAt
 */

/**
 * @typedef {Object} Attachment
 * @property {"image"|"video"|"file"|"gif"} type
 * @property {string} url
 * @property {string} [name]
 * @property {number} [size]
 * @property {string} [mime]
 * @property {string} [provider]     - GIF provider (tenor/giphy)
 * @property {string} [providerId]   - GIF provider ID
 */

/**
 * Build a Look Into summary for one verse.
 */
export function buildLookIntoSummary({
  verseKey,
  verseName,
  fontClass,
  nativeFontFamily,
  accentColor,
  iconUrl,
  subaccountId,
  unreadCount = 0,
  lastMessage = null,
  lastActivityAt = null,
  // Instance-aware fields — non-null only for self-verses. Lets the frontend
  // route enter-verse intents via /verse/<slug>/<defaultSurface> with
  // state.verseId, instead of collapsing onto the template-keyed URL that
  // for shared-template recipes (e.g. channel_hub) would land on the wrong
  // verse instance.
  verseId = null,
  slug = null,
  isPredefined = false,
  defaultSurface = null,
  // Phase 5 canonical instance identity. `templateKey` is the base template
  // (`aesthetic_club` for self-verses — NOT identity). `legacyVerseKey` is the
  // versetype, carried for compatibility only. `recipeKey`/`recipeInstanceId`
  // distinguish recipe instances (e.g. channel_hub). `navTarget` is a safe,
  // pre-built canonical re-entry target (never /verse/aesthetic_club).
  templateKey = null,
  legacyVerseKey = null,
  recipeKey = null,
  recipeInstanceId = null,
  navTarget = null,
  communicationModel = null,
  targets = null,
}) {
  const firstTarget = Array.isArray(targets) ? targets[0] : null;
  const communicationSurface = communicationModel?.medium === "channel"
    ? "channel"
    : (communicationModel?.medium === "work_discussion" ? "discussion" : "messaging");
  const navigationParams = communicationSurface === "channel"
    ? { roomId: firstTarget?.roomId || null, channelId: firstTarget?.channelId || null }
    : (communicationSurface === "discussion"
      ? { workId: firstTarget?.workId || null }
      : (lastMessage?.threadId ? { threadId: lastMessage.threadId } : {}));
  return {
    verseKey,
    verseName,
    fontClass: fontClass || null,
    nativeFontFamily: nativeFontFamily || null,
    accentColor: accentColor || null,
    iconUrl: iconUrl || null,
    subaccountId,
    unreadCount,
    lastMessage: lastMessage
      ? {
          senderName: lastMessage.senderName || "Unknown",
          senderPfp: lastMessage.senderPfp || null,
          body: truncateBody(lastMessage.body, 80),
          sentAt: lastMessage.sentAt || new Date().toISOString(),
          threadId: lastMessage.threadId || null,
          threadTitle: lastMessage.threadTitle || null,
        }
      : null,
    navTarget: {
      verseKey,
      surface: communicationSurface,
      params: Object.fromEntries(Object.entries(navigationParams).filter(([, value]) => value != null)),
    },
    hasUnread: unreadCount > 0,
    lastActivityAt: lastActivityAt || lastMessage?.sentAt || null,
    verseId: verseId || null,
    slug: slug || null,
    isPredefined: isPredefined === true,
    defaultSurface: defaultSurface || null,
    templateKey: templateKey || null,
    legacyVerseKey: legacyVerseKey || null,
    recipeKey: recipeKey || null,
    recipeInstanceId: recipeInstanceId || null,
    instanceNavTarget: navTarget || null,
    communicationModel: communicationModel && typeof communicationModel === "object"
      ? { ...communicationModel }
      : null,
    targets: Array.isArray(targets) ? targets : [],
  };
}

/**
 * Sort Look Into summaries: unread first (by count desc), then by last activity.
 */
export function sortLookIntoSummaries(summaries) {
  return [...summaries].sort((a, b) => {
    if (a.hasUnread && !b.hasUnread) return -1;
    if (!a.hasUnread && b.hasUnread) return 1;
    if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
    const aTime = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
    const bTime = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
    return bTime - aTime;
  });
}

function truncateBody(text, maxLen) {
  if (!text) return "";
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}
