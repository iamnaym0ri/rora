// ONE TIMESTAMP AUTHORITY.
//
// R1 / F-25. The portal rendered timestamps two ways: `formatDateTime` in
// `format.js` produced `Sep 06, 2026, 01:02 PM` via `Intl`, while Incidents,
// Automation and Verses called `new Date(x).toLocaleString()` directly and
// produced `9/6/2026, 1:05:59 PM`. Both formats appeared on the same page, and
// neither ever said which timezone it meant — the `Intl` formatter was
// constructed with no `timeZone`, so every time in the portal was
// browser-local and unlabelled.
//
// An operator reading an audit trail, correlating a run with a log line, or
// handing a timestamp to somebody in another timezone needs to know what they
// are reading. So:
//
//   · one format, everywhere
//   · the zone is always named
//   · the exact ISO instant is always available on inspection
//   · relative freshness never appears without an absolute reference
//   · missing and invalid are DIFFERENT answers, and neither is "now"

const RESOLVED_ZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
  } catch {
    return "local time";
  }
})();

/** A short zone label — "BST", "UTC+2" — for the rendered string. */
const ZONE_ABBREVIATION = (() => {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZoneName: "short" }).formatToParts(new Date());
    return parts.find((part) => part.type === "timeZoneName")?.value || RESOLVED_ZONE;
  } catch {
    return RESOLVED_ZONE;
  }
})();

const ABSOLUTE = new Intl.DateTimeFormat("en-GB", {
  year: "numeric", month: "short", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});

const ABSOLUTE_WITH_SECONDS = new Intl.DateTimeFormat("en-GB", {
  year: "numeric", month: "short", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
});

export const PORTAL_TIME_ZONE = RESOLVED_ZONE;
export const PORTAL_TIME_ZONE_LABEL = ZONE_ABBREVIATION;

/**
 * Parse anything the API might send into a Date, distinguishing the two
 * failure modes a reader needs to tell apart.
 *
 * @returns {{ kind: "valid"|"absent"|"invalid", date: Date|null }}
 */
export function parseInstant(value) {
  if (value === null || value === undefined || value === "") return { kind: "absent", date: null };
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return { kind: "invalid", date: null };
  return { kind: "valid", date };
}

/**
 * The rendered form. Always carries the zone, because an unlabelled local time
 * is a number somebody will misread across a handover.
 */
export function formatInstant(value, { seconds = false, absentLabel = "Never", invalidLabel = "Unreadable timestamp" } = {}) {
  const parsed = parseInstant(value);
  if (parsed.kind === "absent") return absentLabel;
  if (parsed.kind === "invalid") return invalidLabel;
  const formatter = seconds ? ABSOLUTE_WITH_SECONDS : ABSOLUTE;
  return `${formatter.format(parsed.date)} ${ZONE_ABBREVIATION}`;
}

/** The exact instant, for inspection. Unambiguous everywhere. */
export function isoInstant(value) {
  const parsed = parseInstant(value);
  return parsed.kind === "valid" ? parsed.date.toISOString() : "";
}

/**
 * Age, in the compact form the queue and freshness indicators use.
 *
 * Never rendered alone: every caller pairs it with the absolute time, because
 * "12m" with no reference is unusable the moment a page has been open a while.
 */
export function formatAge(value) {
  const parsed = parseInstant(value);
  if (parsed.kind !== "valid") return parsed.kind === "absent" ? "—" : "?";
  const seconds = Math.max(0, Math.round((Date.now() - parsed.date.getTime()) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

/** The title text that accompanies every rendered timestamp. */
export function instantTitle(value) {
  const parsed = parseInstant(value);
  if (parsed.kind === "absent") return "No timestamp recorded";
  if (parsed.kind === "invalid") return `The server sent a value this portal cannot read as a time: ${String(value)}`;
  return `${parsed.date.toISOString()} — shown in ${RESOLVED_ZONE}`;
}
