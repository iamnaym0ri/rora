/**
 * Fair push recovery, against the real outbox.
 *
 * The contract test next door proves the sweep's arithmetic against fakes.
 * This proves the thing fakes cannot: that the READ really does filter before
 * it limits, against real rows, a real anti-join and the real unique index.
 *
 * The window here is deliberately larger than the old 200-row limit, and the
 * hole is deliberately placed behind a long prefix of work that is already
 * done — which is the shape the defect needed, and the shape ordinary traffic
 * produces. Under the old read every one of those covered rows consumed the
 * budget, the filter then removed all of them, and the sweep returned nothing.
 *
 * ONLY the provider transport is fake. Nothing here reaches Apple or Google.
 *
 * Requires the isolated `rora-b2-trial` stack with the Phase 7 migration
 * applied. Skips loudly rather than failing when it is not there.
 *
 *   node --test --test-concurrency=1 tests/pushFairRecovery.pgproof.mjs
 */
import { test, before, after, skip } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const ENV_FILE = "/home/iamnaym0ri/projects/rora-p2-auth-networking/docs/mobile/staging/.local/backend.env";
const DB_CONTAINER = "rora-b2-trial-db-1";
const GATEWAY_CONTAINER = "rora-b2-trial-gateway-1";

// A range of its own, so this proof and `pushDeliveryStack.pgproof.mjs` cannot
// see each other's rows even when someone runs both.
const USER_A = 930001;
const USER_B = 930002;
const NAMESPACE = "com.rorasocial.proofp7";

// Bigger than the limit the defect was about, so "the budget was spent on
// finished work" is reproducible rather than asserted.
const WINDOW_SIZE = 260;
const COVERED_PREFIX = 240;

function docker(args, input) {
  return execFileSync("docker", args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"] });
}

// `-q` matters: without it psql also prints the command tag, which lands in the
// returned string and turns a `returning id` into a silent NaN.
const sql = (statement) =>
  docker(["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres",
    "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A", "-c", statement]).trim();

let available = false;
let installationModel;
let deliveryModel;
let dispatch;

before(async () => {
  if (!existsSync(ENV_FILE)) return;
  let gatewayIp;
  try {
    gatewayIp = docker(["inspect", GATEWAY_CONTAINER, "--format",
      '{{index .NetworkSettings.Networks "rora-b2-trial_default" "IPAddress"}}']).trim();
    docker(["exec", DB_CONTAINER, "pg_isready", "-U", "postgres"]);
  } catch { return; }
  if (!gatewayIp) return;

  for (const line of readFileSync(ENV_FILE, "utf8").split("\n")) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    let [, key, value] = match;
    if (key === "SUPABASE_URL") value = `http://${gatewayIp}:8000`;
    process.env[key] = value;
  }
  process.env.RORA_PUSH_ENABLED = "1";
  process.env.RORA_PUSH_ENVIRONMENT = "development";

  installationModel = await import("../pushArch/pushInstallationModel.js");
  deliveryModel = await import("../pushArch/pushDeliveryModel.js");
  dispatch = await import("../pushArch/pushDispatchService.js");

  // Without the Phase 7 function every assertion below would be about the
  // wrong thing, so say which piece is missing rather than failing obscurely.
  const ready = sql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.proname = 'push_find_recoverable_events_v1';`);
  if (ready !== "1") return;

  cleanup();
  for (const id of [USER_A, USER_B]) {
    // `require_registration_birthday_v1` refuses an account with no birthday
    // and one under sixteen. A fixture must not teach anyone to bypass an age
    // rule, so it supplies a plainly adult date.
    sql(`insert into rora (id, username, name, password, email, birth_date) values (${id}, 'fairrec${id}', 'Fair Recovery', 'x', 'fairrec${id}@example.invalid', date '1995-04-12') on conflict (id) do nothing;`);
    sql(`insert into rora_main_settings (user_id, settings) values (${id}, '{"notifications":{"push":{"enabled":true}}}'::jsonb) on conflict (user_id) do update set settings = excluded.settings;`);
  }
  available = true;
});

function cleanup() {
  const ids = `${USER_A},${USER_B}`;
  try {
    sql(`delete from push_deliveries where user_id in (${ids});`);
    sql(`delete from push_installations where app_namespace = '${NAMESPACE}';`);
    sql(`delete from inbox_events where user_id in (${ids});`);
    sql(`delete from rora_main_settings where user_id in (${ids});`);
    sql(`delete from rora where id in (${ids});`);
  } catch { /* a partial fixture is still worth clearing */ }
}

after(() => { if (available) cleanup(); });

const guard = (name, body) => test(name, async (t) => {
  if (!available) {
    return skip("isolated rora-b2-trial stack with the Phase 7 push migration is not available");
  }
  reset();
  return body(t);
});

function reset() {
  const ids = `${USER_A},${USER_B}`;
  sql(`delete from push_deliveries where user_id in (${ids});`);
  sql(`delete from push_installations where app_namespace = '${NAMESPACE}';`);
  sql(`delete from inbox_events where user_id in (${ids});`);
  sql(`update rora_main_settings set settings = '{"notifications":{"push":{"enabled":true}}}'::jsonb where user_id in (${ids});`);
}

function transport(result = { accepted: true, uncertain: false, messageId: "fair-1", failureClass: null, code: null, retryAfterSeconds: null, providerTimestampMs: null }) {
  const sent = [];
  return {
    sent,
    deps: {
      ...dispatch.defaultDeps,
      providerStatus: () => ({
        enabled: true,
        environment: "development",
        apns: { ready: true, appNamespace: NAMESPACE, topic: NAMESPACE },
        fcm: { ready: true, appNamespace: NAMESPACE, projectId: "fair" },
        available: { ios: true, android: true },
      }),
      sendApns: async (args) => { sent.push(args); return result; },
      sendFcm: async (args) => { sent.push(args); return result; },
    },
  };
}

/**
 * A device attached BEFORE the window, which is what makes it eligible for
 * everything the window contains. `attachedMinutesAgo` is the whole point of
 * the backfill guard, so it is a parameter rather than a constant.
 */
async function registerDevice(userId, token, attachedMinutesAgo = 60) {
  const installation = await installationModel.createAttachedInstallation({
    platform: "android", provider: "fcm",
    appNamespace: NAMESPACE, environment: "development",
    token, userId,
  });
  sql(`update push_installations
          set attached_at = now() - interval '${attachedMinutesAgo} minutes',
              created_at  = now() - interval '${attachedMinutesAgo} minutes'
        where installation_id = '${installation.installation_id}';`);
  return installation;
}

/**
 * `count` notifications spread across the sweep's window, oldest first.
 *
 * `tieEvery` gives a run of rows the same `created_at` on purpose: a fan-out
 * writes many notifications in one instant, and a cursor that cannot break a
 * timestamp tie either repeats it or steps over it.
 */
function writeWindow(userId, count, { tieEvery = 0 } = {}) {
  sql(`insert into inbox_events (user_id, actor_id, event_type, status, message, bucket, nav_target, created_at)
       select ${userId}, ${userId === USER_A ? USER_B : USER_A}, 'friend_request_received', 'unread',
              'fair-recovery', 'requests', '{}'::jsonb,
              now() - interval '12 minutes'
                    + (${tieEvery > 0 ? `(g / ${tieEvery})` : "g"} * interval '1 second')
         from generate_series(0, ${count - 1}) g;`);
  return sql(`select id from inbox_events where user_id = ${userId} order by created_at, id;`)
    .split("\n").filter(Boolean).map(Number);
}

/** Give an event a delivery row for every installation, as the inline path would. */
function coverFully(eventIds) {
  if (!eventIds.length) return;
  sql(`insert into push_deliveries (event_id, user_id, installation_id, attachment_revision, expires_at)
       select e.id, e.user_id, i.installation_id, i.attachment_revision, now() + interval '1 day'
         from inbox_events e
         cross join push_installations i
        where e.id in (${eventIds.join(",")})
          and i.app_namespace = '${NAMESPACE}' and i.user_id = e.user_id
       on conflict do nothing;`);
}

const deliveriesFor = (eventId) =>
  Number(sql(`select count(*) from push_deliveries where event_id = ${eventId};`));

guard("a hole behind 240 already-queued notifications is still recovered", async () => {
  await registerDevice(USER_A, `proof-token-${"a".repeat(140)}`);
  await registerDevice(USER_A, `proof-token-${"b".repeat(140)}`);
  const events = writeWindow(USER_A, WINDOW_SIZE);
  assert.equal(events.length, WINDOW_SIZE);

  // Everything the inline path handled, which in ordinary traffic is nearly
  // all of it.
  coverFully(events.slice(0, COVERED_PREFIX));
  const holes = events.slice(COVERED_PREFIX);
  for (const id of holes) assert.equal(deliveriesFor(id), 0);

  const h = transport();
  // The old limit exactly. The point is that it is now a page of REAL work.
  const result = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);

  assert.equal(result.recovered, holes.length, `every hole recovered: ${JSON.stringify(result)}`);
  assert.equal(
    result.scanned, holes.length,
    "covered notifications must never enter the budget — this is the defect, as a number",
  );
  assert.equal(result.queued, holes.length * 2, "two devices, so two delivery rows each");
  assert.equal(result.exhausted, false);
  for (const id of holes) assert.equal(deliveriesFor(id), 2);
  // And the covered prefix was left exactly as it was.
  assert.equal(deliveriesFor(events[0]), 2);
});

guard("the read this replaced finds nothing in the same window", async () => {
  // Not a test of the new code — a test of the claim that the old code was
  // broken, against the same rows. The old shape was: take the oldest `limit`
  // notifications in the window, THEN drop the ones already queued. Written
  // out as SQL it is obvious where the budget goes.
  await registerDevice(USER_A, `proof-token-${"n".repeat(140)}`);
  const events = writeWindow(USER_A, WINDOW_SIZE);
  coverFully(events.slice(0, COVERED_PREFIX));

  const legacy = sql(`
    select count(*) from (
      select e.id from inbox_events e
       where e.created_at >= now() - interval '15 minutes'
         and e.created_at <  now() - interval '1 minute'
       order by e.created_at asc
       limit 200
    ) page
    where not exists (select 1 from push_deliveries d where d.event_id = page.id);`);
  assert.equal(legacy, "0", "the old read returns no work: the limit was spent before the filter");

  const h = transport();
  const now = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);
  assert.equal(now.recovered, WINDOW_SIZE - COVERED_PREFIX, "the same window, read the other way round");
});

guard("partial fan-out is completed without duplicating the half that exists", async () => {
  const first = await registerDevice(USER_A, `proof-token-${"c".repeat(140)}`);
  await registerDevice(USER_A, `proof-token-${"d".repeat(140)}`);
  const events = writeWindow(USER_A, 12);
  coverFully(events);

  // One event reached only one of the two phones: the enqueue died halfway.
  const partial = events[3];
  sql(`delete from push_deliveries where event_id = ${partial} and installation_id <> '${first.installation_id}';`);
  assert.equal(deliveriesFor(partial), 1);

  const h = transport();
  const result = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);

  assert.equal(result.scanned, 1, "only the partly-covered event is candidate work");
  assert.equal(result.queued, 1, "the missing half only");
  assert.equal(deliveriesFor(partial), 2);
  assert.equal(
    Number(sql(`select count(*) from push_deliveries where event_id = ${partial} and installation_id = '${first.installation_id}';`)),
    1, "the half that already existed must not be written twice",
  );
});

guard("terminal work is never resurrected and never re-consumes the budget", async () => {
  await registerDevice(USER_A, `proof-token-${"e".repeat(140)}`);
  const events = writeWindow(USER_A, 8);
  coverFully(events);

  // The three outcomes that mean "this is finished, in one way or another".
  sql(`update push_deliveries set state = 'suppressed', terminal_at = now(), terminal_reason = 'category_off' where event_id = ${events[0]};`);
  sql(`update push_deliveries set state = 'failed', terminal_at = now(), terminal_reason = 'attempts_exhausted' where event_id = ${events[1]};`);
  sql(`update push_deliveries set state = 'expired', terminal_at = now(), terminal_reason = 'ttl' where event_id = ${events[2]};`);

  const h = transport();
  const result = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);

  assert.equal(result.scanned, 0, "a terminal row is still a row; none of these is candidate work");
  assert.equal(result.queued, 0);
  assert.equal(
    sql(`select state from push_deliveries where event_id = ${events[0]};`), "suppressed",
    "a suppressed delivery must not be returned to the queue",
  );
});

guard("a device attached after the window gets no backlog", async () => {
  await registerDevice(USER_A, `proof-token-${"f".repeat(140)}`);
  const events = writeWindow(USER_A, 10);
  // Nothing covered at all: every event is a hole for the first device.
  // Then a second phone attaches a moment ago.
  await registerDevice(USER_A, `proof-token-${"g".repeat(140)}`, 0);

  const h = transport();
  const result = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);

  assert.equal(result.recovered, 10);
  assert.equal(
    result.queued, 10,
    "one row per event, for the device that existed when it was written — not two",
  );
  for (const id of events) assert.equal(deliveriesFor(id), 1);
});

guard("an account with push switched off never enters the candidate set", async () => {
  // Left in, these are permanent budget consumers: they can never get a
  // delivery row, so they come back every pass ahead of real work.
  await registerDevice(USER_B, `proof-token-${"h".repeat(140)}`);
  sql(`update rora_main_settings set settings = '{"notifications":{"push":{"enabled":false}}}'::jsonb where user_id = ${USER_B};`);
  writeWindow(USER_B, 40);

  await registerDevice(USER_A, `proof-token-${"i".repeat(140)}`);
  const wanted = writeWindow(USER_A, 3);

  const h = transport();
  const result = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);

  assert.equal(result.scanned, 3, "the 40 unreachable notifications must not be scanned");
  assert.equal(result.recovered, 3);
  for (const id of wanted) assert.equal(deliveriesFor(id), 1);
});

guard("a budgeted pass resumes across a timestamp tie instead of repeating it", async () => {
  await registerDevice(USER_A, `proof-token-${"j".repeat(140)}`);
  // Five notifications per second: a fan-out, as the database actually stores it.
  const events = writeWindow(USER_A, 50, { tieEvery: 5 });
  assert.ok(
    Number(sql(`select count(*) from (select created_at from inbox_events where user_id = ${USER_A} group by created_at having count(*) > 1) t;`)) > 0,
    "the fixture must actually contain ties",
  );

  const h = transport();
  const first = await dispatch.reconcileMissedEvents({ pageSize: 10, maxEvents: 20 }, h.deps);
  assert.equal(first.scanned, 20);
  assert.equal(first.exhausted, true);
  assert.ok(first.resumeAfter, "an exhausted pass hands back where to continue");

  const second = await dispatch.reconcileMissedEvents({ pageSize: 10, maxEvents: 20, resumeAfter: first.resumeAfter }, h.deps);
  assert.equal(second.scanned, 20, "the next twenty, not the same twenty");

  const third = await dispatch.reconcileMissedEvents({ pageSize: 10, maxEvents: 20, resumeAfter: second.resumeAfter }, h.deps);
  assert.equal(third.scanned, 10, "fifty events, so ten are left");
  assert.equal(third.exhausted, false);
  assert.equal(third.resumeAfter, null, "a finished window clears the cursor");

  // Every one of the fifty, and each exactly once.
  assert.equal(Number(sql(`select count(*) from push_deliveries where user_id = ${USER_A};`)), 50);
  for (const id of events) assert.equal(deliveriesFor(id), 1);
});

guard("concurrent sweeps and a repeated pass write no duplicate deliveries", async () => {
  await registerDevice(USER_A, `proof-token-${"k".repeat(140)}`);
  await registerDevice(USER_A, `proof-token-${"l".repeat(140)}`);
  const events = writeWindow(USER_A, 30);

  const h = transport();
  // Two workers on the same window at the same time. The unique index is what
  // makes this safe, so run it rather than assert it from the schema.
  const [left, right] = await Promise.all([
    dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps),
    dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps),
  ]);
  assert.equal(left.queued + right.queued, 60, "sixty rows written in total, however the two split it");

  const again = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);
  assert.equal(again.scanned, 0);
  assert.equal(again.queued, 0);

  assert.equal(Number(sql(`select count(*) from push_deliveries where user_id = ${USER_A};`)), 60);
  for (const id of events) assert.equal(deliveriesFor(id), 2);
});

guard("recovered notifications reach the transport through the ordinary dispatch pass", async () => {
  // Recovery that queues a row nothing ever sends would be a hole with extra
  // steps, so follow one all the way to the fake provider.
  await registerDevice(USER_A, `proof-token-${"m".repeat(140)}`);
  const events = writeWindow(USER_A, 5);
  // The notification the emitter's process died halfway through.
  sql(`insert into notifications(user_id, sender_id, type, message)
       select ${USER_A}, ${USER_B}, 'friend_request', 'fair-recovery'
       from generate_series(1, ${events.length});`);

  const h = transport();
  const recovered = await dispatch.reconcileMissedEvents({ pageSize: 200 }, h.deps);
  assert.equal(recovered.queued, 5);

  const summary = await dispatch.runDispatchPass({ worker: "fair-proof", batch: 10 }, h.deps);
  assert.equal(summary.accepted, 5, `all five accepted by the fake provider: ${JSON.stringify(summary)}`);
  assert.equal(h.sent.length, 5);
  // The payload rule does not relax because a notification arrived late.
  for (const call of h.sent) {
    assert.deepEqual(Object.keys(call.payload.data).sort(), ["a", "c", "e", "v"]);
  }
});
