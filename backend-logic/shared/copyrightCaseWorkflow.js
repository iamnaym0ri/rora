// Operator-reviewed copyright cases. Correspondence lives in the existing
// restricted store; these records contain references, never notice bodies.
import { intakeCase, closeCase } from './legalCaseWorkflow.js';
const ref = value => {
  if (typeof value !== 'string' || !value.trim() || value.length > 300 || /[\r\n]/.test(value)) throw new Error('restricted_reference_required');
  return value.trim();
};
const timestamp = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('recorded_timestamp_required');
  return new Date(value).toISOString();
};
const noticeFields = ['signature', 'work', 'location', 'contact', 'goodFaith', 'accuracyAndAuthority'];
const counterFields = ['signature', 'removedMaterialAndLocation', 'perjuryMistakeStatement', 'nameAddressPhone', 'jurisdictionAndService'];
function assessed(fields, assessment) {
  if (!assessment || fields.some(key => assessment[key] !== true)) throw new Error('complete_operator_assessment_required');
}
function parts(date, zone) {
  return Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
}
// Calendar is recorded with the case. Weekends and the operator-reviewed US
// holiday list are excluded. The local receipt time survives DST transitions.
export function copyrightCounterWindow(receivedAt, { holidays, calendarRef, timeZone = 'America/Chicago' }) {
  ref(calendarRef);
  if (!Array.isArray(holidays) || holidays.some(d => !/^\d{4}-\d\d-\d\d$/.test(d))) throw new Error('reviewed_holiday_calendar_required');
  const received = new Date(timestamp(receivedAt)), p = parts(received, timeZone);
  const day = new Date(`${p.year}-${p.month}-${p.day}T12:00:00Z`);
  const convert = d => {
    const target = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), +p.hour, +p.minute, +p.second, received.getUTCMilliseconds());
    let value = target;
    for (let i = 0; i < 3; i++) { const local = parts(new Date(value), timeZone); const represented = Date.UTC(+local.year, +local.month - 1, +local.day, +local.hour, +local.minute, +local.second, received.getUTCMilliseconds()); value += target - represented; }
    return new Date(value).toISOString();
  };
  let count = 0, earliest, latest;
  while (count < 14) {
    day.setUTCDate(day.getUTCDate() + 1);
    if ([0, 6].includes(day.getUTCDay()) || holidays.includes(day.toISOString().slice(0, 10))) continue;
    count++;
    if (count === 10) earliest = convert(day);
    if (count === 14) latest = convert(day);
  }
  return { earliest, latest, calendarRef, holidays, timeZone };
}
export function receiveCopyrightCase(input, now = new Date()) {
  return { ...intakeCase({ ...input, category: 'copyright' }, now), responder: ref(input.actorId), nextReviewAt: new Date(+now + 86400000).toISOString() };
}
export function copyrightDraft(item, kind) {
  const body = {
    information: `For ${item.reference}, please provide the missing notice information identified in the accompanying request. We have not treated the complaint as a finding of infringement.`,
    uploader: `Rora restricted the use identified in case ${item.reference} following a reviewed copyright complaint. The accompanying notice identifies the affected location and reason. If this is a mistake, reply with the case reference or review the counter-notice instructions at https://rorasocial.com/contact. A statutory counter-notice is forwarded to the claimant, including its required contact and jurisdiction statements. Separate safety restrictions may still apply.`,
    claimant: `For ${item.reference}, the attached counter-notice is being forwarded to you. Subject to any separate restriction, the copyright restriction will be reviewed for restoration within 10–14 business days after receipt of the valid counter-notice. Tell us promptly, with court and case details, if you have filed an action seeking a court order restraining the challenged activity.`,
    outcome: `The accompanying outcome for ${item.reference} identifies the decision, any remaining restrictions, and how to request review.`,
  }[kind];
  if (!body) throw new Error('unknown_copyright_draft');
  return { reference: item.reference, kind, body, state: 'draft_not_sent' };
}
export async function advanceCopyrightCase(item, action, input, authority, now = new Date()) {
  if (item.category !== 'copyright' || item.status === 'closed') throw new Error('open_copyright_case_required');
  const actorId = ref(input.actorId), assessmentRef = ref(input.assessmentRef);
  // Validate before any DB or transport side effect, so an invalid review date
  // cannot change delivery while leaving the case snapshot unchanged.
  if (input.reviewAt && (Date.parse(timestamp(input.reviewAt)) <= +now || Date.parse(input.reviewAt) > +now + 90 * 86400000)) throw new Error('bounded_review_required');
  const event = { action, actorId, assessmentRef, at: now.toISOString() };
  let next = { ...item };
  const delivery = async kind => {
    // CLI accepts the reference to an actual sent item. Tests inject a captured
    // transport. Merely preparing a draft never counts as notifying someone.
    const result = input.deliveryRef ? { reference: ref(input.deliveryRef), sentAt: timestamp(input.sentAt) }
      : await authority.send?.(copyrightDraft(item, kind));
    if (!result?.reference || !result.sentAt || Date.parse(timestamp(result.sentAt)) > +now) throw new Error('recorded_delivery_required');
    event.deliveryRef = ref(result.reference); event.sentAt = timestamp(result.sentAt);
    return result;
  };
  if (action === 'request_information') {
    await delivery('information'); if (!item.restriction) next.status = 'awaiting_information';
  } else if (action === 'restrict') {
    assessed(noticeFields, input.assessment);
    if (item.restriction) throw new Error('use_already_restricted');
    const receivedAt = timestamp(input.validReceivedAt);
    if (Date.parse(receivedAt) < Date.parse(item.receivedAt) || Date.parse(receivedAt) > +now) throw new Error('actual_notice_receipt_required');
    const use = { sourceTable: ref(input.use?.sourceTable), sourceId: ref(input.use?.sourceId), objectId: input.use?.objectId || null };
    const result = await authority.restrict(use, item.reference, actorId, assessmentRef, input.reviewAt);
    next = { ...next, status: 'restricted_notification_due', verification: 'notice_reviewed', validReceivedAt: receivedAt, use, restriction: result };
    event.purge = result; next.latestDeliveryGeneration = result.generation; next.purge = null;
  } else if (action === 'notify_uploader') {
    if (!item.restriction) throw new Error('restriction_required');
    await delivery('uploader'); next.uploaderNotifiedAt ||= event.sentAt;
    if (item.status === 'restricted_notification_due') next.status = 'restricted';
  } else if (action === 'counter_notice') {
    if (!item.restriction || !item.uploaderNotifiedAt || item.counter) throw new Error('notified_restriction_and_new_counter_required');
    assessed(counterFields, input.assessment);
    const receivedAt = timestamp(input.validReceivedAt);
    if (Date.parse(receivedAt) < Date.parse(item.validReceivedAt) || Date.parse(receivedAt) > +now) throw new Error('actual_counter_receipt_required');
    const window = copyrightCounterWindow(receivedAt, input.calendar);
    next.counter = { receivedAt, messageRef: ref(input.messageRef), ...window };
    next.deadline = window.latest; next.nextReviewAt = window.earliest; next.status = 'counter_forwarding_due';
  } else if (action === 'forward_counter') {
    if (!item.counter || item.counter.forwardedAt) throw new Error('new_valid_counter_required');
    await delivery('claimant'); next.counter = { ...item.counter, forwardedAt: event.sentAt, deliveryRef: event.deliveryRef }; next.status = 'restoration_review_pending';
  } else if (action === 'court_action') {
    if (!item.restriction) throw new Error('restriction_required');
    assessed(['filedAction', 'seeksOrderAgainstChallengedActivity', 'sameSubscriberAndUse'], input.assessment);
    next.courtAction = { noticeRef: ref(input.messageRef), receivedAt: timestamp(input.receivedAt), assessmentRef };
    if (Date.parse(next.courtAction.receivedAt) > +now) throw new Error('actual_court_notice_receipt_required');
    if (item.copyrightReleasedAt) {
      event.purge = await authority.restrict(item.use, item.reference, actorId, assessmentRef, input.reviewAt);
      next.latestDeliveryGeneration = event.purge.generation; next.purge = null; next.copyrightReleasedAt = null;
    }
    next.status = 'court_action_hold';
  } else if (action === 'review_restoration') {
    if (!item.counter?.forwardedAt || !item.uploaderNotifiedAt || item.courtAction || item.copyrightReleasedAt || Date.parse(item.counter.earliest) > +now) throw new Error('restoration_not_available');
    assessed(['courtInboxChecked', 'currentAudienceChecked', 'independentRestrictionsChecked'], input.assessment);
    // Release only this case's copyright layer. Current parent, safety,
    // account, other copyright cases and audience checks remain authoritative.
    event.purge = await authority.release(item.use, item.reference, actorId, assessmentRef, input.reviewAt);
    next.latestDeliveryGeneration = event.purge.generation; next.purge = null; next.copyrightReleasedAt = now.toISOString();
    event.overdue = +now > Date.parse(item.counter.latest);
    next.status = 'copyright_released'; next.deadline = null;
  } else if (action === 'record_purge') {
    event.purge = await authority.progress(item.latestDeliveryGeneration || item.restriction?.generation);
    next.purge = event.purge;
  } else if (action === 'repeat_review') {
    if (!Array.isArray(input.reviewedCaseRefs) || !input.reviewedCaseRefs.length) throw new Error('examined_cases_required');
    assessed(['casesExamined', 'mistakesAndCounterNoticesConsidered', 'proportionateOutcome'], input.assessment);
    event.reviewedCaseRefs = input.reviewedCaseRefs.map(ref); event.outcomeRef = ref(input.outcomeRef);
    // No complaint-count threshold and no automated account sanction. A
    // separately authorized account decision must be recorded by reference.
    if (input.enforcementRef) event.enforcementRef = ref(input.enforcementRef);
  } else if (action === 'close') {
    if (['restricted_notification_due', 'counter_forwarding_due', 'restoration_review_pending'].includes(item.status)) throw new Error('copyright_followup_pending');
    if (item.counter && !item.courtAction && !item.copyrightReleasedAt) throw new Error('copyright_followup_pending');
    if (item.restriction && (!input.removalRef || !input.copiesRef || !item.purge?.complete)) throw new Error('copyright_delivery_evidence_required');
    return closeCase({ ...item, events: [...item.events, event] }, input, now);
  } else throw new Error('unknown_copyright_action');
  if (input.reviewAt) {
    next.nextReviewAt = input.reviewAt;
    if (next.counter && next.status === 'restoration_review_pending') next.nextReviewAt = next.counter.earliest;
  }
  return { ...next, events: [...item.events, event] };
}
