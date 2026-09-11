// Channel Hub Switchboard — deterministic composer/attachment scenes (R4B §15).
//
// Each scene is built by mapping a controller-shaped view model through the
// production presentation adapter, so scenes can never drift from real output.
// No real signed URL, bucket/object key, credential, hash, stage/action id, or
// production coordinate appears — only safe display fields the adapter emits.
// The harness renders these; the browser suite drives the interactive flows.

import {
  RELIABLE_SEND_PHASE,
  ATTACHMENT_STAGE_PHASE,
} from "../../runtime/send/reliableSendController.js";
import {
  mapComposerViewModel,
  mapCommittedAttachment,
} from "../../runtime/send/composerPresentationAdapter.js";

const SCOPE = { verseId: 5, roomId: 6, channelId: 7 };
const FAKE_MSG = "11111111-1111-4111-8111-111111111111";
const FAKE_ATT = "22222222-2222-4222-8222-222222222222";

function rawVm(overrides = {}) {
  return {
    version: 1,
    phase: RELIABLE_SEND_PHASE.IDLE,
    scope: { ...SCOPE },
    draft: { text: "", replyToMessageId: null, attachments: [] },
    canSubmit: false,
    offline: false,
    sendControl: { truth: "honestly_unavailable", event: "send", reason: "A valid draft and settled prior action are required." },
    retryControl: { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
    attachControl: { truth: "real", event: "attach", reason: null },
    pendingMessage: null,
    receipt: null,
    acceptedStatus: null,
    failure: null,
    attemptCount: 0,
    ...overrides,
  };
}

// A draft-attachment entry in controller shape (stageId/expiresAt are dropped by
// the adapter — included here only to prove the adapter never leaks them).
function draftAttachment(phase, extra = {}) {
  return {
    phase,
    name: extra.name || "diagram.png",
    mimeType: extra.mimeType || "image/png",
    sizeBytes: extra.sizeBytes || 204800,
    progress: extra.progress ?? 0,
    stageId: "99999999-9999-4999-8999-999999999999",
    expiresAt: "2026-07-22T00:00:00.000Z",
    failure: extra.failure || null,
  };
}

function textReady(text) {
  return rawVm({
    draft: { text, replyToMessageId: null, attachments: [] },
    canSubmit: true,
    sendControl: { truth: "real", event: "send", reason: null },
  });
}

function withFailure(category, { retryable, ambiguous, retryAfterMs = null, phase }) {
  return rawVm({
    phase,
    draft: { text: "hello there", replyToMessageId: null, attachments: [] },
    retryControl: retryable && !retryAfterMs
      ? { truth: "real", event: "retry", reason: null }
      : { truth: "honestly_unavailable", event: null, reason: "No retryable send is ready." },
    failure: {
      category, retryable, ambiguous,
      retryAfterMs,
      delivery: ambiguous ? "unknown" : "not_sent",
      reason: ambiguous ? "Delivery is uncertain. Retry uses the same protected send identity." : "The message was not sent.",
    },
  });
}

function pending(phase, delivery) {
  return rawVm({
    phase,
    draft: { text: "hello there", replyToMessageId: null, attachments: [] },
    pendingMessage: { text: "hello there", replyToMessageId: null, delivery },
    receipt: phase === RELIABLE_SEND_PHASE.SUBMITTING ? null : { messageId: FAKE_MSG, status: "created" },
    attemptCount: 1,
  });
}

const committedAttachment = mapCommittedAttachment({
  id: FAKE_ATT, name: "field-notes.pdf", mediaClass: "document", mimeType: "application/pdf", sizeBytes: 480200, access: { available: true },
});

function stageMessage(overrides = {}) {
  return {
    id: FAKE_MSG, roomId: 6, channelId: 7, createdAt: "2026-07-22T14:20:00.000Z",
    safeText: "Sharing the field notes.", author: { subaccountId: 3, displayName: "Ari" },
    ...overrides,
  };
}

function longString(base, n) { return base.repeat(n); }

// -- the 30 scenes ----------------------------------------------------------
const SCENES = [
  { id: "01_empty_draft_send_disabled", title: "Empty draft / Send disabled", kind: "composer", composer: mapComposerViewModel(rawVm()) },
  { id: "02_text_draft_ready", title: "Text draft ready", kind: "composer", composer: mapComposerViewModel(textReady("Ready to send this.")) },
  { id: "03_attachment_only_ready", title: "Attachment-only verified ready", kind: "composer", composer: mapComposerViewModel(rawVm({ canSubmit: true, sendControl: { truth: "real", event: "send", reason: null }, draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.READY)] } })) },
  { id: "04_text_and_attachment_ready", title: "Text + attachment ready", kind: "composer", composer: mapComposerViewModel(rawVm({ canSubmit: true, sendControl: { truth: "real", event: "send", reason: null }, draft: { text: "Here is the diagram.", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.READY)] } })) },
  { id: "05_uploading_real_progress", title: "Uploading — real bounded progress", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.STAGING, { progress: 0.45 })] } })) },
  { id: "06_verifying_indeterminate", title: "Verifying — indeterminate", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.VERIFYING)] } })) },
  { id: "07_local_type_rejection", title: "Local type rejection", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.TERMINAL_REJECTION, { name: "malware.exe", mimeType: "application/x-msdownload", failure: { category: "attachment_type_unsupported", retryable: false } })] } })) },
  { id: "08_server_terminal_rejection", title: "Server terminal rejection", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.TERMINAL_REJECTION, { failure: { category: "attachment_rejected", retryable: false } })] } })) },
  { id: "09_staging_retryable_failure", title: "Staging retryable failure", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.RETRYABLE_FAILURE, { failure: { category: "attachment_storage_unavailable", retryable: true } })] } })) },
  { id: "10_dispatch_unconfirmed", title: "Dispatch unconfirmed", kind: "composer", composer: mapComposerViewModel(pending(RELIABLE_SEND_PHASE.SUBMITTING, "dispatch_unconfirmed")) },
  { id: "11_accepted_created_reconciling", title: "Accepted created / reconciling", kind: "composer", composer: mapComposerViewModel(pending(RELIABLE_SEND_PHASE.RECONCILING, "sent_reconciling")) },
  { id: "12_accepted_replayed_reconciling", title: "Accepted replayed / reconciling", kind: "composer", composer: mapComposerViewModel(rawVm({ phase: RELIABLE_SEND_PHASE.ACCEPTED_REPLAYED, pendingMessage: { text: "hello there", replyToMessageId: null, delivery: "sent_reconciling" }, receipt: { messageId: FAKE_MSG, status: "duplicate" }, attemptCount: 2 })) },
  { id: "13_settled", title: "Canonical reconciliation / settled", kind: "composer", composer: mapComposerViewModel(rawVm({ phase: RELIABLE_SEND_PHASE.SETTLED, receipt: { messageId: FAKE_MSG, status: "created" } })) },
  { id: "14_known_not_sent", title: "Known not sent", kind: "composer", composer: mapComposerViewModel(withFailure("temporary_unavailable", { retryable: true, ambiguous: false, phase: RELIABLE_SEND_PHASE.FAILED_RETRYABLE })) },
  { id: "15_ambiguous_delivery", title: "Ambiguous delivery", kind: "composer", composer: mapComposerViewModel(withFailure("network_ambiguous", { retryable: true, ambiguous: true, phase: RELIABLE_SEND_PHASE.FAILED_RETRYABLE })) },
  { id: "16_retry_after_waiting", title: "Retry-After waiting", kind: "composer", composer: mapComposerViewModel(withFailure("rate_limited", { retryable: true, ambiguous: false, retryAfterMs: 8000, phase: RELIABLE_SEND_PHASE.FAILED_RETRYABLE })) },
  { id: "17_retrying_same_action", title: "Retrying same action", kind: "composer", composer: mapComposerViewModel(rawVm({ phase: RELIABLE_SEND_PHASE.SUBMITTING, pendingMessage: { text: "hello there", replyToMessageId: null, delivery: "dispatch_unconfirmed" }, attemptCount: 2 })) },
  { id: "18_offline_before_dispatch", title: "Offline before dispatch", kind: "composer", composer: mapComposerViewModel(rawVm({ phase: RELIABLE_SEND_PHASE.OFFLINE_BLOCKED, offline: true, sendControl: { truth: "honestly_unavailable", event: "send", reason: "A valid draft and settled prior action are required." }, draft: { text: "queued while offline", replyToMessageId: null, attachments: [] }, failure: { category: "offline_before_dispatch", retryable: true, ambiguous: false, retryAfterMs: null, delivery: "not_sent", reason: "Offline — this message was not sent." } })) },
  { id: "19_disconnect_after_dispatch", title: "Disconnect after dispatch", kind: "composer", composer: mapComposerViewModel(rawVm({ phase: RELIABLE_SEND_PHASE.OFFLINE_BLOCKED, offline: true, failure: { category: "offline_after_dispatch", retryable: true, ambiguous: true, retryAfterMs: null, delivery: "unknown", reason: "Connection changed after dispatch; delivery is uncertain." } })) },
  { id: "20_local_cancellation", title: "Local cancellation", kind: "composer", composer: mapComposerViewModel(rawVm({ phase: RELIABLE_SEND_PHASE.CANCELLED, failure: { category: "cancelled_local", retryable: false, ambiguous: false, retryAfterMs: null, delivery: "not_sent", reason: "Sending was cancelled locally." } })) },
  { id: "21_abandoned_cleanup_pending", title: "Abandoned / cleanup pending", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: "", replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.ABANDONED_CLEANUP_PENDING)] } })) },
  { id: "22_posting_disabled", title: "Posting disabled / read-only", kind: "composer", composer: mapComposerViewModel(rawVm({ sendControl: { truth: "honestly_unavailable", event: null, reason: "Posting is unavailable for this channel." }, attachControl: { truth: "honestly_unavailable", event: null, reason: "Private attachment staging is unavailable for this channel." } })) },
  { id: "23_canonical_message_with_attachment", title: "Canonical message with attachment descriptor", kind: "stage", stage: { verseId: 5, roomId: 6, channelId: 7, messages: [stageMessage({ attachment: committedAttachment })] } },
  { id: "24_attachment_access_states", title: "Attachment access loading / failure", kind: "flow", stage: { verseId: 5, roomId: 6, channelId: 7, messages: [stageMessage({ attachment: committedAttachment })] }, accessState: { [FAKE_ATT]: "loading" }, altAccessState: { [FAKE_ATT]: "error" } },
  { id: "25_target_switch_separate_draft", title: "Target switch with separate drafts", kind: "flow", composerA: mapComposerViewModel(textReady("Channel A draft")), composerB: mapComposerViewModel(textReady("Channel B draft")) },
  { id: "26_account_switch_isolation", title: "Account/Verse/presentation switch isolation", kind: "flow", before: mapComposerViewModel(pending(RELIABLE_SEND_PHASE.RECONCILING, "sent_reconciling")), after: mapComposerViewModel(rawVm()), note: "After an account/Verse switch no prior pending/draft may appear." },
  { id: "27_dense_wall_active_composer", title: "30-channel dense wall with active composer", kind: "stage", channelCount: 30, composer: mapComposerViewModel(textReady("Talking in a busy Verse.")) },
  { id: "28_long_content_wrapping", title: "Long filename / text / error wrapping", kind: "composer", composer: mapComposerViewModel(rawVm({ draft: { text: longString("supercalifragilistic ", 30), replyToMessageId: null, attachments: [draftAttachment(ATTACHMENT_STAGE_PHASE.READY, { name: `${longString("really-long-filename-segment-", 6)}.png` })] } })) },
  { id: "29_phone_keyboard_focus", title: "Phone keyboard / focus composition", kind: "flow", viewport: { width: 390, height: 780 }, composer: mapComposerViewModel(textReady("Typing on a phone.")) },
  { id: "30_presentation_unavailable_no_sender", title: "Presentation unavailable / no sender mounted", kind: "flow", note: "When canonical presentation authority is unavailable, neither Switchboard nor a historical Channel Hub sender is mounted." },
];

export const composerScenes = Object.freeze(SCENES.map((s) => Object.freeze(s)));
export const composerSceneIds = Object.freeze(composerScenes.map((s) => s.id));
export const __fixtureMeta = Object.freeze({ SCOPE, FAKE_MSG, FAKE_ATT });
