#!/usr/bin/env node

// Phase 4A-R4B §15 — deterministic composer fixture scenes.
// Proves full coverage of the 30 required states, deterministic frozen data,
// adapter-shaped composer props, and NO signed URL / object key / bucket / hash
// / stage id / expiry / token leakage.

import assert from "node:assert/strict";
import { composerScenes, composerSceneIds } from "../fixtures/composerScenes.js";

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error?.stack || error}`); }
}

const REQUIRED = [
  "01_empty_draft_send_disabled", "02_text_draft_ready", "03_attachment_only_ready",
  "04_text_and_attachment_ready", "05_uploading_real_progress", "06_verifying_indeterminate",
  "07_local_type_rejection", "08_server_terminal_rejection", "09_staging_retryable_failure",
  "10_dispatch_unconfirmed", "11_accepted_created_reconciling", "12_accepted_replayed_reconciling",
  "13_settled", "14_known_not_sent", "15_ambiguous_delivery", "16_retry_after_waiting",
  "17_retrying_same_action", "18_offline_before_dispatch", "19_disconnect_after_dispatch",
  "20_local_cancellation", "21_abandoned_cleanup_pending", "22_posting_disabled",
  "23_canonical_message_with_attachment", "24_attachment_access_states",
  "25_target_switch_separate_draft", "26_account_switch_isolation",
  "27_dense_wall_active_composer", "28_long_content_wrapping", "29_phone_keyboard_focus",
  "30_presentation_unavailable_no_sender",
];

test("covers exactly the 30 required §15 states, uniquely", () => {
  assert.equal(composerScenes.length, 30);
  assert.deepEqual([...composerSceneIds].sort(), [...REQUIRED].sort());
  assert.equal(new Set(composerSceneIds).size, 30);
});

test("every scene (and the collection) is frozen deterministic data", () => {
  assert.ok(Object.isFrozen(composerScenes));
  for (const scene of composerScenes) {
    assert.ok(Object.isFrozen(scene), `${scene.id} frozen`);
    assert.equal(typeof scene.title, "string");
    // no functions / NaN — pure serializable data
    const json = JSON.stringify(scene);
    assert.ok(json && !json.includes("null,null,null"), `${scene.id} serializable`);
  }
});

test("composer scenes carry adapter-shaped props (writable/sendControl/delivery)", () => {
  for (const scene of composerScenes) {
    const c = scene.composer || scene.composerA || scene.before || null;
    if (!c) continue;
    assert.equal(c.version, 1, `${scene.id} adapter version`);
    assert.ok("writable" in c && "postingClosed" in c, `${scene.id} writability`);
    assert.ok(c.sendControl && typeof c.sendControl.available === "boolean", `${scene.id} sendControl`);
    assert.ok(c.delivery && typeof c.delivery.key === "string", `${scene.id} delivery`);
  }
});

test("no scene leaks a signed URL, bucket, object key, hash, stage id, expiry, or token", () => {
  const forbidden = [
    "http://", "https://", "signed", "bucket", "objectkey", "object_key",
    "createsignedurl", "sha256", "expiresat", "token=",
    "99999999-9999", // the fake draft-attachment stageId — must be stripped by the adapter
  ];
  for (const scene of composerScenes) {
    const json = JSON.stringify(scene).toLowerCase();
    for (const needle of forbidden) {
      assert.equal(json.includes(needle), false, `${scene.id} must not contain "${needle}"`);
    }
  }
});

test("uploading scene shows real bounded progress; verifying shows indeterminate", () => {
  const uploading = composerScenes.find((s) => s.id === "05_uploading_real_progress").composer.attachment;
  const verifying = composerScenes.find((s) => s.id === "06_verifying_indeterminate").composer.attachment;
  assert.equal(uploading.progressPercent, 45);
  assert.equal(uploading.indeterminate, false);
  assert.equal(verifying.indeterminate, true);
  assert.equal(verifying.progressPercent, null);
});

test("retry-after scene reports a wait; ambiguous vs not-sent are distinct", () => {
  const wait = composerScenes.find((s) => s.id === "16_retry_after_waiting").composer;
  assert.ok(wait.failure.retryAfterMs > 0);
  assert.equal(wait.retryControl.available, false);
  const ambiguous = composerScenes.find((s) => s.id === "15_ambiguous_delivery").composer;
  const notSent = composerScenes.find((s) => s.id === "14_known_not_sent").composer;
  assert.equal(ambiguous.failure.delivery, "unknown");
  assert.equal(notSent.failure.delivery, "not_sent");
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
