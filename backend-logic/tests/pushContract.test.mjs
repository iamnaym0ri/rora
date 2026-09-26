/**
 * The push contract.
 *
 * These are the rules that decide what leaves the building, so they are
 * checked against behaviour rather than against the source. Nothing here
 * asserts that a file contains a string.
 *
 * Run: node --test tests/pushContract.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  PUSH_EVENT_POLICY, PUSH_PAYLOAD_VERSION, REQUIRES_VERSE_MEMBERSHIP,
  assertCoversVocabulary, assertPayloadIsPrivacySafe, buildPushPayload,
  isPushableEvent, isRetryableFailure, resolveTapDestination, retiresRegistration,
  ttlSecondsFor, FAILURE_CLASS,
} from "../pushArch/pushContract.js";
import {
  INBOX_EVENT_TYPE_LIST, RETIRED_EVENT_TYPES, settingForEvent,
} from "../roraArch/contracts/inboxEventVocabulary.js";
import { attachmentTag } from "../pushArch/pushIdentity.js";

test("every inbox event type has an explicit push decision", () => {
  // The whole point of the assertion: an event added to the vocabulary without
  // a decision here is either a notification nobody gets or a phone buzzing
  // with copy written for something else.
  assert.equal(assertCoversVocabulary(INBOX_EVENT_TYPE_LIST), true);
});

test("a new vocabulary entry fails loudly rather than defaulting", () => {
  assert.throws(
    () => assertCoversVocabulary([...INBOX_EVENT_TYPE_LIST, "verse_something_new"]),
    /Undecided event types: \[verse_something_new\]/,
  );
});

test("retired event types never push", () => {
  assert.ok(RETIRED_EVENT_TYPES.length > 0, "the vocabulary should still carry retired types");
  for (const type of RETIRED_EVENT_TYPES) {
    assert.equal(isPushableEvent(type), false, `${type} is retired and must not push`);
  }
});

test("a refusal is never pushed", () => {
  for (const type of ["friend_request_rejected", "friend_removed", "verse_join_declined"]) {
    assert.equal(isPushableEvent(type), false, `${type} should stay in the inbox`);
  }
  // But the good half of the same pairs does push.
  assert.equal(isPushableEvent("friend_request_accepted"), true);
  assert.equal(isPushableEvent("verse_invite_accepted"), true);
});

test("payload copy names a kind of event and never what happened", () => {
  const forbidden = /\b(said|posted|liked your|commented:|wrote|sent you a message saying)\b/i;
  for (const [type, policy] of Object.entries(PUSH_EVENT_POLICY)) {
    if (!policy.push) {
      assert.ok(policy.reason, `${type} declines to push without saying why`);
      continue;
    }
    assert.ok(policy.title && policy.body, `${type} pushes with no copy`);
    assert.ok(!forbidden.test(policy.body), `${type} body reads like it carries content`);
    // No interpolation markers: the copy is fixed text, not a template.
    assert.ok(!/[{}$]/.test(policy.title + policy.body), `${type} copy looks templated`);
  }
});

test("the payload carries a version, an opaque reference and a tag — and nothing else", () => {
  const payload = buildPushPayload({
    eventType: "verse_member_joined",
    eventId: 91823,
    attachmentTag: attachmentTag({ installationId: "9f1c7c22-0000-4000-8000-000000000001", revision: 3 }),
    category: settingForEvent("verse_member_joined"),
  });

  assert.deepEqual(Object.keys(payload.data).sort(), ["a", "c", "e", "v"]);
  assert.equal(payload.data.v, String(PUSH_PAYLOAD_VERSION));
  assert.equal(payload.data.e, "91823");
  assert.equal(payload.data.c, "verseMembership");
  assert.equal(assertPayloadIsPrivacySafe(payload), true);

  // The things that must never be in it, stated as an assertion rather than
  // as a comment.
  const wire = JSON.stringify(payload);
  for (const leak of ["user_id", "userId", "slug", "verseName", "username", "token"]) {
    assert.ok(!wire.includes(leak), `payload leaked ${leak}`);
  }
});

test("a payload carrying an extra field is refused before any adapter sees it", () => {
  const base = buildPushPayload({
    eventType: "mention", eventId: 7, attachmentTag: "a".repeat(32), category: "mentions",
  });

  assert.throws(
    () => assertPayloadIsPrivacySafe({ ...base, data: { ...base.data, verseSlug: "quiet-room" } }),
    /push_payload_unexpected_keys:verseSlug/,
    "a helpful extra routing field is exactly the mistake this guard exists for",
  );
});

test("a payload whose visible copy was interpolated is refused", () => {
  const base = buildPushPayload({
    eventType: "verse_post_commented", eventId: 7, attachmentTag: "b".repeat(32), category: "versePostEngagement",
  });
  assert.throws(
    () => assertPayloadIsPrivacySafe({ ...base, visible: { title: "New comment", body: "ren commented on Quiet Room." } }),
    /push_payload_visible_not_declared/,
  );
  assert.throws(
    () => assertPayloadIsPrivacySafe({ ...base, visible: { title: "New comment", body: "Open https://rora.social/verse/x" } }),
    /push_payload_visible/,
  );
});

test("a non-pushable event produces no payload at all", () => {
  assert.equal(buildPushPayload({ eventType: "friend_removed", eventId: 1, attachmentTag: "c".repeat(32) }), null);
  assert.equal(buildPushPayload({ eventType: "mention", eventId: null, attachmentTag: "c".repeat(32) }), null);
  assert.equal(buildPushPayload({ eventType: "mention", eventId: 3, attachmentTag: null }), null);
});

test("the collapse id is stable per event, so an uncertain retry folds", () => {
  const make = () => buildPushPayload({
    eventType: "mention", eventId: 4242, attachmentTag: "d".repeat(32), category: "mentions",
  });
  assert.equal(make().collapseId, make().collapseId);
  assert.equal(make().collapseId, "e4242");
});

test("the thread id groups by category and never by account or Verse", () => {
  const payload = buildPushPayload({
    eventType: "verse_join_requested", eventId: 5, attachmentTag: "e".repeat(32), category: "verseJoinRequests",
  });
  assert.equal(payload.threadId, "rora.verseJoinRequests");
});

test("time-sensitive categories expire sooner", () => {
  assert.ok(ttlSecondsFor("directMessages") < ttlSecondsFor("verseInvites"));
  assert.equal(ttlSecondsFor(null), ttlSecondsFor("verseInvites"));
});

test("the attachment tag changes with the revision and nothing else", () => {
  const id = "9f1c7c22-0000-4000-8000-000000000002";
  assert.equal(attachmentTag({ installationId: id, revision: 1 }), attachmentTag({ installationId: id, revision: 1 }));
  assert.notEqual(attachmentTag({ installationId: id, revision: 1 }), attachmentTag({ installationId: id, revision: 2 }));
  assert.notEqual(
    attachmentTag({ installationId: id, revision: 1 }),
    attachmentTag({ installationId: "9f1c7c22-0000-4000-8000-000000000003", revision: 1 }),
  );
  assert.match(attachmentTag({ installationId: id, revision: 1 }), /^[a-f0-9]{32}$/);
});

test("a tap destination is a Verse or the app, never anything invented", () => {
  assert.equal(resolveTapDestination({ route: "verse_enter", slug: "quiet-room" }), "/verse/quiet-room");
  assert.equal(resolveTapDestination({ route: "verse_preview", verseSlug: "quiet-room" }), "/verse/quiet-room");
  // A profile nav target has a user id and no handle, so there is nothing safe
  // to build a path from.
  assert.equal(resolveTapDestination({ route: "profile", userId: 12 }), "/app");
  assert.equal(resolveTapDestination(null), "/app");
  assert.equal(resolveTapDestination({ route: "verse_enter", slug: "../../etc/passwd" }), "/app");
  assert.equal(resolveTapDestination({ route: "verse_enter", slug: "a/b" }), "/app");
  assert.equal(resolveTapDestination({ route: "verse_enter", slug: "" }), "/app");
});

test("only an invalid token retires a registration", () => {
  assert.equal(retiresRegistration(FAILURE_CLASS.INVALID_TOKEN), true);
  for (const other of [FAILURE_CLASS.CONFIGURATION, FAILURE_CLASS.BAD_PAYLOAD, FAILURE_CLASS.THROTTLED, FAILURE_CLASS.TRANSIENT, FAILURE_CLASS.UNCERTAIN]) {
    assert.equal(retiresRegistration(other), false, `${other} must not delete a registration`);
  }
});

test("a bad payload is terminal; everything recoverable retries", () => {
  assert.equal(isRetryableFailure(FAILURE_CLASS.BAD_PAYLOAD), false);
  assert.equal(isRetryableFailure(FAILURE_CLASS.INVALID_TOKEN), false);
  for (const retryable of [FAILURE_CLASS.THROTTLED, FAILURE_CLASS.TRANSIENT, FAILURE_CLASS.UNCERTAIN, FAILURE_CLASS.CONFIGURATION]) {
    assert.equal(isRetryableFailure(retryable), true, `${retryable} should retry`);
  }
});

test("membership is re-checked for in-Verse events and never for a removal notice", () => {
  assert.ok(REQUIRES_VERSE_MEMBERSHIP.has("verse_post_commented"));
  assert.ok(REQUIRES_VERSE_MEMBERSHIP.has("verse_join_requested"));
  // The recipient of `verse_removed` has just lost membership BY DEFINITION.
  // Re-checking it would withhold the one notice that cannot be got any
  // other way, because afterwards there is no Verse left to open.
  assert.equal(REQUIRES_VERSE_MEMBERSHIP.has("verse_removed"), false);
  // An invitee is not a member yet either.
  assert.equal(REQUIRES_VERSE_MEMBERSHIP.has("verse_invite_received"), false);
});
