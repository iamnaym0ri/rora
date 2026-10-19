/**
 * MAIN-B5 §1.5 (C5-1.5): the failure details "Report bug" attaches.
 *
 * When a comment, reply, edit or message send turns red, the member can tap
 * "Report bug". The client sends what it knows about that one failed operation
 * — never what the member wrote. The existing bug-report policy keeps client
 * context to shapes and bounded identifiers (`client_context` is strict and the
 * route is reduced to its pattern), so no comment, reply or message text is
 * accepted here: every field is a closed vocabulary, a bounded identifier or a
 * number.
 *
 * The server composes the report's title and description from these fields, so
 * a failure report needs no typing, and stores the structured object in
 * `bug_reports.attachments.failure` for triage.
 */
import { z } from "zod";
import { BUG_CATEGORIES } from "../../moderationArch/shared/contracts.js";

export const DELIVERY_FAILURE_OPERATIONS = Object.freeze([
  "comment_create",
  "comment_edit",
  "reply_create",
  "reply_edit",
  "discussion_message",
  "main_message",
  "message_attachments",
  "share",
  "other",
]);

const MESSAGE_OPERATIONS = new Set(["main_message", "message_attachments", "share"]);
const OPERATION_LABELS = Object.freeze({
  comment_create: "new comment",
  comment_edit: "comment edit",
  reply_create: "reply",
  reply_edit: "reply edit",
  discussion_message: "discussion message",
  main_message: "message",
  message_attachments: "message attachments",
  share: "share",
  other: "action",
});

const token = (max) => z.string().min(1).max(max).regex(/^[A-Za-z0-9_.:-]+$/, "letters, digits and _ . : - only");

export const deliveryFailureSchema = z.object({
  operationType: z.enum(DELIVERY_FAILURE_OPERATIONS),
  // The reliable-action operation id the failed attempt used (C5-1.4). Also the
  // idempotency key: one report per account per failed operation.
  operationId: token(128),
  // Where it happened, as a route-shaped surface key ("joined_feed.comments").
  surface: token(64),
  errorClass: z.enum(["network", "timeout", "offline", "server", "rejected", "uncertain", "client"]),
  outcome: z.enum(["failed", "uncertain"]).optional(),
  httpStatus: z.number().int().min(100).max(599).optional(),
  errorCode: token(64).optional(),
  attempts: z.number().int().min(0).max(50).optional(),
  appVersion: token(32),
  buildId: token(64).optional(),
  platform: z.enum(["ios", "android", "web"]),
  // What the operation acted on, by id only.
  targetType: z.enum(["post", "comment", "reply", "message", "thread", "work"]).optional(),
  targetId: token(64).optional(),
  occurredAt: z.string().max(40).regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/, "ISO-8601 UTC").optional(),
}).strict();

/** Title, description, category and area the server writes for a failure report. */
export function composeFailureBugReport(failure) {
  const label = OPERATION_LABELS[failure.operationType] || "action";
  const lines = [
    `A ${label} could not be delivered and the member reported it from the app.`,
    `Surface: ${failure.surface}`,
    `Outcome: ${failure.outcome || "failed"} (${failure.errorClass}${failure.httpStatus ? `, HTTP ${failure.httpStatus}` : ""})`,
    `Operation: ${failure.operationType} ${failure.operationId}${failure.attempts != null ? ` after ${failure.attempts} attempt(s)` : ""}`,
    `App: ${failure.platform} ${failure.appVersion}${failure.buildId ? ` (${failure.buildId})` : ""}`,
    "Member content is not attached (bug-report policy). Full details are in attachments.failure.",
  ];
  return {
    title: `Delivery failed: ${label} (${failure.surface})`.slice(0, 200),
    description: lines.join("\n").slice(0, 5000),
    category: MESSAGE_OPERATIONS.has(failure.operationType) ? BUG_CATEGORIES.DM_FAILURE : BUG_CATEGORIES.FEATURE_BROKEN,
    affectedArea: failure.surface.slice(0, 200),
  };
}
