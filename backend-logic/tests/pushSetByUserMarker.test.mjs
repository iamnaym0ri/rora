/**
 * 2.2.19z (#2695): `notifications.push.setByUser`, the "the person set the push switch" marker.
 * The server writes it true when the person's own save carries `enabled`; a client can never write it false.
 * Run: node --test tests/pushSetByUserMarker.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { markPushSetByUser } from "../roraArch/services/settingsService.js";
import { buildDefaults, validatePatch } from "../roraArch/contracts/mainSettingsSchema.js";

// As settingsService's deepMerge: objects merge key by key, anything else replaces.
const merge = (base, patch) => {
  const out = JSON.parse(JSON.stringify(base || {}));
  for (const [key, value] of Object.entries(patch || {})) {
    out[key] = value && typeof value === "object" && !Array.isArray(value) ? merge(out[key], value) : value;
  }
  return out;
};
const save = (existing, patch) => markPushSetByUser(merge(existing, patch), existing, patch);

test("a save that carries the push switch marks it setByUser, on or off", () => {
  const stored = { notifications: { push: { enabled: false } } };
  assert.deepEqual(save(stored, { notifications: { push: { enabled: true } } }).notifications.push, { enabled: true, setByUser: true });
  assert.deepEqual(save(stored, { notifications: { push: { enabled: false } } }).notifications.push, { enabled: false, setByUser: true });
});

test("a save of anything else leaves the switch unmarked ('never set'), and keeps a marker already there", () => {
  const unmarked = { notifications: { push: { enabled: false }, emailDigest: { enabled: false } } };
  assert.deepEqual(save(unmarked, { notifications: { emailDigest: { enabled: true } } }).notifications.push, { enabled: false });
  assert.deepEqual(save(unmarked, { appearance: { theme: "dark" } }).notifications.push, { enabled: false });
  const marked = { notifications: { push: { enabled: false, setByUser: true } } };
  assert.deepEqual(save(marked, { appearance: { theme: "dark" } }).notifications.push, { enabled: false, setByUser: true });
});

test("a client's own setByUser value is never taken: false without enabled keeps true, true without enabled is dropped", () => {
  const marked = { notifications: { push: { enabled: false, setByUser: true } } };
  assert.deepEqual(save(marked, { notifications: { push: { setByUser: false } } }).notifications.push, { enabled: false, setByUser: true });
  const unmarked = { notifications: { push: { enabled: false } } };
  assert.deepEqual(save(unmarked, { notifications: { push: { setByUser: true } } }).notifications.push, { enabled: false });
});

test("the schema accepts the marker the client echoes back, and the defaults are unchanged", () => {
  assert.equal(validatePatch("notifications", { push: { enabled: true, setByUser: true } }).valid, true);
  assert.equal(validatePatch("notifications", { push: { enabled: true } }).valid, true);
  assert.equal(validatePatch("notifications", { push: { enabled: true, other: true } }).valid, false);
  assert.deepEqual(buildDefaults().notifications.push, { enabled: false });
});
