import crypto from "crypto";
import dotenv from "dotenv";
dotenv.config();

import { logger } from "../shared/logger.js";
import { observerApiBaseUrl, observerConfig } from "../observerArch/config.js";

const token = String(process.env.RORA_OBSERVER_TOKEN || "").trim();
if (!token) throw new Error("RORA_OBSERVER_TOKEN is required for the resident observer process.");

const baseUrl = observerApiBaseUrl();
const config = observerConfig();
let stopping = false;
let activeController = null;

async function sleep(ms) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function sweep() {
  const sweepId = crypto.randomUUID();
  activeController = new AbortController();
  const timeout = setTimeout(() => activeController.abort(), Math.max(30_000, config.collectorTimeoutMs * 10));
  try {
    const response = await fetch(`${baseUrl}/sweeps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Idempotency-Key": sweepId },
      body: JSON.stringify({ sweepId }),
      signal: activeController.signal,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.error || `Observer API returned ${response.status}`), { code: body.code || "observer_api_failed" });
    logger.info({ context: "residentObserver", sweepId, lifecycle: body.lifecycle, observations: body.observations, sourcesFailed: body.sourcesFailed, anomalies: body.anomalies, intelligenceCalls: body.intelligenceCalls }, "Resident observer sweep completed");
  } catch (error) {
    logger.error({ context: "residentObserver", sweepId, err: { code: error?.code, name: error?.name, message: error?.message } }, "Resident observer sweep failed");
  } finally {
    clearTimeout(timeout);
    activeController = null;
  }
}

function stop(signal) {
  stopping = true;
  activeController?.abort();
  logger.info({ context: "residentObserver", signal }, "Resident observer stopping");
}

process.once("SIGTERM", () => stop("SIGTERM"));
process.once("SIGINT", () => stop("SIGINT"));

do {
  const started = Date.now();
  await sweep();
  if (process.argv.includes("--once")) break;
  const waitMs = Math.max(1_000, config.sweepIntervalMs - (Date.now() - started));
  if (!stopping) await sleep(waitMs);
} while (!stopping);
