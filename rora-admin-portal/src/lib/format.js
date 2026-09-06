const DATETIME_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const DATE_INPUT_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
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

export function formatDateInput(value) {
  if (!value) return DATE_INPUT_FORMATTER.format(new Date());

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DATE_INPUT_FORMATTER.format(new Date());
  return DATE_INPUT_FORMATTER.format(date);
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

export function formatCountdown(value) {
  const remainingMs = Math.max(0, Number(value || 0));
  const totalMinutes = Math.ceil(remainingMs / 60000);
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${totalMinutes}m`;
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
  const normalized = String(tier || "").trim().toLowerCase();
  if (normalized === "root") return "Root";
  if (normalized === "admin") return "Admin";
  if (normalized === "mod") return "Mod";
  return titleCase(normalized) || "Unknown";
}

export function formatOrigin(value, verseType = null) {
  if (value === "verse" && verseType) {
    return `Verse / ${verseType}`;
  }

  return value === "verse" ? "Verse" : "Main";
}

export function formatBugCategory(value) {
  return titleCase(value);
}

export function formatFeedbackCategory(value) {
  return titleCase(value);
}

export function formatBugSeverity(value) {
  return titleCase(value);
}

export function formatStatusLabel(value) {
  return titleCase(value);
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

export function formatPercentage(value, digits = 0) {
  if (!Number.isFinite(Number(value))) return "—";
  return `${(Number(value) * 100).toFixed(digits)}%`;
}

export function formatCount(value) {
  const count = Number(value || 0);
  if (!Number.isFinite(count)) return "0";
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(".0", "")}K`;
  return String(Math.round(count));
}

export function formatDurationMinutes(value) {
  const minutes = Number(value || 0);
  if (!Number.isFinite(minutes) || minutes <= 0) return "—";
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remainder = Math.round(minutes % 60);
    return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
  }
  return `${Math.round(minutes)}m`;
}

// getAccountLabel() lived here and expected `Map<id, username>`, while
// accountDirectory.loadAccountDirectory() returns `Map<id, account>`. Two
// screens passed the second to the first, React was handed an object as a
// child, and the page went blank (F-01). There is now exactly one helper —
// accountDirectory.describeOperator — and it is not reachable from here, so the
// two shapes can no longer be confused.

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
