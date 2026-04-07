const EVENT_REGISTRY = {
  friend_request_received: {
    label: "Friend request",
    icon: "UserRoundPlus",
    actionable: true,
  },
  verse_invite_received: {
    label: "Verse invite",
    icon: "LibraryBig",
    actionable: true,
  },
  friend_request_accepted: {
    label: "Friend request",
    icon: "UserRoundCheck",
  },
  friend_request_rejected: {
    label: "Friend request",
    icon: "UserRoundX",
  },
  post_liked: {
    label: "Like",
    icon: "Heart",
  },
  tweet_liked: {
    label: "Like",
    icon: "Heart",
  },
  post_commented: {
    label: "Comment",
    icon: "MessageCircle",
  },
  tweet_replied: {
    label: "Reply",
    icon: "MessageCircle",
  },
};

const FALLBACK_EVENT_META = {
  label: "Activity",
  icon: "Bell",
  actionable: false,
};

export const INBOX_FILTER_TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "requests", label: "Requests" },
  { key: "social", label: "Social" },
  { key: "content", label: "Content" },
  { key: "mentions", label: "Mentions" },
];

export function getInboxEventMeta(eventType) {
  const key = String(eventType || "").trim().toLowerCase();
  return EVENT_REGISTRY[key] || FALLBACK_EVENT_META;
}

export function isUnreadLikeStatus(status) {
  const key = String(status || "").trim().toLowerCase();
  return key === "unread" || key === "actionable";
}

export function isActionableStatus(status) {
  return String(status || "").trim().toLowerCase() === "actionable";
}

export function getInboxActorName(event = {}) {
  return (
    event.actor_display_name ||
    event.actor_username ||
    "Someone"
  );
}

export function getInboxActorInitial(event = {}) {
  const source = getInboxActorName(event);
  return String(source || "U").trim().charAt(0).toUpperCase() || "U";
}

export function getInboxPrimaryMessage(event = {}) {
  const resolved = String(event.resolved_message || "").trim();
  const base = String(event.message || "").trim();
  const status = String(event.status || "").trim().toLowerCase();

  if ((status === "resolved" || status === "read") && resolved) {
    return resolved;
  }
  return base || resolved || "Activity update";
}

export function getInboxSecondaryMessage(event = {}) {
  const resolved = String(event.resolved_message || "").trim();
  const base = String(event.message || "").trim();
  const status = String(event.status || "").trim().toLowerCase();

  if (status === "resolved" && resolved && base && resolved !== base) {
    return base;
  }
  return "";
}

export function normalizeNavTarget(rawTarget) {
  if (!rawTarget) return null;
  if (typeof rawTarget === "object") return rawTarget;
  if (typeof rawTarget === "string") {
    const trimmed = rawTarget.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeInboxActionPayload(rawPayload) {
  if (!rawPayload) return null;
  if (typeof rawPayload === "object") return rawPayload;
  if (typeof rawPayload === "string") {
    const trimmed = rawPayload.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeFocusTarget(rawTarget) {
  if (!rawTarget) return null;
  if (typeof rawTarget === "object") return rawTarget;
  if (typeof rawTarget === "string") {
    const trimmed = rawTarget.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeInboxBucket(value) {
  const key = String(value || "").trim().toLowerCase();
  if (!key) return "social";
  return key;
}

export function getInboxBucketLabel(value) {
  const bucket = normalizeInboxBucket(value);
  switch (bucket) {
    case "requests":
      return "Requests";
    case "content":
      return "Content";
    case "mentions":
      return "Mentions";
    case "social":
      return "Social";
    case "platform":
      return "Platform";
    default:
      return "Social";
  }
}

export function getInboxBodyPreview(event = {}) {
  const preview = String(event?.body_preview || "").trim();
  if (preview) return preview;
  if (String(event?.event_type || "").toLowerCase() === "post_commented") {
    const body = String(event?.message || "").trim();
    const marker = body.lastIndexOf(":");
    if (marker >= 0) {
      return body.slice(marker + 1).replace(/^"/, "").replace(/"$/, "").trim();
    }
  }
  return "";
}

export function hasNavigationTarget(event = {}) {
  if (normalizeNavTarget(event.nav_target)) return true;
  return Boolean(event.target_type || event.target_id || event.parent_id || event.actor_id);
}
