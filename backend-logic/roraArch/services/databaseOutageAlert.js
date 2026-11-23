// 2.2.19z uptime monitor, the VPS-down case. The uptime checker runs on the data VPS and records into the database
// there (infra/vps/uptime-check.py, migration 68), so when the data VPS or its database is down it can neither check
// nor alert. The API notices instead: it probes the database every 20 s and, after 2 minutes without it, emails the
// same operator address the checker uses (RORA_MAINTENANCE_ALERT_EMAIL, else RORA_MEDIA_ALERT_EMAIL) through the
// existing transactional sender; and once more when the database answers again. If the API and the data VPS are both
// down at once, nobody sends anything: the report says so plainly.
//
// Per process, in memory: nothing here touches the database except the probe. A restart during an outage starts the
// 2 minutes again. The message names the database and times only, never an account, a URL or provider text.
import { logger } from "../../shared/logger.js";

export const OUTAGE_MS = 2 * 60 * 1000;
export const PROBE_INTERVAL_MS = 20 * 1000;
export const PROBE_TIMEOUT_MS = 5000;
export const RESEND_GAP_MS = 60 * 1000;
const LABEL = "Database (seen from the API)";

async function defaultSend(message) {
  const { sendTransactionalEmail } = await import("./emailSender.js");
  return sendTransactionalEmail(message);
}

async function defaultProbe() {
  const { supabase } = await import("../../shared/db.js");
  let timer;
  try {
    const { error } = await Promise.race([
      supabase.from("rora").select("id").limit(1),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("probe timed out")), PROBE_TIMEOUT_MS);
        timer.unref?.();
      }),
    ]);
    return !error;
  } finally {
    clearTimeout(timer);
  }
}

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
const FOOTER = "Sent by the Rora API, because the uptime checker on the data server cannot run or record while the database is unreachable. If the API and the data server are both down at once, no alert is sent.";

export function createDatabaseOutageAlert({ env = process.env, probe = defaultProbe, send = defaultSend, now = Date.now, log = logger } = {}) {
  let failingSince = null;
  let failures = 0;
  let downSentAt = null;
  let upOwed = null;
  let nextAttemptAt = 0;

  const route = () => String(env.RORA_MAINTENANCE_ALERT_EMAIL || env.RORA_MEDIA_ALERT_EMAIL || "").trim();

  async function deliver(message, at) {
    const to = route();
    if (!to) { log.error?.({ context: "uptime.database" }, "Uptime alert route not configured"); return false; }
    if (at < nextAttemptAt) return false;
    nextAttemptAt = at + RESEND_GAP_MS;
    try {
      const result = await send({ to, purpose: "uptime_alert", ...message });
      if (result?.sent !== true) throw new Error("not accepted");
      nextAttemptAt = 0;
      return true;
    } catch {
      log.error?.({ context: "uptime.database" }, "Uptime alert delivery failed");
      return false;
    }
  }

  return {
    state: () => ({ failingSince, failures, downSentAt, upOwed: upOwed !== null }),
    /** One probe. Never throws. */
    async tick() {
      const at = now();
      let ok = false;
      try { ok = (await probe()) === true; } catch { ok = false; }
      if (ok) {
        if (failingSince !== null && downSentAt !== null) {
          upOwed = { since: failingSince, until: at, failures };
          log.warn?.({ context: "uptime.database", downMs: at - failingSince }, "Database reachable again");
        }
        failingSince = null; failures = 0; downSentAt = null;
        if (upOwed) {
          const minutes = Math.max(1, Math.round((upOwed.until - upOwed.since) / 60000));
          const sent = await deliver({
            subject: `Rora is back UP: ${LABEL} (down about ${minutes} min)`,
            text: [`The API reaches the database again since ${iso(upOwed.until)}.`,
              `It could not reach it from ${iso(upOwed.since)} (${upOwed.failures} failed probes, every ${PROBE_INTERVAL_MS / 1000} s).`,
              "Details: admin portal > Platform > Uptime (the checker resumes recording on its next minute).", FOOTER].join("\n\n"),
          }, at);
          if (sent) upOwed = null;
        }
        return { ok: true };
      }
      failures += 1;
      if (failingSince === null) {
        failingSince = at;
        log.warn?.({ context: "uptime.database" }, "Database probe failed");
      }
      if (downSentAt === null && at - failingSince >= OUTAGE_MS) {
        const sent = await deliver({
          subject: `Rora is DOWN: ${LABEL}`,
          text: [`The API has not reached the database since ${iso(failingSince)} (${failures} failed probes, every ${PROBE_INTERVAL_MS / 1000} s).`,
            "The data server (rora-data-vps) or its database is probably down; the website and apps cannot load data.",
            "You will get one more email when the API reaches it again.", FOOTER].join("\n\n"),
        }, at);
        if (sent) { downSentAt = at; upOwed = null; }
      }
      return { ok: false };
    },
  };
}

/** Starts the probe loop. Wrapped by the caller: a failure here never affects request serving. */
export function startDatabaseOutageAlert({ intervalMs = PROBE_INTERVAL_MS, ...options } = {}) {
  const alert = createDatabaseOutageAlert(options);
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    alert.tick().finally(() => { running = false; });
  }, intervalMs);
  timer.unref?.();
  return { alert, stop: () => clearInterval(timer) };
}
