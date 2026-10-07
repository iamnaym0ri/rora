// The release helper's key check (scripts/setVideoIntelligenceCredential.mjs):
// only a service-account key for Rora's project is accepted. Synthetic keys only.
import test from "node:test";
import assert from "node:assert/strict";
import { inspectKey } from "../scripts/setVideoIntelligenceCredential.mjs";

const PROJECT = "project-4a46ffd6-fff3-469e-8c0";
const key = (over = {}) => JSON.stringify({
  type: "service_account", project_id: PROJECT, private_key: "-----BEGIN PRIVATE KEY-----\nsynthetic\n-----END PRIVATE KEY-----\n",
  client_email: `synthetic@${PROJECT}.iam.gserviceaccount.com`, token_uri: "https://oauth2.googleapis.com/token", ...over,
});

test("a service-account key for Rora's project is accepted, and only its shape is reported", () => {
  const shape = inspectKey(key());
  assert.deepEqual(shape, { type: "service_account", project: PROJECT, accountDomain: `${PROJECT}.iam.gserviceaccount.com` });
  assert.doesNotMatch(JSON.stringify(shape), /synthetic@|PRIVATE KEY/);
});

test("anything else is refused before Railway is touched", () => {
  assert.throws(() => inspectKey("not json"), /not JSON/);
  assert.throws(() => inspectKey(key({ type: "authorized_user" })), /type is not service_account/);
  assert.throws(() => inspectKey(key({ project_id: "another-project" })), /project is not/);
  assert.throws(() => inspectKey(key({ private_key: "" })), /no private key/);
  assert.throws(() => inspectKey(key({ client_email: "x@elsewhere.iam.gserviceaccount.com" })), /account is not in the project/);
});
