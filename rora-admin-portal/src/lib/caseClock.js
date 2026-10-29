// CHILD-SAFETY-L1: the report-pending clock on child-safety cases.
//
// A case is report-pending while it awaits an external report nobody has
// recorded yet (the API's `reportPending`, mirrored here for older payloads).
// The clock is the case's age since it opened. It is a prompt, not a legal
// deadline: 18 U.S.C. 2258A asks for a report as soon as reasonably possible,
// so the badge escalates after a day rather than counting down to one.
export const ATTENTION_AFTER_MS = 24 * 60 * 60 * 1000;

export function isReportPending(row) {
  if (!row) return false;
  if (typeof row.reportPending === "boolean") return row.reportPending;
  return row.state === "awaiting_external_report" && row.external_report_status === "not_reported";
}

/** "45m", "3h 12m", "2d 4h" from a start time; null when the start is unreadable. */
export function caseAge(since, now = Date.now()) {
  const start = Date.parse(since || "");
  if (!Number.isFinite(start)) return null;
  const ms = Math.max(0, now - start);
  const minutes = Math.floor(ms / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const label = days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  return { ms, label, attention: ms >= ATTENTION_AFTER_MS };
}

/** What the Subject column says. A blocked upload has no content to open. */
export function caseSubjectLabel(row) {
  if (row?.subject_type === "upload_admission" || row?.subjectKind === "blocked_upload") {
    return `Blocked upload (known-content match) · evidence ${row.subject_id}`;
  }
  return `${row?.subject_type}:${row?.subject_id}`;
}

/** The owner-alert delivery state of a blocked-upload case (iMac review PS-SAFE-API-712). */
export function ownerAlertLabel(alert) {
  if (!alert) return "";
  if (alert.state === "sent") return "Owner alert sent";
  if (alert.state === "failed") return `Owner alert FAILED after ${alert.attempts ?? "?"} attempts: report from this case`;
  if (alert.state === "pending") return `Owner alert pending (${alert.attempts ?? 0} attempts so far)`;
  return "Owner alert state unknown";
}
