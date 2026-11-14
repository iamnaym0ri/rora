// Release 2.2.18 (owner item 17): what the Aesthetic Verse tells you while you are in it.
//  - "Getting followed ... the value doesn't go up": the bell and the Messages badge are re-read while you are in
//    the Verse (a doorbell when the server rings one, a look every half minute while the screen is on, and on coming
//    back to the app), not only when the Verse opens.
//  - "if I get a notification while in the verse, vibrate phone once, increase value on notification bell and show
//    the notification via an island ... add deep linking to it too. Getting actively messaged should do the same
//    thing as well, also show number of message in the message icon below like in rora main."
// Pure pieces, kept free of React and axios so node tests can pin them.

const text = (value) => String(value ?? "").trim();
const time = (value) => {
  const at = Date.parse(text(value));
  return Number.isFinite(at) ? at : 0;
};

/** A Verse DM's activity row: it belongs to Messages (its own badge), not to the bell's list. */
export function isDmActivity(item) {
  const type = text(item?.activity_type || item?.type).toLowerCase();
  return type === "dm_message" || type.startsWith("dm_") || text(item?.object_type).toLowerCase() === "dm_thread";
}

/** The DM threads answer, reduced to what the badge and the island need. */
export function dmUnreadSummary(rows) {
  let total = 0;
  let newest = null;
  for (const row of Array.isArray(rows) ? rows : []) {
    const unread = Number(row?.unreadCount ?? row?.unread_count ?? 0) || 0;
    if (unread <= 0) continue;
    total += unread;
    const at = time(row?.lastMessageAt || row?.last_message_at || row?.updatedAt || row?.updated_at);
    if (newest && at <= newest.at) continue;
    const isGroup = Boolean(row?.isGroup ?? row?.is_group);
    const other = row?.other?.profiledata || {};
    const firstOther = Array.isArray(row?.others) ? row.others[0]?.profiledata || {} : {};
    newest = {
      threadId: text(row?.id),
      at,
      unread,
      isGroup,
      name: text(isGroup ? (row?.title || "Group chat") : (other.name || other.displayName || other.username || row?.title || "New message")),
      username: isGroup ? "" : text(other.username),
      avatar: text(isGroup ? firstOther.pfp : other.pfp) || null,
      preview: text(row?.lastMessageText || row?.last_message_text || "") || "Sent you a message",
    };
  }
  return { total, newest };
}

/**
 * Whether the look that just finished brings a notice. The first look only sets what is already there (nothing
 * old pops up on entry). A DM wins over other activity, and never shows for the chat that is open; activity never
 * shows while the Activity page is open.
 */
export function nextNotice(previous, snapshot, { activeThreadId = null, viewingActivity = false } = {}) {
  if (!previous || !snapshot) return null;
  const newest = snapshot.dm?.newest || null;
  const before = previous.dm || { total: 0, newest: null };
  const dmArrived = newest && snapshot.dm.total > 0
    && (snapshot.dm.total > (before.total || 0) || newest.at > (before.newest?.at || 0));
  if (dmArrived && text(newest.threadId) !== text(activeThreadId)) {
    return { kind: "dm", key: `dm:${newest.threadId}:${newest.at}`, ...newest };
  }
  if (Number(snapshot.activity || 0) > Number(previous.activity || 0) && !viewingActivity) {
    return { kind: "activity" };
  }
  return null;
}

/** What the island says for an activity row. */
export function activityNoticeView(item, copy) {
  const payload = item?.payload || {};
  const actor = Array.isArray(payload?.actors) ? payload.actors[0] : payload?.actor || payload?.user || {};
  return {
    kind: "activity",
    key: `activity:${text(item?.id)}`,
    id: text(item?.id),
    item,
    name: text(copy?.title) || "New activity",
    preview: text(copy?.body),
    avatar: text(actor?.pfp || actor?.avatar || payload?.actorPfp) || null,
    // 2.2.19: a tracker update shows its aesthetic's sticker and colour (trackerActivityCopy), not an initial.
    tracker: copy?.theme ? {
      accent: text(copy.accent) || text(copy.theme.accent),
      sticker: (Array.isArray(copy.theme.stickers) && copy.theme.stickers[0]) || "sparkle",
      gradient: Array.isArray(copy.theme.gradient) ? copy.theme.gradient : null,
    } : null,
  };
}

export const NOTICE_POLL_MS = 30_000;
export const NOTICE_SHOW_MS = 6_000;
