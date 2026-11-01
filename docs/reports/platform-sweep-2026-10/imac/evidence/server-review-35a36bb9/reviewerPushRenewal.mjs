/**
 * Enqueue and dispatch behaviour, against injected dependencies.
 *
 * These are the decisions that cannot be checked by reading: whether a
 * notification queued for account A can reach account B, whether a preference
 * changed after enqueue is honoured, whether a lookup that FAILED causes a
 * retry rather than a speculative send. Every one is exercised through the
 * real `sendOne` / `enqueueForInboxEvent`, with fakes only at the boundary.
 *
 * Run: node --test tests/pushDispatch.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  accountCategoryEnabled, accountPushEnabled, enqueueForInboxEvent,
  evaluateEligibility, runDispatchPass, sendOne,
} from "../pushArch/pushDispatchService.js";
import { FAILURE_CLASS } from "../pushArch/pushContract.js";

const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";

function installation(overrides = {}) {
  return {
    installation_id: INSTALLATION,
    platform: "android",
    provider: "fcm",
    app_namespace: "com.rorasocial.trial",
    environment: "development",
    token_hash: "hash-1",
    token_updated_at: "2026-09-23T09:00:00Z",
    user_id: 11,
    attachment_revision: 4,
    notifications_enabled: true,
    disabled_at: null,
    expires_at: "2026-12-23T00:00:00Z",
    ...overrides,
  };
}

function delivery(overrides = {}) {
  return {
    id: 501, event_id: 9001, user_id: 11,
    installation_id: INSTALLATION, attachment_revision: 4,
    category: "verseMembership", attempts: 1,
    ...overrides,
  };
}

function event(overrides = {}) {
  return {
    id: 9001, user_id: 11, created_at: "2026-09-23T11:00:00Z", event_type: "verse_member_joined",
    status: "unread", nav_target: { route: "verse_enter", slug: "quiet-room", verseId: 77 },
    ...overrides,
  };
}

/** A recorder standing in for everything outside the dispatcher. */
function harness({
  installationRow = installation(),
  eventRow = event(),
  settings = { notifications: { push: { enabled: true } } },
  versePreference = { allowed: true, reason: null },
  membership = { id: 1 },
  sendResult = { accepted: true, uncertain: false, messageId: "m1", failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null },
  providerReady = true,
  namespace = "com.rorasocial.trial",
  ageStatus = { minorMode: false },
} = {}) {
  const calls = { suppressed: [], failed: [], completed: [], disabled: [], sent: [], enqueued: [] };
  return {
    calls,
    deps: {
      db: null,
      now: () => Date.parse("2026-09-23T12:00:00Z"),
      providerStatus: () => ({
        enabled: true,
        environment: "development",
        apns: { ready: providerReady, reason: providerReady ? null : "apns_config_file_unset", appNamespace: namespace, topic: namespace },
        fcm: { ready: providerReady, reason: providerReady ? null : "fcm_service_account_file_unset", appNamespace: namespace, projectId: "p" },
        available: { ios: providerReady, android: providerReady },
      }),
      installationModel: {
        findByInstallationId: async () => installationRow,
        listDispatchable: async () => (installationRow ? [installationRow] : []),
        readToken: async () => "device-token-value",
        disableInstallation: async (args) => { calls.disabled.push(args); return {}; },
        noteFailure: async () => 1,
        isPushStoreMissing: () => false,
      },
      deliveryModel: {
        readEventForDelivery: async () => eventRow,
        enqueueDeliveries: async (rows) => { calls.enqueued.push(...rows); return rows.length; },
        suppressDelivery: async (args) => { calls.suppressed.push(args); },
        failDelivery: async (args) => { calls.failed.push(args); return args.retryable ? "retry" : "failed"; },
        completeDelivery: async (args) => { calls.completed.push(args); },
        claimDeliveries: async () => [delivery()],
        reclaimExpiredLeases: async () => 0,
        expireDeliveries: async () => 0,
        isPushStoreMissing: () => false,
      },
      authority: {
        // PS-AGE-API-903: an adult recipient unless a test says otherwise.
        ageStatus: async () => { if (ageStatus instanceof Error) throw ageStatus; return ageStatus; },
        checkCurrentEvent: async (currentEvent) => {
          if (currentEvent.event_type === "verse_removed") return { ok: true };
          if (!versePreference.allowed) return { suppress: true, reason: versePreference.reason || 'verse_muted' };
          if (!membership) return { suppress: true, reason: 'membership_ended' };
          return { ok: true };
        },
        getSettingsRow: async () => ({ settings }),
        isVerseNotificationEnabled: async () => versePreference,
        fetchActiveMembership: async () => membership,
      },
      sendApns: async (args) => { calls.sent.push(args); return sendResult; },
      sendFcm: async (args) => { calls.sent.push(args); return sendResult; },
    },
  };
}


import { touchAttachment, recordInstallationTimeZone, currentInstallationTimeZone } from "../pushArch/pushInstallationModel.js";
import { quietHoursActive } from "../roraArch/contracts/minorQuietHours.js";
import { createMemoryTables } from "./helpers/memoryTables.mjs";
// Real renewal, zone writer and dispatcher; database completion delayed at
// the model boundary. Provider is a recorder; no real notification.
test("903: delayed earlier renewal regresses generation and permits stale zone in quiet hours", async () => {
  const mem=createMemoryTables({push_installations:[installation({session_ref:null,last_seen_at:"2026-09-23T11:00:00.000Z"})]});
  const args={installationId:INSTALLATION,userId:11,expectedRevision:4,expectedLabel:null};
  let newerGeneration;
  const delayed={from:(name)=>{
    const q=mem.client.from(name),finish=q.maybeSingle.bind(q);
    q.maybeSingle=async()=>{
      // A allocated its stamp but has not committed. Later same-binding B finishes first.
      const b=await touchAttachment(args,mem.client);newerGeneration=b.last_seen_at;
      assert.equal((await recordInstallationTimeZone({...args,timeZone:"America/Los_Angeles",generation:newerGeneration},mem.client)).recorded,true);
      return finish();
    };return q;
  }};
  const older=await touchAttachment(args,delayed);
  assert.ok(older.last_seen_at<newerGeneration,"BUG: older renewal overwrites later generation");
  assert.equal((await recordInstallationTimeZone({...args,timeZone:"Asia/Tokyo",generation:older.last_seen_at},mem.client)).recorded,true,"BUG: old registration zone now matches");
  const h=harness({ageStatus:{minorMode:true},installationRow:mem.tables.push_installations[0]});
  assert.equal(currentInstallationTimeZone(mem.tables.push_installations[0]),"Asia/Tokyo");
  assert.equal(quietHoursActive({now:new Date(h.deps.now()),timeZone:"America/Los_Angeles"}).quiet,true);
  assert.equal((await sendOne(delivery(),h.deps)).outcome,"accepted","BUG: stale zone permits push in LA quiet hours");
  assert.equal(h.calls.sent.length,1);
});
