/**
 * Look Into Contract — Verse Message Summary
 *
 * Defines the data contract for the "Look Into" panel in Main Messages.
 * For each joined verse, Main shows:
 *   - Verse-native widget styling (via verse metadata)
 *   - Verse name
 *   - Unread count
 *   - Preview of the last message only
 *   - Prompt to enter verse on interaction
 *   - Navigation into verse messaging surface
 *   - Unread verses prioritized in ordering
 */

/**
 * @typedef {Object} LookIntoSummary
 * @property {string} verseKey                - Verse type key
 * @property {string} verseName               - Verse display name
 * @property {string} [fontClass]             - Verse font/style class
 * @property {string} [accentColor]           - Verse accent for widget styling
 * @property {string} [iconUrl]               - Verse icon URL
 * @property {number} subaccountId            - User's subaccount in this verse
 * @property {number} unreadCount             - Total unread messages across all verse DM threads
 * @property {MessagePreview|null} lastMessage - Preview of most recent unread message
 * @property {NavigationTarget} navTarget     - Where to navigate when user interacts
 * @property {boolean} hasUnread              - Quick boolean for priority sorting
 * @property {string} [lastActivityAt]        - ISO timestamp of most recent activity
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
 * @property {string} surface                 - "messaging"
 * @property {Object} [params]                - { threadId } if specific thread
 */

/**
 * Build a Look Into summary for one verse.
 */
export function buildLookIntoSummary({
  verseKey,
  verseName,
  fontClass,
  accentColor,
  iconUrl,
  subaccountId,
  unreadCount = 0,
  lastMessage = null,
  lastActivityAt = null,
}) {
  return {
    verseKey,
    verseName,
    fontClass: fontClass || null,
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
          threadTitle: lastMessage.threadTitle || null,
        }
      : null,
    navTarget: {
      verseKey,
      surface: "messaging",
      params: lastMessage?.threadId ? { threadId: lastMessage.threadId } : {},
    },
    hasUnread: unreadCount > 0,
    lastActivityAt: lastActivityAt || lastMessage?.sentAt || null,
  };
}

/**
 * Sort Look Into summaries: unread first (by count desc), then by last activity.
 */
export function sortLookIntoSummaries(summaries) {
  return [...summaries].sort((a, b) => {
    // Unread first
    if (a.hasUnread && !b.hasUnread) return -1;
    if (!a.hasUnread && b.hasUnread) return 1;
    // Then by unread count descending
    if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
    // Then by last activity descending
    const aTime = a.lastActivityAt ? new Date(a.lastActivityAt).getTime() : 0;
    const bTime = b.lastActivityAt ? new Date(b.lastActivityAt).getTime() : 0;
    return bTime - aTime;
  });
}

function truncateBody(text, maxLen) {
  if (!text) return "";
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}
