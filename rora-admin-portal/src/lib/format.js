import { SYSTEM_REASON_LABELS } from "./mediaSafety.js";
import { REPORT_REASON_LABELS } from "./constants.js";
import { formatAge, formatInstant } from "./time.js";

// R1 / F-25 — this used to build its own `Intl.DateTimeFormat` with no
// `timeZone`, so every timestamp it produced was browser-local and unlabelled,
// and it disagreed with the bare `toLocaleString()` calls elsewhere. There is
// one authority now: `lib/time.js`. This wrapper stays so the ~30 existing
// call sites keep working, and it forwards to that authority rather than
// keeping a second format alive.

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
  return formatInstant(value, { absentLabel: "Never", invalidLabel: "Unreadable timestamp" });
}

export function formatDateInput(value) {
  if (!value) return DATE_INPUT_FORMATTER.format(new Date());

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return DATE_INPUT_FORMATTER.format(new Date());
  return DATE_INPUT_FORMATTER.format(date);
}

export function formatRelativeTime(value) {
  return formatAge(value);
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
  return SYSTEM_REASON_LABELS[code] || REPORT_REASON_LABELS[code] || titleCase(code);
}

export function formatSubjectType(type) {
  const normalized = String(type || "");
  if (normalized === "main_dm_message") return "Main DM";
  if (normalized === "verse_dm_message") return "Verse DM";
  if (normalized === "verse_chat_message") return "Verse Chat";
  if (normalized === "user_profile") return "User Profile";
  if (normalized === "verse_profile") return "Verse Profile";
  if (normalized === "board_cover") return "Board Cover";
  if (normalized === "verse_visual") return "Verse Visual";
  if (normalized === "verse_resource") return "Verse Resource";
  if (normalized === "main_group_avatar") return "Group Avatar";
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

/**
 * A count, or an honest statement that there isn't one.
 *
 * R3 / F-27. `formatCount(undefined)` is `"0"`, which is how "Active reports"
 * on User Detail showed a confident zero whenever the number had not been
 * loaded — a deep link, a refresh or a Back navigation. A count that could not
 * be read and a count of nothing are different answers about a user's standing,
 * and a moderator acts differently on each.
 *
 * @returns {{ text: string, known: boolean }}
 */
export function describeCount(value, { unavailableLabel = "unavailable" } = {}) {
  if (value === null || value === undefined || value === "") {
    return { text: unavailableLabel, known: false };
  }
  const count = Number(value);
  if (!Number.isFinite(count)) return { text: unavailableLabel, known: false };
  return { text: formatCount(count), known: true };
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
