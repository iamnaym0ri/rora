// Owner-run case log primitives. No mailbox, network, AI, or content fetching.
// Store only references here; evidence/correspondence stays in restricted stores.
import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, stat, lstat, rename, rmdir, unlink } from "node:fs/promises";
import { privateCaseDirectory } from './privacyResponse.js';
import path from "node:path";
import { fileURLToPath } from "node:url";

const boundedCaseCategories = ['privacy','copyright','intimate_image','underage','safety','birthday'];
const closedPolicies = ['closed_rights_v1','closed_copyright_v1','closed_safety_v1'];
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
export function closeCase(item, { outcomeRef, responseRef, reviewAt, removalRef, copiesRef, minimizationRef, preservationRef, hold }, now = new Date()) {
  if (item.status === "closed") throw new Error("Case already closed");
  if (item.finding?.startsWith("confirmed_") && (!item.closureRequestId || !removalRef || !copiesRef)) throw new Error("Underage closure and controlled-copy evidence are required");
  if (item.verification === "valid_covered_request" && (!removalRef || !copiesRef)) throw new Error("Removal and known-copy evidence are required before closure");
  const review = instant(reviewAt ?? new Date(now.getTime() + 30 * 86400000).toISOString());
  if (boundedCaseCategories.includes(item.category) && Date.parse(review) > now.getTime() + 30 * 86400000) throw new Error("Review the closed rights record within 30 days of closure");
  if (Date.parse(review) <= now.getTime()) throw new Error("Set a future retention review date");
  const event = { action: "closed", at: now.toISOString(), outcomeRef: reference(outcomeRef), responseRef: reference(responseRef) };
  if (removalRef) event.removalRef = reference(removalRef);
  if (copiesRef) event.copiesRef = reference(copiesRef);
  if (boundedCaseCategories.includes(item.category)) {
    const minimization = reference(minimizationRef), preservation = reference(preservationRef);
    if (hold && (!hold.reference || Date.parse(instant(hold.reviewAt)) <= +now || Date.parse(instant(hold.until)) < Date.parse(hold.reviewAt))) throw new Error('A scoped future hold and review are required');
    return { reference: item.reference, category: item.category, receivedAt: item.receivedAt,
      status: 'closed', closedAt: now.toISOString(), reviewAt: review, responder:item.responder, overdueAtClosure:Boolean(item.deadline && item.deadline<now.toISOString()),
      expiresAt: new Date(Math.max(+now+90*86400000,item.reportedAt?Date.parse(item.reportedAt)+366*86400000:0)).toISOString(), retentionPolicy: item.category === 'copyright' ? 'closed_copyright_v1' : item.category === 'privacy' ? 'closed_rights_v1' : 'closed_safety_v1',
      ...(item.reportReference?{reportReference:reference(item.reportReference),reportedAt:instant(item.reportedAt)}:{}),
      outcomeRef: reference(outcomeRef), responseRef: reference(responseRef), minimizationRef: minimization,
      preservationRef: preservation, ...(item.reopenReasonRef ? { reopenReasonRef: item.reopenReasonRef, previousClosureAt: item.closedAt } : {}), ...(hold ? { hold: { reference: reference(hold.reference), reviewAt: instant(hold.reviewAt), until: instant(hold.until) } } : {}),
      events: [event] };
  }
  return { ...item, status: "closed", closedAt: now.toISOString(), reviewAt: review,
    ...(item.category === "privacy" ? { expiresAt: new Date(now.getTime() + 90 * 86400000).toISOString() } : {}),
    overdueAtClosure: Boolean(item.deadline && now.toISOString() > item.deadline), events: [...item.events, event] };
}
export function reopenPrivacyCase(item, { reasonRef, messageRef, contactRef }, now = new Date()) {
  if (item.category !== 'privacy' || item.status !== 'closed') throw new Error('Only a closed privacy case can be reopened');
  return { ...item, status: 'review', reopenedAt: now.toISOString(), reopenReasonRef: reference(reasonRef),
    messageRef: reference(messageRef), contactRef: reference(contactRef),
    events: [...item.events, { action: 'reopened', at: now.toISOString(), reasonRef: reference(reasonRef) }] };
}
export function dueCases(items, now = new Date()) {
  // Snapshots are history. Assess the latest state once per case, including
  // retention reviews after closure and the next underage reconsideration.
  const latest = new Map(items.map(item => [item.reference, item]));
  return [...latest.values()].map(item => ({ reference: item.reference, category: item.category,
    deadline: item.deadline, needsDeadlineReview: item.status !== 'closed' && ["intimate_image", "privacy", "underage", "safety", "copyright"].includes(item.category) && !item.deadline,
    overdue: item.status !== 'closed' && Boolean(item.deadline && Date.parse(item.deadline) <= now.getTime()),
    reviewDue: Boolean((item.status === 'closed' ? item.reviewAt : item.nextReviewAt) && Date.parse(item.status === 'closed' ? item.reviewAt : item.nextReviewAt) <= now.getTime()),
  }));
}

// Private snapshots; assessed closure minimizes prior personal references.
// The owner must use encrypted storage outside the repository; no default path.
async function withCaseIndex(directory, mutate) {
  const dir = await privateCaseDirectory(directory), lock = path.join(dir, '.case-index-lock');
  // A crashed holder is an explicit operator repair; never steal a live lock.
  await mkdir(lock, { mode: 0o700 });
  const file = path.join(dir, 'cases.jsonl'), temp = path.join(dir, `cases.${randomUUID()}.tmp`);
  try {
    let items = [];
    try { const info = await lstat(file); if (info.isSymbolicLink() || !info.isFile() || (info.mode & 0o077)) throw new Error('private_case_file_required');
      const text = (await readFile(file, 'utf8')).trim(); items = text ? text.split('\n').map(JSON.parse) : [];
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    const result = await mutate(items);
    const handle = await open(temp, 'wx', 0o600);
    try { await handle.writeFile(result.items.map(x => JSON.stringify(x)).join('\n') + (result.items.length ? '\n' : '')); await handle.sync(); }
    finally { await handle.close(); }
    await rename(temp, file);
    return result.value;
  } finally { await unlink(temp).catch(e => { if (e.code !== 'ENOENT') throw e; }); await rmdir(lock); }
}
export async function appendCaseSnapshot(directory, item) {
  // Existing rights and safety intake must remain usable before a future Terms
  // release. This operator-only filesystem writer grants no product access,
  // account-enforcement authority, provider permission or new-policy assent.
  if (!item || !/^RORA-[0-9a-f-]{36}$/i.test(item.reference || '')
      || !categories.has(item.category) || !item.status || !Array.isArray(item.events)) {
    throw new Error('valid_operator_case_snapshot_required');
  }
  instant(item.receivedAt);
  return withCaseIndex(directory, items => {
    // The close operation requires the operator's separate correspondence and
    // preservation assessment. Retire earlier personal index references now.
    const retained = closedPolicies.includes(item.retentionPolicy) && item.status === 'closed'
      ? items.filter(x => x.reference !== item.reference) : items;
    return { items: [...retained, item], value: path.join(directory, 'cases.jsonl') };
  });
}
export async function pruneClosedCaseSnapshots(directory, now = new Date()) {
  return withCaseIndex(directory, items => {
    const latest = new Map(items.map(x => [x.reference, x]));
    const due = new Set([...latest.values()].filter(x => boundedCaseCategories.includes(x.category) && x.status === 'closed'
      && closedPolicies.includes(x.retentionPolicy) && x.minimizationRef && x.preservationRef && !x.hold
      && Number.isFinite(Date.parse(x.expiresAt)) && Date.parse(x.expiresAt) <= +now).map(x => x.reference));
    return { items: items.filter(x => !due.has(x.reference)), value: { removedIndexes: due.size } };
  });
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

export async function correctReviewedAgeFinding(item, { birthDate, evidenceRef, assessmentRef }, authority, now = new Date()) {
  if (!['birthday', 'underage'].includes(item.category) || item.status === 'closed' || !item.restrictionRef) throw new Error('An open account review is required');
  const event = { action: 'birthday_correction', at: now.toISOString(), evidenceRef: reference(evidenceRef), assessmentRef: reference(assessmentRef) };
  // The corrected birthday goes only to the account authority, not the case
  // index. The evidence reference records the operator's proportionate review.
  const applied = item.closureRequestId
    ? await authority.correctQueuedClosure(item.userId, birthDate, item.restrictionRef, item.reference)
    : await authority.correctAccount(item.userId, birthDate, item.restrictionRef);
  if (!applied) throw new Error('Correction unavailable: check the current restriction and cleanup state; do not promise restoration');
  return { ...item, finding: 'not_underage', status: 'correction_applied', childHandling: 'reviewed_correction',
    events: [...item.events, event] };
}

// Serialize read/transition/write so two operators cannot overwrite a court
// action with an older restoration snapshot. DB actions remain idempotent if
// the filesystem write fails after their commit.
export async function updateCaseSnapshot(directory, caseReference, transition) {
  return withCaseIndex(directory, async items => {
    const previous = items.filter(item => item.reference === caseReference).at(-1);
    if (!previous) throw new Error('case_not_found');
    const item = await transition(previous);
    const retained = closedPolicies.includes(item.retentionPolicy) && item.status === 'closed'
      ? items.filter(x => x.reference !== item.reference) : items;
    return { items: [...retained, item], value: item };
  });
}
