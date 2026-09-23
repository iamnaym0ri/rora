/**
 * The whole path, against the real stack: a producer's notification, the real
 * outbox, and a fake provider transport.
 *
 * The unit suites inject fakes at every boundary, which is right for checking
 * decisions but proves nothing about persistence. This runs the ACTUAL
 * `pushInstallationModel`, `pushDeliveryModel` and `pushDispatchService`
 * against the isolated Phase 5 fixture — real PostgREST, real Postgres, real
 * `encryptField` sealing with the fixture's own keyring, and the real
 * `FOR UPDATE SKIP LOCKED` claim function.
 *
 * ONLY the provider transport is fake. Nothing here reaches Apple or Google,
 * and a mocked acceptance is contract evidence, not delivery evidence.
 *
 * Requires the isolated `rora-b2-trial` stack. Skips loudly rather than
 * failing when it is not running, because this proof is a local gate and not
 * a CI one.
 *
 *   node --test tests/pushDeliveryStack.pgproof.mjs
 */
import { test, before, after, skip } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const ENV_FILE = "/home/iamnaym0ri/projects/rora-p2-auth-networking/docs/mobile/staging/.local/backend.env";
const DB_CONTAINER = "rora-b2-trial-db-1";
const GATEWAY_CONTAINER = "rora-b2-trial-gateway-1";

// A range nothing else uses, so a failed run cannot collide with fixture data.
const USER_A = 920001;
const USER_B = 920002;

function docker(args, input) {
  return execFileSync("docker", args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"] });
}

// `-q` matters: without it psql also prints the command tag ("INSERT 0 1"),
// which lands in the returned string and turns a `returning id` into a value
// that silently becomes NaN. That produced a delivery row with a null
// event_id the first time this proof ran.
const sql = (statement) =>
  docker(["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A", "-c", statement]).trim();

let available = false;
let installationModel;
let deliveryModel;
let dispatch;
let contract;

before(async () => {
  if (!existsSync(ENV_FILE)) return;
  // The gateway, not PostgREST directly: supabase-js addresses `/rest/v1/...`
  // and raw PostgREST serves at the bare path, so talking to it straight
  // answers PGRST125 for every request.
  let gatewayIp;
  try {
    gatewayIp = docker(["inspect", GATEWAY_CONTAINER, "--format",
      '{{index .NetworkSettings.Networks "rora-b2-trial_default" "IPAddress"}}']).trim();
    docker(["exec", DB_CONTAINER, "pg_isready", "-U", "postgres"]);
  } catch { return; }
  if (!gatewayIp) return;

  // The fixture's own env, with the API host rewritten from the compose
  // network name to an address the host can reach. Nothing production here:
  // these are the trial stack's throwaway keys.
  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    let [, key, value] = match;
    if (key === "SUPABASE_URL") value = `http://${gatewayIp}:8000`;
    process.env[key] = value;
  }
  process.env.RORA_PUSH_ENABLED = "1";
  process.env.RORA_PUSH_ENVIRONMENT = "development";

  // Imported AFTER the env exists, because shared/db.js fails fast without it.
  installationModel = await import("../pushArch/pushInstallationModel.js");
  deliveryModel = await import("../pushArch/pushDeliveryModel.js");
  dispatch = await import("../pushArch/pushDispatchService.js");
  contract = await import("../pushArch/pushContract.js");

  // Does the migration exist here? If the table is absent every assertion
  // below would be about the wrong thing.
  const tables = sql("select count(*) from information_schema.tables where table_schema='public' and table_name in ('push_installations','push_deliveries');");
  if (tables !== "2") return;

  cleanup();
  for (const id of [USER_A, USER_B]) {
    // `require_registration_birthday_v1` refuses an account with no birthday
    // and one under sixteen. The fixture supplies a plainly adult date rather
    // than working around the guard: age enforcement is exactly the kind of
    // rule a test fixture must not teach anyone to bypass.
    sql(`insert into rora (id, username, name, password, email, birth_date) values (${id}, 'pushproof${id}', 'Push Proof', 'x', 'pushproof${id}@example.invalid', date '1995-04-12') on conflict (id) do nothing;`);
    sql(`insert into rora_main_settings (user_id, settings) values (${id}, '{"notifications":{"push":{"enabled":true}}}'::jsonb) on conflict (user_id) do update set settings = excluded.settings;`);
  }
  available = true;
});

function cleanup() {
  const ids = `${USER_A},${USER_B}`;
  try {
    sql(`delete from push_deliveries where user_id in (${ids});`);
    sql(`delete from push_installations where user_id in (${ids}) or installation_id in (select installation_id from push_installations where user_id is null and app_namespace='com.rorasocial.proof');`);
    sql(`delete from push_installations where app_namespace='com.rorasocial.proof';`);
    sql(`delete from inbox_events where user_id in (${ids});`);
    sql(`delete from notifications where user_id in (${ids}) or sender_id in (${ids});`);
    sql(`delete from rora_main_settings where user_id in (${ids});`);
    sql(`delete from rora where id in (${ids});`);
  } catch { /* a partial fixture is still worth clearing */ }
}

after(() => { if (available) cleanup(); });

const guard = (name, body) => test(name, async (t) => {
  if (!available) return skip("isolated rora-b2-trial stack with the push migration is not available");
  // Each case starts from no devices and no queue. Without this the first
  // test's registration is still live for the second, so an enqueue that
  // should fan out to one phone fans out to four and every later assertion is
  // about the wrong rows.
  resetPushRows();
  return body(t);
});

function resetPushRows() {
  const ids = `${USER_A},${USER_B}`;
  sql(`delete from push_deliveries where user_id in (${ids});`);
  sql(`delete from push_installations where app_namespace = 'com.rorasocial.proof';`);
  sql(`delete from inbox_events where user_id in (${ids});`);
  // The A→B case leaves B's preference off; restore both to the default the
  // cases assume.
  sql(`update rora_main_settings set settings = '{"notifications":{"push":{"enabled":true}}}'::jsonb where user_id in (${ids});`);
}

/** The provider stand-in, and the record of what it was handed. */
function transport(result = { accepted: true, uncertain: false, messageId: "proof-1", failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null }) {
  const sent = [];
  return {
    sent,
    deps: {
      ...dispatch.defaultDeps,
      providerStatus: () => ({
        enabled: true,
        environment: "development",
        apns: { ready: true, appNamespace: "com.rorasocial.proof", topic: "com.rorasocial.proof" },
        fcm: { ready: true, appNamespace: "com.rorasocial.proof", projectId: "proof" },
        available: { ios: true, android: true },
      }),
      sendApns: async (args) => { sent.push(args); return result; },
      sendFcm: async (args) => { sent.push(args); return result; },
    },
  };
}

async function registerDevice(userId, token) {
  return await installationModel.createAttachedInstallation({
    platform: "android", provider: "fcm",
    appNamespace: "com.rorasocial.proof", environment: "development",
    token, userId,
  });
}

/**
 * A notification to be delivered.
 *
 * Defaults to `friend_request_received`, which is account-level and carries no
 * Verse. A Verse-scoped type would make every case here depend on a membership
 * fixture as well — and the first draft of this proof did exactly that and
 * suppressed everything with `membership_ended`, which was the code behaving
 * correctly against a Verse that did not exist.
 */
function writeEvent(userId, eventType = "friend_request_received", navTarget = '{"route":"profile","userId":1}') {
  const actor = userId === USER_A ? USER_B : USER_A;
  if (eventType === 'friend_request_received') sql(`insert into notifications(user_id,sender_id,type,message) values(${userId},${actor},'friend_request','proof');`);
  const id = sql(
    `insert into inbox_events (user_id, actor_id, event_type, status, message, bucket, nav_target)
     values (${userId}, ${actor}, '${eventType}', 'unread', 'proof', 'requests', '${navTarget}'::jsonb)
     returning id;`,
  );
  // Fail here rather than let a NaN become a null event_id three assertions
  // later, where the error would be about the wrong thing entirely.
  assert.match(id, /^\d+$/, `expected an inbox event id, got ${JSON.stringify(id)}`);
  return Number(id);
}

guard("a real token is sealed at rest and only the sender ever sees it", async () => {
  const token = `proof-token-${"k".repeat(140)}`;
  const installation = await registerDevice(USER_A, token);

  // What the database actually holds.
  const stored = sql(`select token_sealed from push_installations where installation_id = '${installation.installation_id}';`);
  assert.ok(stored.startsWith("v1.push-device-token."), `expected a sealed envelope, got ${stored.slice(0, 24)}`);
  assert.ok(!stored.includes(token), "the plaintext token must not be recoverable from the row");

  // The row a caller reads carries no ciphertext at all.
  const view = await installationModel.findByInstallationId(installation.installation_id);
  assert.equal(view.token_sealed, undefined, "the ordinary read must not project the sealed token");

  // And the one function that may open it, does.
  assert.equal(await installationModel.readToken(installation.installation_id), token);
});

guard("producer to outbox to transport, with real persistence at every step", async () => {
  const token = `proof-token-${"m".repeat(140)}`;
  const installation = await registerDevice(USER_A, token);
  const eventId = writeEvent(USER_A);

  const h = transport();
  // The real enqueue, reading the real settings row and the real installation.
  const queued = await dispatch.enqueueForInboxEvent(
    { id: eventId, user_id: USER_A, event_type: "friend_request_received" },
    h.deps,
  );
  assert.equal(queued, 1);

  const row = sql(`select state, attempts, attachment_revision, category from push_deliveries where event_id = ${eventId};`);
  assert.equal(row, `queued|0|${installation.attachment_revision}|friendRequests`);

  // The real claim function, the real send path, the real completion RPC.
  const summary = await dispatch.runDispatchPass({ worker: "proof", batch: 10 }, h.deps);
  assert.equal(summary.accepted, 1, JSON.stringify(summary));

  assert.equal(h.sent.length, 1);
  assert.equal(h.sent[0].token, token, "the sender is handed the real token, decrypted from the row");
  // The payload that would have gone to a provider passes the privacy guard.
  assert.equal(contract.assertPayloadIsPrivacySafe(h.sent[0].payload), true);
  assert.equal(h.sent[0].payload.data.e, String(eventId));

  const final = sql(`select state, accepted_at is not null, provider_message_id from push_deliveries where event_id = ${eventId};`);
  assert.equal(final, "accepted|t|proof-1");
});

guard("a notification queued for A is suppressed once B holds the device", async () => {
  const token = `proof-token-${"n".repeat(140)}`;
  const installation = await registerDevice(USER_A, token);
  const eventId = writeEvent(USER_A);

  const h = transport();
  await dispatch.enqueueForInboxEvent({ id: eventId, user_id: USER_A, event_type: "friend_request_received" }, h.deps);

  // A signs out and B signs in on the same phone, through the real model.
  const detached = await installationModel.detachAccount({
    installationId: installation.installation_id,
    expectedRevision: installation.attachment_revision,
    reason: "logout",
  });
  const reattached = await installationModel.attachAccount({ installation: detached, userId: USER_B });
  assert.equal(Number(reattached.user_id), USER_B);

  const summary = await dispatch.runDispatchPass({ worker: "proof", batch: 10 }, h.deps);
  assert.equal(summary.suppressed, 1, JSON.stringify(summary));
  assert.equal(h.sent.length, 0, "nothing may reach the provider for the previous account");

  const state = sql(`select state, terminal_reason from push_deliveries where event_id = ${eventId};`);
  assert.equal(state, "suppressed|account_changed");
});

guard("A's replayed detach cannot take B's live registration away", async () => {
  const token = `proof-token-${"p".repeat(140)}`;
  const installation = await registerDevice(USER_A, token);
  const staleRevision = installation.attachment_revision;

  const detached = await installationModel.detachAccount({
    installationId: installation.installation_id, expectedRevision: staleRevision, reason: "logout",
  });
  await installationModel.attachAccount({ installation: detached, userId: USER_B });

  // The offline phone finally delivers A's detach, carrying the old revision.
  const replay = await installationModel.detachAccount({
    installationId: installation.installation_id, expectedRevision: staleRevision, reason: "logout",
  });
  assert.equal(replay, null, "a stale revision must match no row");
  assert.equal(
    sql(`select user_id from push_installations where installation_id = '${installation.installation_id}';`),
    String(USER_B),
  );
});

guard("a provider's invalid-token answer retires the registration it was about", async () => {
  const token = `proof-token-${"q".repeat(140)}`;
  const installation = await registerDevice(USER_A, token);
  const eventId = writeEvent(USER_A);

  const h = transport({
    accepted: false, uncertain: false, messageId: null,
    failureClass: contract.FAILURE_CLASS.INVALID_TOKEN, code: "UNREGISTERED",
    retryAfterSeconds: null, providerTimestampMs: null,
  });
  await dispatch.enqueueForInboxEvent({ id: eventId, user_id: USER_A, event_type: "friend_request_received" }, h.deps);
  const summary = await dispatch.runDispatchPass({ worker: "proof", batch: 10 }, h.deps);
  assert.equal(summary.failed, 1, JSON.stringify(summary));

  const disabled = sql(`select disabled_at is not null, disabled_reason from push_installations where installation_id = '${installation.installation_id}';`);
  assert.equal(disabled, "t|UNREGISTERED");

  // And the disabled row no longer blocks the partial unique index, so the
  // same device can register again with a fresh token.
  const replacement = await registerDevice(USER_A, `proof-token-${"r".repeat(140)}`);
  assert.notEqual(replacement.installation_id, installation.installation_id);
});

guard("the reconciliation sweep picks up a notification the inline enqueue missed", async () => {
  const token = `proof-token-${"s".repeat(140)}`;
  const installation = await registerDevice(USER_A, token);
  // The device has to predate the notification it missed, which is what the
  // inline path guarantees and what Phase 7's recovery read now requires: a
  // phone that attached afterwards is owed no backlog. The event below is
  // backdated five minutes, so the attachment is backdated past it.
  sql(`update push_installations set attached_at = now() - interval '30 minutes',
          created_at = now() - interval '30 minutes'
        where installation_id = '${installation.installation_id}';`);

  // Simulate the crash window: a committed notification with no delivery row,
  // old enough to be outside the sweep's settle margin.
  const eventId = writeEvent(USER_A);
  sql(`update inbox_events set created_at = now() - interval '5 minutes' where id = ${eventId};`);
  assert.equal(sql(`select count(*) from push_deliveries where event_id = ${eventId};`), "0");

  const h = transport();
  const result = await dispatch.reconcileMissedEvents({ lookbackMs: 15 * 60 * 1000, settleMs: 60 * 1000 }, h.deps);
  assert.ok(result.queued >= 1, `the sweep should have queued the orphan: ${JSON.stringify(result)}`);
  assert.equal(sql(`select count(*) from push_deliveries where event_id = ${eventId};`), "1");

  // Running it again writes nothing: the idempotency index absorbs it, which
  // is what makes the sweep safe to run over rows the inline path handled.
  const again = await dispatch.reconcileMissedEvents({ lookbackMs: 15 * 60 * 1000, settleMs: 60 * 1000 }, h.deps);
  assert.equal(again.queued, 0);
  assert.equal(sql(`select count(*) from push_deliveries where event_id = ${eventId};`), "1");
});

guard("an account with push switched off is never queued", async () => {
  sql(`update rora_main_settings set settings = '{"notifications":{"push":{"enabled":false}}}'::jsonb where user_id = ${USER_B};`);
  await registerDevice(USER_B, `proof-token-${"t".repeat(140)}`);
  const eventId = writeEvent(USER_B);

  const h = transport();
  assert.equal(await dispatch.enqueueForInboxEvent({ id: eventId, user_id: USER_B, event_type: "friend_request_received" }, h.deps), 0);
  assert.equal(sql(`select count(*) from push_deliveries where event_id = ${eventId};`), "0");
});

guard("a Verse notification whose membership has ended is suppressed at send", async () => {
  const token = `proof-token-${"u".repeat(140)}`;
  await registerDevice(USER_A, token);
  // A Verse this account is not a member of. Membership is re-read
  // immediately before sending precisely because it can end between the
  // notification being written and the phone being reached.
  const eventId = writeEvent(USER_A, "verse_member_joined", '{"route":"verse_enter","slug":"proof-verse","verseId":770001}');

  const h = transport();
  assert.equal(await dispatch.enqueueForInboxEvent({ id: eventId, user_id: USER_A, event_type: "verse_member_joined" }, h.deps), 1);
  const summary = await dispatch.runDispatchPass({ worker: "proof", batch: 10 }, h.deps);

  assert.equal(summary.suppressed, 1, JSON.stringify(summary));
  assert.equal(h.sent.length, 0);
  assert.equal(sql(`select terminal_reason from push_deliveries where event_id = ${eventId};`), "verse_unavailable");
});

guard("the operator's health read reports the queue and names nobody", async () => {
  const health = await deliveryModel.deliveryHealth();
  assert.ok(health && typeof health === "object");
  assert.ok(Object.hasOwn(health, "byState"));
  assert.ok(Object.hasOwn(health, "installations"));
  const serialised = JSON.stringify(health);
  assert.ok(!/token|user_id|"\d{6}"/.test(serialised), `health leaked an identifier: ${serialised}`);
});
