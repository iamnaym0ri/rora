const DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function titleCase(value = "") {
  return String(value || "")
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatDateTime(value) {
  if (!value) return "Never";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return DATETIME_FORMATTER.format(date);
}

export function formatRelativeTime(value) {
  if (!value) return "Unknown";

  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "Unknown";

  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

export function shortId(value, length = 8) {
  const text = String(value || "").trim();
  if (!text) return "Unknown";
  if (text.length <= length) return text;
  return `${text.slice(0, length)}…`;
}

export function formatReasonCode(code) {
  return titleCase(code);
}

export function formatSubjectType(type) {
  const normalized = String(type || "");
  if (normalized === "main_dm_message") return "Main DM";
  if (normalized === "verse_dm_message") return "Verse DM";
  if (normalized === "verse_chat_message") return "Verse Chat";
  if (normalized === "user_profile") return "User Profile";
  if (normalized === "verse_profile") return "Verse Profile";
  return titleCase(normalized);
}

export function formatTierLabel(tier) {
  return String(tier || "").toUpperCase();
}

export function formatOrigin(value, verseType = null) {
  if (value === "verse" && verseType) {
    return `Verse / ${verseType}`;
  }

  return value === "verse" ? "Verse" : "Main";
}

export function getTopConfidence(confidenceScores = {}) {
  const entries = Object.entries(confidenceScores || {});
  if (!entries.length) {
    return {
      code: "",
      value: null,
    };
  }

  const [code, value] = entries.sort((left, right) => Number(right[1] || 0) - Number(left[1] || 0))[0];
  return {
    code,
    value: Number(value || 0),
  };
}

export function formatScore(value) {
  if (!Number.isFinite(Number(value))) return "—";
  return `${Math.round(Number(value) * 100)}%`;
}

export function getAccountLabel(accountId, accountMap = new Map()) {
  if (!accountId) return "Unknown";
  return accountMap.get(accountId) || shortId(accountId);
}

export function parseDelimitedList(value = "") {
  return String(value || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function sortModerationItems(items, sortMode) {
  const nextItems = [...items];
  nextItems.sort((left, right) => {
    if (sortMode === "confidence-asc" || sortMode === "confidence-desc") {
      const leftScore = Number(getTopConfidence(left.confidence_scores).value || 0);
      const rightScore = Number(getTopConfidence(right.confidence_scores).value || 0);
      return sortMode === "confidence-asc" ? leftScore - rightScore : rightScore - leftScore;
    }

    const leftTime = new Date(left.updated_at || left.created_at || 0).getTime();
    const rightTime = new Date(right.updated_at || right.created_at || 0).getTime();
    return sortMode === "time-asc" ? leftTime - rightTime : rightTime - leftTime;
  });
  return nextItems;
}

export function normalizeAccountResetResult(result, { passwordProvided = false, resetTotp = false } = {}) {
  return {
    passwordReset: passwordProvided,
    totpReset: resetTotp,
    newTotpSecret: result?.newTotpSecret || null,
  };
}
