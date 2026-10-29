// MANUAL CYBERTIPLINE REPORTER (the reporter in use until an automated one is approved)
// ============================================================================
// It makes no external call. A known-content match opens a child-safety case in
// `awaiting_external_report` with `external_report_status = 'not_reported'`:
// that pair is the case's `report_pending` state. The owner files the report
// with NCMEC's CyberTipline (registered ESP account, or the public form until
// the registration exists) and records the NCMEC report ID through the existing
// root/admin path `record_child_safety_report_v1` (portal: child-safety case →
// record external report), which moves the case to `reported`.
//
// The automated slot (PhotoDNA's reporting API, or the NCMEC ESP API through
// moderationArch/childSafety/childSafetyReportingService.js) replaces this
// reporter later behind the same interface.
export const MANUAL_CYBERTIPLINE_ID = "manual-cybertipline";
export const REPORT_PENDING = "report_pending";

export function createManualCyberTiplineReporter() {
  return Object.freeze({
    id: MANUAL_CYBERTIPLINE_ID,
    mode: "manual",
    async file(caseRecord) {
      return {
        state: REPORT_PENDING,
        provider: MANUAL_CYBERTIPLINE_ID,
        caseReference: caseRecord?.caseReference ?? null,
        action: "owner_files_cybertipline_report_and_records_reference",
      };
    },
  });
}
