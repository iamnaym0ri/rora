/**
 * 2.2.19z (#2693): a notification denied by a rule says so, in one log line:
 * the rule, the event kind and the mode, with no ids and no content.
 * (#2684: the owner's switch was off and 28's DMs were denied at emission, and
 * nothing in the log said either.)
 *
 * Run: node --test tests/pushDenialLogging.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { checkCurrentEvent, logDenial } from "../pushArch/pushEligibility.js";
import { enqueueForInboxEvent } from "../pushArch/pushDispatchService.js";
import { logger } from "../shared/logger.js";

function capture() {
  const lines = [];
  const original = logger.info;
  logger.info = (fields, message) => { lines.push({ fields, message }); };
  return { lines, denials: () => lines.filter((l) => l.fields?.context === "push.eligibility"), restore: () => { logger.info = original; } };
}

const NOW = Date.parse("2026-11-23T22:00:00Z");

function deps({ settings, installations = [{ installation_id: "i", attachment_revision: 1, attached_at: "2026-11-23T00:00:00Z" }] }) {
  return {
    db: null,
    now: () => NOW,
    providerStatus: () => ({ enabled: true }),
    authority: { getSettingsRow: async () => ({ settings }) },
    installationModel: { listDispatchable: async () => installations },
    deliveryModel: { enqueueDeliveries: async (rows) => rows.length, isPushStoreMissing: () => false },
  };
}

const DM = { id: 9001, user_id: 4242, actor_id: 28, event_type: "direct_message_received", created_at: "2026-11-23T21:59:00Z",
  target_id: "777", nav_target: { route: "messages", threadId: "214" } };

test("enqueue: the account's push switch off is logged as push_off with the event kind, and nothing is queued", async () => {
  const log = capture();
  try {
    assert.equal(await enqueueForInboxEvent(DM, deps({ settings: { notifications: { push: { enabled: false } } } })), 0);
  } finally { log.restore(); }
  const [line] = log.denials();
  assert.deepEqual(line.fields, { context: "push.eligibility", rule: "push_off", eventKind: "direct_message_received", mode: "enqueue" });
  assert.equal(line.message, "Notification denied by rule");
});

test("enqueue: no reachable device is logged as no_device; an allowed one logs nothing", async () => {
  const log = capture();
  try {
    assert.equal(await enqueueForInboxEvent(DM, deps({ settings: { notifications: { push: { enabled: true } } }, installations: [] })), 0);
    assert.equal(await enqueueForInboxEvent(DM, deps({ settings: { notifications: { push: { enabled: true } } } })), 1);
  } finally { log.restore(); }
  assert.deepEqual(log.denials().map((l) => l.fields.rule), ["no_device"]);
});

test("eligibility: a denial in any mode logs its rule and event kind, never an id or content", async () => {
  const log = capture();
  try {
    const expired = await checkCurrentEvent({ ...DM, created_at: "2026-11-20T00:00:00Z" }, { db: null, now: NOW, mode: "emission" });
    assert.deepEqual(expired, { suppress: true, reason: "event_expired" });
    const gone = await checkCurrentEvent({ ...DM, user_id: null }, { db: null, now: NOW });
    assert.deepEqual(gone, { suppress: true, reason: "event_unavailable" });
  } finally { log.restore(); }
  const denials = log.denials();
  assert.deepEqual(denials.map((l) => [l.fields.rule, l.fields.eventKind, l.fields.mode]),
    [["event_expired", "direct_message_received", "emission"], ["event_unavailable", "direct_message_received", "dispatch"]]);
  const text = JSON.stringify(denials);
  for (const value of ["4242", "9001", "777", "214"]) assert.ok(!text.includes(value), `no ${value} in the log`);
});

test("logDenial: one line, the given rule, at info", () => {
  const lines = [];
  logDenial("account_restricted", "direct_message_received", "emission", { info: (fields, message) => lines.push({ fields, message }) });
  assert.deepEqual(lines, [{ fields: { context: "push.eligibility", rule: "account_restricted", eventKind: "direct_message_received", mode: "emission" }, message: "Notification denied by rule" }]);
});
