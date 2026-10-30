/**
 * PS-MON-API-034 (owner C3): an error tracker that receives the SAME minimised
 * events the logger writes (already passed through logPrivacy), never raw
 * arguments. No SDK: a Sentry-compatible envelope over HTTPS (Sentry, or a
 * self-hosted GlitchTip, which accepts the same envelope). Inert unless
 * RORA_ERROR_TRACKER_DSN is set (an owner step: the provider joins the named
 * processor list in the privacy text). Error and fatal events only; at most
 * 30 a minute; a 3 s timeout; it never throws and never logs (no loop).
 */
import { randomBytes } from "node:crypto";

const PER_MINUTE = 30;
const TIMEOUT_MS = 3000;

/** https://<publicKey>@<host>/<projectId> → the envelope endpoint and auth, or null. */
export function parseDsn(raw) {
  try {
    const url = new URL(String(raw || "").trim());
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "");
    if (url.protocol !== "https:" || !url.username || !/^\d{1,12}$/.test(projectId)) return null;
    return { endpoint: `${url.origin}/api/${projectId}/envelope/`, publicKey: url.username, dsn: `${url.protocol}//${url.username}@${url.host}/${projectId}` };
  } catch { return null; }
}

/** The event built from one minimised log call (fields object and message). */
export function buildEvent({ level, fields = {}, message = null, now = Date.now(), release = null, environment = null }) {
  const { err, error, ...rest } = fields || {};
  const problem = err || error || null;
  const event = {
    event_id: randomBytes(16).toString("hex"), timestamp: now / 1000, platform: "node", logger: "rora-backend",
    level: level >= 60 ? "fatal" : "error",
    ...(message ? { message: { formatted: String(message).slice(0, 500) } } : {}),
    tags: { service: "rora-backend", ...(typeof rest.context === "string" ? { context: rest.context.slice(0, 120) } : {}) },
    extra: rest,
    ...(release ? { release: String(release).slice(0, 64) } : {}),
    ...(environment ? { environment: String(environment).slice(0, 32) } : {}),
  };
  if (problem && typeof problem === "object") {
    event.exception = { values: [{ type: problem.type || "Error", value: problem.message || problem.code || problem.type || "Error",
      ...(Array.isArray(problem.frames) && problem.frames.length ? { stacktrace: { frames: problem.frames.slice().reverse().map((f) => ({ function: String(f) })) } } : {}) }] };
    if (problem.code) event.tags.code = String(problem.code).slice(0, 80);
  }
  return event;
}

export function createErrorTracker({ dsn = process.env.RORA_ERROR_TRACKER_DSN, fetchImpl = globalThis.fetch, now = () => Date.now(),
  release = process.env.RAILWAY_GIT_COMMIT_SHA || null, environment = process.env.NODE_ENV || null } = {}) {
  const target = parseDsn(dsn);
  let windowStart = 0, sent = 0;
  const stats = { sent: 0, dropped: 0, failed: 0 };
  function capture(level, args) {
    if (!target || typeof fetchImpl !== "function" || level < 50) return false;
    try {
      const t = now();
      if (t - windowStart >= 60_000) { windowStart = t; sent = 0; }
      if (sent >= PER_MINUTE) { stats.dropped += 1; return false; }
      sent += 1;
      const fields = args.find((a) => a && typeof a === "object" && !Array.isArray(a)) || {};
      const message = args.find((a) => typeof a === "string") || null;
      const event = buildEvent({ level, fields, message, now: t, release, environment });
      const body = `${JSON.stringify({ event_id: event.event_id, sent_at: new Date(t).toISOString(), dsn: target.dsn })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}\n`;
      Promise.resolve(fetchImpl(target.endpoint, { method: "POST", body, signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${target.publicKey}, sentry_client=rora-backend/1` } }))
        .then((res) => { if (res && res.ok === false) stats.failed += 1; else stats.sent += 1; }, () => { stats.failed += 1; });
      return true;
    } catch { stats.failed += 1; return false; }
  }
  return { enabled: Boolean(target), capture, stats };
}
