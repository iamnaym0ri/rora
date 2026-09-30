// The FCM credential loader: an inline service-account JSON (Railway variable)
// or a restricted file, with every failure reported as a reason, never thrown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fcmConfig } from "../pushArch/providers/providerConfig.js";

const account = { type: "service_account", project_id: "project-4a46ffd6-fff3-469e-8c0",
  client_email: "rora-push-sender@example.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----\n" };
const pkg = { RORA_PUSH_ANDROID_PACKAGE: "com.rorasocial.app" };

test("an inline service-account JSON is ready", () => {
  const config = fcmConfig({ ...pkg, RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(account, null, 2) });
  assert.equal(config.ready, true);
  assert.deepEqual([config.projectId, config.clientEmail, config.appNamespace], [account.project_id, account.client_email, "com.rorasocial.app"]);
});

test("the file path still works, and inline wins when both are set", () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "fcm-")), "sa.json");
  writeFileSync(file, JSON.stringify({ ...account, project_id: "file-project-01" }));
  assert.equal(fcmConfig({ ...pkg, RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE: file }).projectId, "file-project-01");
  assert.equal(fcmConfig({ ...pkg, RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE: file,
    RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(account) }).projectId, account.project_id);
});

test("missing, malformed or incomplete credentials are reasons, not crashes", () => {
  assert.equal(fcmConfig(pkg).reason, "fcm_service_account_file_unset");
  assert.equal(fcmConfig({ ...pkg, RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: "{not json" }).reason, "fcm_service_account_unreadable");
  assert.equal(fcmConfig({ ...pkg, RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({ ...account, private_key: "" }) }).reason, "fcm_credentials_incomplete");
  assert.equal(fcmConfig({ RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify(account) }).reason, "fcm_android_package_invalid");
});
