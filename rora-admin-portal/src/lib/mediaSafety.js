// Media safety in the portal (backend contract §2, §4.3).
//
// One restricted child-safety set, mirrored from
// backend-logic/moderationArch/shared/contracts.js (CHILD_SAFETY_RESTRICTED_CODES).
// The server enforces it; the portal only explains it so an operator is not
// left guessing why an action was refused.

export const CHILD_SAFETY_RESTRICTED_CODES = Object.freeze(new Set([
  "csam",
  "child_grooming",
  "csam_match",
  "child_safety_match",
  "csam_uncertain",
  "csam_suspected_derived",
  "child_safety_review_priority",
]));

export const LEGACY_DERIVED_LABEL = "Legacy general-classifier suspicion — not a specialist match";

/** Human labels for system-emitted codes. Everything else is title-cased. */
export const SYSTEM_REASON_LABELS = Object.freeze({
  violent_imagery: "Violent imagery",
  screening_unavailable: "Screening unavailable (not a finding)",
  coverage_incomplete: "Screening incomplete (not a finding)",
  unsupported_media_class: "No automated check for this file type",
  required_capability_unavailable: "Required check unavailable (not a finding)",
  external_media_unverified: "Outside media link — unverified",
  child_safety_review_priority: "Child-safety priority (restricted)",
  csam_match: "Specialist known-material match (restricted)",
  child_safety_match: "Known-content match at upload (restricted)",
  csam_uncertain: "Child-safety uncertain (restricted)",
  csam_suspected_derived: LEGACY_DERIVED_LABEL,
  csam: "Child-safety report (restricted)",
});

export function reasonCodesOf(item) {
  const codes = item?.reason_codes;
  return Array.isArray(codes) ? codes.map(String) : [];
}

export function isChildSafetyRestricted(item) {
  return reasonCodesOf(item).some((code) => CHILD_SAFETY_RESTRICTED_CODES.has(code));
}

/**
 * Whether the signed-in operator may LOWER (clear/restore) a restricted item.
 * The server's rule: a safety operator (admin or root) — the same tier that may
 * resolve a child-safety case. An open case blocks every tier until resolved.
 */
export function maySafetyOperate(can) {
  return typeof can === "function" && can("resolve_child_safety_case");
}

export const RESTRICTED_GUARD_MESSAGE =
  "Child-safety restricted. Only a safety operator (admin or root) can clear or restore this item, one at a time, and any open child-safety case must be resolved first. You can still quarantine or remove it.";

/** Server refusal codes from the decision guard, in words. */
export const GUARD_REFUSALS = Object.freeze({
  child_safety_restricted: RESTRICTED_GUARD_MESSAGE,
  child_safety_case_open: "This item has an open child-safety case. Resolve it in Safety first.",
  child_safety_single_decision_required: "Child-safety items are decided one at a time, not in a batch.",
  child_safety_state_unavailable: "Child-safety state could not be checked. Nothing was changed; try again.",
  reason_code_not_human_applicable: "That reason code is set only by a specialist check.",
  admission_decision_unavailable: "The media decision path is not available yet. Nothing was changed.",
  admission_revision_mismatch: "This item changed since you opened it. Reload and review the current version.",
});

/**
 * The admission stage of a queue item, for "checking" versus "awaiting a
 * person". Messages carry `metadata.admission` (written by the database with
 * the hold); posts carry `metadata.publicationGate`.
 */
export function admissionStageOf(item) {
  const metadata = item?.metadata && typeof item.metadata === "object" ? item.metadata : {};
  if (!metadata.admission && !metadata.publicationGate) return null;
  // Hold metadata is retained after a decision. The current state wins, as in
  // the server's describeAdmission; never label released/refused work checking.
  if (item?.visibility_state === "removed"
    || (item?.visibility_state === "visible" && item?.decision_state !== "pending_review")) return null;
  if (item?.visibility_state === "quarantined") return metadata.admission || metadata.publicationGate ? "awaiting_review" : null;
  if (item?.actioned_by) return "awaiting_review";
  const admission = metadata.admission;
  if (admission && typeof admission === "object") {
    if (admission.state === "failed") return null;
    if (admission.state === "checking") return "checking";
    if (admission.state === "awaiting_review") return "awaiting_review";
  }
  const gate = metadata.publicationGate;
  if (gate && gate.hold === true) {
    const codes = Array.isArray(gate.reasonCodes) ? gate.reasonCodes : [];
    // PS-FUNC-ADMIN-069: a Reader work held only for its attached files (awaiting_attached_file) is released by
    // the database when every file clears; it is checking, not a person's queue (server holdStageOf mirror).
    const automated = !codes.length
      && !["gate_error", "required_capability_unavailable"].includes(gate.operationalError)
      && ["uncertain_result", "provider_unavailable", "unsupported_format", "awaiting_attached_file"].includes(gate.holdReason);
    return automated ? "checking" : "awaiting_review";
  }
  return null;
}

export const ADMISSION_STAGE_LABEL = Object.freeze({
  checking: "Checking media (automated)",
  awaiting_review: "Awaiting human review",
});

const HOLD_REASON_LABEL = Object.freeze({
  provider_unavailable: "Not screened — screening unavailable",
  unsupported_format: "Not screened — no classifier for this format",
  uncertain_result: "Awaiting scan result",
  awaiting_human_review: "Sent for human review",
  awaiting_attached_file: "Waiting for its attached file check",
});

/** Shared queue/detail explanation; a historical hold alone is not current. */
export function holdReasonOf(item) {
  const stage = admissionStageOf(item);
  if (!stage) return null;
  const gate = item?.metadata?.publicationGate;
  if (!gate || gate.hold !== true) return ADMISSION_STAGE_LABEL[stage];
  const label = HOLD_REASON_LABEL[gate.holdReason] || gate.holdReason || "Held at publication";
  return `${label} · ${ADMISSION_STAGE_LABEL[stage]}`;
}

/** A child-safety case raised from the retired general-classifier path. */
export function isLegacyDerivedCase(row) {
  const ref = String(row?.assessment_ref || "");
  return ref.startsWith("automated:") && ref.includes("csam_suspected_derived");
}

// ─── Held media (media admissions; GET /held-media) ─────────────────────────

/** Every admission subject type (the ledger's CHECK). */
export const HELD_MEDIA_SUBJECT_TYPES = Object.freeze([
  "post", "comment", "seed_asset", "main_dm_message", "verse_dm_message", "verse_chat_message",
  "user_profile", "verse_profile", "board_cover", "verse_visual", "verse_resource", "main_group_avatar",
]);

export const HELD_MEDIA_VIEW_LABEL = Object.freeze({
  open: "Waiting (all)",
  awaiting_review: "Awaiting a person",
  checking: "Automated check overdue",
});

/** What the portal says for an item's stage. */
export function heldStageLabel(item) {
  if (item?.stage === "automated") return item?.longRunning ? "Automated check overdue" : "Checking media (automated)";
  return "Awaiting human review";
}

/** The live field a slot admission installs on release, in words. */
export function heldTargetLabel(item) {
  const target = item?.target;
  if (!target?.table) return item?.slot ? "Pending slot" : "Message or post media";
  const field = target.field ? ` · ${target.field}` : "";
  return `${target.table}${field}`;
}

/** Waiting time, coarse. */
export function formatWaiting(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s < 0) return "—";
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
  if (s < 172800) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}

/** Refusals from POST /held-media/:id/decision, in words. */
export const HELD_DECISION_REFUSALS = Object.freeze({
  ...GUARD_REFUSALS,
  restricted_review_required: RESTRICTED_GUARD_MESSAGE,
  review_conflict: "This item changed since you opened it. Reload and review the current version.",
  revision_required: "This item changed since you opened it. Reload and review the current version.",
  moderator_session_required: "Your session has ended. Sign in again; nothing was changed.",
  restore_scope_forbidden: "This item was decided by a higher tier. Only that tier can clear it.",
  admission_not_released: "Your decision was recorded, but the item could not be released (the owner or slot changed). Reload.",
  admission_not_found: "This held item no longer exists.",
  invalid_review_action: "Choose clear, keep held or refuse.",
  review_note_too_long: "The note is longer than 2000 characters.",
  held_media_unavailable: "Held media could not be read. Nothing was changed; try again.",
  admission_decision_failed: "The decision could not be recorded. Nothing was changed; try again.",
});
