// Owner-run case log primitives. No mailbox, network, AI, or content fetching.
// Store only references here; evidence/correspondence stays in restricted stores.
import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const categories = new Set(["intimate_image", "privacy", "birthday", "underage", "copyright", "safety", "support"]);
const instant = value => {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error("A recorded receipt timestamp is required");
  return new Date(value).toISOString();
};
const reference = value => {
  if (typeof value !== "string" || !value.trim() || value.length > 300 || /[\r\n]/.test(value)) throw new Error("Use a short restricted-store reference");
  return value.trim();
};
export function intakeCase({ category, receivedAt, messageRef, contactRef }, now = new Date()) {
  if (!categories.has(category)) throw new Error("Unknown case category");
  const received = instant(receivedAt);
  if (Date.parse(received) > now.getTime()) throw new Error("Receipt cannot be in the future");
  return {
    reference: `RORA-${randomUUID()}`, category, receivedAt: received,
    messageRef: reference(messageRef), contactRef: reference(contactRef),
    responder: "naym0ri", status: "review", verification: "not_assessed", deadline: null,
    events: [{ action: "received", at: now.toISOString() }],
  };
}
export function qualifyRemoval(item, { validReceivedAt, decisionRef }, now = new Date()) {
  if (item.category !== "intimate_image" || item.status === "closed") throw new Error("Not an open intimate-image request");
  const received = instant(validReceivedAt);
  if (Date.parse(received) < Date.parse(item.receivedAt) || Date.parse(received) > now.getTime()) throw new Error("Use the actual valid-notice receipt time");
  const deadline = new Date(Date.parse(received) + 48 * 60 * 60 * 1000).toISOString();
  // Re-review or later correspondence cannot restart an established clock.
  if (item.deadline && deadline > item.deadline) throw new Error("The removal deadline cannot be extended");
  return { ...item, verification: "valid_covered_request", validReceivedAt: received, deadline,
    events: [...item.events, { action: "qualified_removal", at: now.toISOString(), evidenceRef: reference(decisionRef) }] };
}
export function setRightsDeadline(item, { deadline, basisRef }, now = new Date()) {
  if (item.category !== "privacy" || item.status === "closed") throw new Error("Not an open privacy request");
  const at = instant(deadline);
  if (Date.parse(at) < Date.parse(item.receivedAt)) throw new Error("Deadline predates receipt");
  // Operator chooses the applicable rule; no universal jurisdiction assumption.
  return { ...item, deadline: at, events: [...item.events, { action: "rights_deadline", at: now.toISOString(), evidenceRef: reference(basisRef) }] };
}
export function responseDraft(item, kind) {
  const messages = {
    receipt: `We received your request, reference ${item.reference}. It is being reviewed. Do not send passwords, verification codes or copies of intimate or illegal imagery.`,
    missing: `For ${item.reference}, we need limited additional information to locate the material or assess your request. Your safety report remains under review. You do not need an account.`,
    outcome: `For ${item.reference}, our decision and action are described in the accompanying response. You can reply with this reference to request review. Applicable regulator and legal remedies remain available.`,
  };
  if (!messages[kind]) throw new Error("Unknown response template");
  return { reference: item.reference, contactRef: item.contactRef, subject: `Rora request ${item.reference}`, body: messages[kind], state: "draft_not_sent" };
}
export function closeCase(item, { outcomeRef, responseRef, reviewAt, removalRef, copiesRef }, now = new Date()) {
  if (item.status === "closed") throw new Error("Case already closed");
  if (item.finding?.startsWith("confirmed_") && (!item.closureRequestId || !removalRef || !copiesRef)) throw new Error("Underage closure and controlled-copy evidence are required");
  if (item.verification === "valid_covered_request" && (!removalRef || !copiesRef)) throw new Error("Removal and known-copy evidence are required before closure");
  const review = instant(reviewAt);
  if (Date.parse(review) <= now.getTime()) throw new Error("Set a future retention review date");
  const event = { action: "closed", at: now.toISOString(), outcomeRef: reference(outcomeRef), responseRef: reference(responseRef) };
  if (removalRef) event.removalRef = reference(removalRef);
  if (copiesRef) event.copiesRef = reference(copiesRef);
  return { ...item, status: "closed", closedAt: now.toISOString(), reviewAt: review,
    overdueAtClosure: Boolean(item.deadline && now.toISOString() > item.deadline), events: [...item.events, event] };
}
export function dueCases(items, now = new Date()) {
  return items.filter(item => item.status !== "closed").map(item => ({ reference: item.reference, category: item.category,
    deadline: item.deadline, needsDeadlineReview: ["intimate_image", "privacy", "underage", "safety"].includes(item.category) && !item.deadline,
    overdue: Boolean(item.deadline && Date.parse(item.deadline) <= now.getTime()) }));
}

// Append-only snapshots with restrictive permissions. The owner must place the
// directory on encrypted storage outside the repository; no default destination.
export async function appendCaseSnapshot(directory, item) {
  if (!path.isAbsolute(directory)) throw new Error("Use an explicit absolute restricted case directory");
  const repository = fileURLToPath(new URL("../../", import.meta.url));
  if (path.resolve(directory).startsWith(repository)) throw new Error("Keep private cases outside the repository");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const directoryStat = await stat(directory);
  if ((directoryStat.mode & 0o077) !== 0) throw new Error("Case directory must be accessible only to its owner");
  const file = path.join(directory, "cases.jsonl");
  const handle = await open(file, "a", 0o600);
  try {
    if (((await handle.stat()).mode & 0o077) !== 0) throw new Error("Case log must be accessible only to its owner");
    await handle.writeFile(`${JSON.stringify(item)}\n`); await handle.sync();
  } finally { await handle.close(); }
  return file;
}
export async function readCaseSnapshots(directory) {
  const lines = (await readFile(path.join(directory, "cases.jsonl"), "utf8")).trim();
  return lines ? lines.split("\n").map(line => JSON.parse(line)) : [];
}

// Call only from the operator's restricted case process, never from report intake
// or a public request body. A report creates a review; it is not an age finding.
export async function applyUnderageFinding(item, { finding, userId, evidenceRef, assessmentRef, nextReviewAt }, authority, now = new Date()) {
  if (item.category !== "underage" || item.status === "closed") throw new Error("Not an open underage review");
  if (!["inconclusive", "not_underage", "confirmed_under_13", "confirmed_under_16"].includes(finding)) throw new Error("Record a reviewed finding");
  const evidence = reference(evidenceRef), assessment = reference(assessmentRef);
  const nextReview = instant(nextReviewAt);
  if (Date.parse(nextReview) <= now.getTime()) throw new Error("Set the next review time");
  let restrictionRef = item.restrictionRef || null;
  if (finding.startsWith("confirmed_")) {
    if (!Number.isSafeInteger(userId) || userId <= 0) throw new Error("Locate the account before enforcement");
    restrictionRef = await authority.holdAccount(userId, finding);
    if (!restrictionRef) throw new Error("Account restriction was not persisted");
  }
  // An inconclusive/reversed finding never silently lifts an existing hold;
  // correction requires the separately authorized, reference-bound review.
  return { ...item, finding, userId, restrictionRef, nextReviewAt: nextReview, verification: "operator_reviewed",
    childHandling: finding === "confirmed_under_13" ? "prompt_child_privacy_and_local_law_review" : "eligibility_review",
    events: [...item.events, { action: "age_finding", finding, evidenceRef: evidence, assessmentRef: assessment, at: now.toISOString() }] };
}
export async function closeReviewedUnderageAccount(item, { localRequirementsRef, preservationRef, noticeReviewRef }, authority, now = new Date()) {
  if (item.status === "closed" || !["confirmed_under_13", "confirmed_under_16"].includes(item.finding) || !item.restrictionRef) throw new Error("A persisted reviewed underage restriction is required");
  const event = { action: "underage_closure_queued", at: now.toISOString(), localRequirementsRef: reference(localRequirementsRef),
    preservationRef: reference(preservationRef), noticeReviewRef: reference(noticeReviewRef) };
  const requestId = await authority.closeAccount(item.userId, item.restrictionRef, item.reference);
  if (!requestId) throw new Error("Underage closure was not persisted");
  // Queued is not erased. Record actual controlled-copy/worker evidence before
  // closing the case; the ordinary 30-day voluntary recovery rule does not apply.
  return { ...item, closureRequestId: requestId, status: "enforcement_pending", events: [...item.events, { ...event, requestId }] };
}
