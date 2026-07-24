#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  dockRequiredStates,
  dockScenes,
  dockSceneIds,
} from "../fixtures/dockScenes.js";
import { parseDockProjection } from "../../runtime/dock/dockContract.js";

const REQUIRED = [
  "normal", "busy", "burst", "empty", "unread", "private_outsider",
  "policy_member", "policy_mod", "policy_owner", "removed_restricted",
  "media_descriptor", "stale", "offline", "rate_limited",
  "dependency_unavailable", "target_archived", "same_as_primary",
  "replacement_selection", "dock_plus_people", "dock_plus_material",
  "dock_plus_reference", "pending_composer", "attachment_ready_composer",
  "wide_coexistence", "context_suspended_desktop", "narrow_suspended_tablet",
  "phone_absent", "return_wide_revalidation", "long_names_messages",
  "presence_zero", "presence_one", "presence_many",
];

assert.deepEqual([...dockRequiredStates].sort(), [...REQUIRED].sort());
assert.equal(new Set(dockSceneIds).size, dockScenes.length);
assert.ok(Object.isFrozen(dockScenes));
for (const scene of dockScenes) {
  assert.equal(scene.fixtureOnly, true, scene.id);
  assert.ok(Object.isFrozen(scene), scene.id);
  if (scene.projection) {
    assert.deepEqual(
      parseDockProjection(scene.projection, scene.target),
      scene.projection,
      scene.id,
    );
  }
  const serialized = JSON.stringify(scene).toLowerCase();
  for (const forbidden of [
    "https://", "storagepath", "objectkey", "bucket", "token", "email",
    "userid", "moderationreason", "signedurl",
  ]) {
    assert.equal(serialized.includes(forbidden), false, `${scene.id} excludes ${forbidden}`);
  }
}

process.stdout.write(`R7 dock fixture atlas passed (${dockScenes.length} deterministic scenes).\n`);
