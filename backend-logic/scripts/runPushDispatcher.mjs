import { recoverDmNotifications } from "../pushArch/dmNotificationProducer.js";
/**
 * The push dispatcher — Railway Cron service, or a resident loop.
 *
 * This dispatcher runs separately from the backend's essential-job scheduler.
 * `--watch` follows the resident-observer sleep loop and SIGTERM pattern so
 * notification recovery does not have to wait for an external cron tick.
 *
 *   node scripts/runPushDispatcher.mjs            # one pass, then exit
 *   node scripts/runPushDispatcher.mjs --watch    # resident, until SIGTERM
 *   node scripts/runPushDispatcher.mjs --reconcile-only
 *
 * SAFETY. With `RORA_PUSH_ENABLED` unset — which is the default, and the state
 * this branch ships in — provider dispatch claims nothing and reaches no
 * provider. DM inbox recovery still runs and can write inbox events. There is
 * no provider send without both the flag and a real credential file.
 *
 * Multiple instances are safe: the claim is `FOR UPDATE SKIP LOCKED` inside a
 * SQL function, and a worker that dies mid-batch has its rows reclaimed by
 * whichever worker runs next.
 */
import { hostname } from "node:os";
import { logger } from "../shared/logger.js";
import { runDispatchPass, reconcileMissedEvents, settleUnconfirmedBindings } from "../pushArch/pushDispatchService.js";
import { pushProviderStatus } from "../pushArch/providers/providerConfig.js";
import { pruneAccountDevices } from "../pushArch/pushInstallationModel.js";
import { closeApnsSessions } from "../pushArch/providers/apnsAdapter.js";

const watch = process.argv.includes("--watch");
const reconcileOnly = process.argv.includes("--reconcile-only");
const intervalMs = Math.max(2_000, Number(process.env.RORA_PUSH_DISPATCH_INTERVAL_MS || 5_000));
const batch = Math.min(200, Math.max(1, Number(process.env.RORA_PUSH_DISPATCH_BATCH || 25)));

// Identifies the lease holder in `push_deliveries.lease_owner`. Host plus pid,
// so two workers on one machine are still distinguishable when reading a
// stuck queue.
const worker = `${hostname()}:${process.pid}`;

let stopping = false;
const stop = (signal) => { stopping = true; logger.info({ context: "push.dispatcher", signal }, "Push dispatcher stopping"); };
process.once("SIGTERM", () => stop("SIGTERM"));
process.once("SIGINT", () => stop("SIGINT"));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The recovery sweep's resume point, carried between passes of a resident
// worker. It is set only when a pass ran out of budget before the end of its
// window; a finished window clears it so the next pass starts at the window's
// beginning again. Deliberately process-local: a restart losing it is the same
// safe state as a finished window, and persisting it would be a durable way to
// step over a notification forever.
let recoveryCursor = null;

// Bindings a registration could neither confirm nor undo are settled about
// once a minute (pushDispatchService.settleUnconfirmedBindings): never sent
// to meanwhile, then confirmed or detached from the rows themselves.
const SETTLE_EVERY_MS = 60_000;
let lastSettle = 0;
// 2.2.19k S3: account-switch devices unseen for 400 days (their cookie's lifetime) are deleted, with their links
// and push secondary bindings, on this timer, so the deletion never waits for device traffic.
const PRUNE_DEVICES_EVERY_MS = 10 * 60_000;
let lastDevicePrune = 0;

async function pass() {
  // The sweep that closes the event-commit/enqueue gap. Cheap — the read
  // filters out work that is already queued, so the budget is spent on holes.
  const dm = await recoverDmNotifications({ limit: batch });
  const reconciled = await reconcileMissedEvents({ resumeAfter: recoveryCursor });
  recoveryCursor = reconciled.resumeAfter || null;
  if (reconciled.exhausted) {
    // Recovery did not reach the end of its window. Say so: the next pass
    // resumes, but sustained exhaustion means holes are being made faster
    // than they are being closed and that is an operator's decision to make.
    logger.warn(
      { context: "push.dispatcher", scanned: reconciled.scanned, queued: reconciled.queued },
      "Push recovery ran out of budget before the end of its window",
    );
  }
  if (reconciled.unavailable) {
    logger.warn({ context: "push.dispatcher", reason: reconciled.unavailable }, "Push recovery is not available");
  }
  if (reconcileOnly) return { dm, reconciled };
  if (Date.now() - lastDevicePrune >= PRUNE_DEVICES_EVERY_MS) {
    lastDevicePrune = Date.now();
    const pruned = await pruneAccountDevices();
    if (pruned) logger.info({ context: "push.dispatcher", pruned }, "Account-switch devices unseen for 400 days deleted");
  }
  let settled = null;
  if (Date.now() - lastSettle >= SETTLE_EVERY_MS) {
    lastSettle = Date.now();
    settled = await settleUnconfirmedBindings();
  }
  const summary = await runDispatchPass({ worker, batch });
  return { dm, reconciled, ...(settled ? { settled } : {}), ...summary };
}

try {
  const status = pushProviderStatus();
  logger.info(
    {
      context: "push.dispatcher", worker, watch,
      enabled: status.enabled, environment: status.environment,
      // Whether a provider is configured, never anything about the credential.
      providers: status.available,
    },
    status.enabled ? "Push dispatcher starting" : "Push dispatcher starting with provider delivery disabled; DM inbox recovery remains active",
  );

  let failures = 0;
  do {
    const started = Date.now();
    try {
      const summary = await pass();
      failures = 0;
      // Quiet passes are the normal case; do not narrate them.
      if (summary.claimed || summary.reconciled?.queued) {
        logger.info({ context: "push.dispatcher", ...summary }, "Push dispatch pass");
      }
    } catch (error) {
      failures += 1;
      logger.error({ err: error, context: "push.dispatcher", failures }, "Push dispatch pass failed");
      if (!watch) throw error;
      // Back off rather than spin against a database that is down.
      await sleep(Math.min(60_000, intervalMs * 2 ** Math.min(failures, 5)));
      continue;
    }
    if (!watch) break;
    await sleep(Math.max(0, intervalMs - (Date.now() - started)));
  } while (!stopping);

  process.exitCode = 0;
} catch (error) {
  logger.error({ err: error, context: "push.dispatcher" }, "Push dispatcher failed");
  process.exitCode = 1;
} finally {
  // An open HTTP/2 session keeps the event loop alive and a cron job that
  // never exits looks like a hung job.
  closeApnsSessions();
}
