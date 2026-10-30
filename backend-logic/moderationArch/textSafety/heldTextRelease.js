/**
 * PS-SAFE-API-011: release a held write as the ORIGINAL write.
 *
 * The stored request (method, the path it was sent to, the body as sent, the
 * allowed query context, the Idempotency-Key and X-Rora-Client headers) is
 * dispatched AS THE SENDER into
 * the router that served it (mainController at /rora/main, verseController at
 * /verses), after the one app-level gate with authority meaning
 * (emergencyMiddleware: writes disabled, lockdown). Express itself matches
 * the route, so every router-level gate (e.g. Verse containment) and every
 * route middleware runs again:
 *   - requireAuth runs FOR REAL against a fresh synthetic session holding only
 *     the sender's session user and no cached verdict, so the sender's CURRENT
 *     account state decides (missing, banned, suspended, pending deletion,
 *     legal acceptance, age);
 *   - membership, blocks, the thread and the target are the handler's own checks;
 *   - the rate limit is the sender's own;
 *   - validation runs on the body exactly as sent (validate.js RAW_BODY);
 *   - the text gate admits exactly the approved text (its digest) on exactly
 *     this surface (HELD_TEXT_RELEASE), and nothing else;
 *   - the original operation id travels as it did (Idempotency-Key header,
 *     :operationId or body actionKey), so a reliable route answers a repeat
 *     from its receipt.
 * Transport-only app middleware (origin lock, CORS, cookies, the session store,
 * CSRF, the client-version gate) is not run: this request does not arrive over
 * HTTP and creates no session.
 *
 * Outcome (heldTextService.releaseHeldText records it):
 *   released  — a 2xx answer;
 *   refused   — a definite refusal (3xx or 4xx other than 429) of this attempt;
 *   retry     — an answer TYPED as given before any write (PRE_WRITE_RETRY:
 *               the rate limiter's 429, the auth, emergency and text gates'
 *               503 codes, the reliable layer's "nothing was changed"):
 *               nothing written, try again later;
 *   in_doubt  — everything else: an error, no answer, any other 5xx (a 503
 *               outcome_unknown included: the media/messaging vocabulary uses
 *               it for a write that may have committed, shared/mediaErrors.js).
 * A status family is never evidence that nothing was written (the iMac's
 * review #1289, R1).
 */
import { EventEmitter } from "node:events";
import { logger } from "../../shared/logger.js";
import { HELD_TEXT_RELEASE } from "./heldTextService.js";

export const RELEASE_MOUNTS = Object.freeze([
  Object.freeze({ path: "/rora/main", load: async () => (await import("../../roraArch/mainController.js")).default }),
  Object.freeze({ path: "/verses", load: async () => (await import("../../verseArch/verseController.js")).default }),
]);
export const RELEASE_TIMEOUT_MS = 30_000;

/** Every route under a router (recursively) that carries a text gate: { method, path, surface, receipt }. */
export function gatedRoutes(router) {
  const out = [];
  const walk = (stack) => {
    for (const layer of stack || []) {
      if (layer.route) {
        const gate = layer.route.stack.find((l) => l.handle?.textScreeningSurface);
        if (!gate) continue;
        for (const [method, on] of Object.entries(layer.route.methods || {})) {
          if (on && method !== "_all") out.push({ method: method.toUpperCase(), path: layer.route.path, surface: gate.handle.textScreeningSurface, receipt: gate.handle.textScreeningReceipt || null });
        }
      } else if (Array.isArray(layer.handle?.stack)) walk(layer.handle.stack);
    }
  };
  walk(router?.stack);
  return out;
}

/**
 * 503 codes answered only by gates that run before any handler writes: the
 * account check (requireAuth), the internal-auth header check, the emergency
 * gate (lockdown, writes disabled, its own database check), the text gate, and
 * the reliable layer's explicit "Nothing was changed" answer.
 */
export const PRE_WRITE_RETRY_CODES = Object.freeze(new Set([
  "account_status_unavailable", "internal_auth_unavailable", "platform_lockdown", "writes_disabled",
  "database_unavailable", "text_screening_unavailable", "reliable_operation_unavailable",
]));

/** The outcome of one answer. */
export function classifyAnswer(status, body) {
  const code = typeof body?.code === "string" ? body.code : null;
  // Held again is not released (defence in depth: the gate admits the approved text).
  if (code === "content_held") return { kind: "refused", status: 409, code: "held_again" };
  if (status >= 200 && status < 300) return { kind: "released", status };
  // The rate limiter's answer carries no code (mainController/verseController rateLimit).
  if (status === 429 && code === null) return { kind: "retry", status, code: "rate_limited" };
  if (status === 503 && PRE_WRITE_RETRY_CODES.has(code)) return { kind: "retry", status, code };
  if (status >= 300 && status < 500 && status !== 429) return { kind: "refused", status, code };
  return { kind: "in_doubt", status, code };
}

async function defaultSessionUser(userId) {
  const { loadSessionUserForId } = await import("../../roraArch/services/identityService.js");
  return (await loadSessionUserForId(userId))?.sessionUser ?? null;
}

function runChain(handlers, req, res, done) {
  let index = 0;
  const next = (err) => {
    if (err) return done(err);
    const handler = handlers[index++];
    if (!handler) return done();
    try {
      const pending = handler(req, res, next);
      if (pending && typeof pending.catch === "function") pending.catch(done);
    } catch (error) { done(error); }
  };
  next();
}

function syntheticExchange({ row, request, mount, sessionUser, timeoutMs }) {
  let resolve;
  const result = new Promise((r) => { resolve = r; });
  let settled = false;
  const finish = (outcome) => {
    if (settled) {
      // A late answer after the timeout: the item already reads in doubt.
      logger.warn({ heldId: row.id, kind: outcome.kind, status: outcome.status, context: "heldText.release" }, "Held-text release answered after its timeout");
      return;
    }
    settled = true; clearTimeout(timer); resolve(outcome);
  };
  const timer = setTimeout(() => finish({ kind: "in_doubt", code: "release_timeout" }), timeoutMs);
  timer.unref?.();

  const headers = { "content-type": "application/json" };
  for (const [name, value] of Object.entries(request.headers || {})) {
    if (["idempotency-key", "x-rora-client"].includes(String(name).toLowerCase()) && typeof value === "string") headers[String(name).toLowerCase()] = value;
  }
  const url = String(request.url);
  const session = {
    user: { ...sessionUser }, cookie: {},
    save(cb) { cb?.(); }, regenerate(cb) { cb?.(); }, destroy(cb) { cb?.(); }, reload(cb) { cb?.(); }, touch() {},
  };
  const req = new EventEmitter();
  Object.assign(req, {
    method: String(row.route_method).toUpperCase(),
    url: url.slice(mount.path.length) || "/", originalUrl: url, baseUrl: mount.path,
    // The query context the route's runtime reads (verseType, verseId), as sent.
    headers, body: structuredClone(request.body ?? {}), query: { ...(request.query || {}) }, params: {},
    session, sessionID: `held-text-release:${row.id}`,
    ip: "127.0.0.1", ips: [], protocol: "https", secure: true, hostname: "held-text-release", complete: true, httpVersion: "1.1",
    socket: { remoteAddress: "127.0.0.1", encrypted: true }, connection: { remoteAddress: "127.0.0.1", encrypted: true },
    get(name) { return headers[String(name).toLowerCase()]; },
    header(name) { return headers[String(name).toLowerCase()]; },
    is() { return false; }, accepts() { return "json"; },
    pause() {}, resume() {}, pipe() {}, unpipe() {}, destroy() {},
  });
  Object.defineProperty(req, "path", { enumerable: true, get() { return String(this.url || "/").split("?")[0]; } });
  req[HELD_TEXT_RELEASE] = Object.freeze({ heldId: row.id, surface: row.surface, digest: row.text_digest });

  const answerHeaders = {};
  const res = new EventEmitter();
  Object.assign(res, {
    statusCode: 200, locals: {}, headersSent: false, writableEnded: false, finished: false, req,
    status(code) { this.statusCode = Number(code); return this; },
    set(field, value) {
      if (field && typeof field === "object") for (const [k, v] of Object.entries(field)) answerHeaders[k.toLowerCase()] = v;
      else answerHeaders[String(field).toLowerCase()] = value;
      return this;
    },
    header(field, value) { return this.set(field, value); },
    setHeader(field, value) { answerHeaders[String(field).toLowerCase()] = value; return this; },
    getHeader(field) { return answerHeaders[String(field).toLowerCase()]; },
    removeHeader(field) { delete answerHeaders[String(field).toLowerCase()]; },
    append() { return this; }, vary() { return this; }, type() { return this; }, location() { return this; },
    cookie() { return this; }, clearCookie() { return this; },
    json(body) { return this.end(body); },
    send(body) { return this.end(body); },
    sendStatus(code) { this.statusCode = Number(code); return this.end(); },
    redirect() { this.statusCode = 302; return this.end(); },
    end(body) {
      if (this.writableEnded) return this;
      this.writableEnded = true; this.finished = true; this.headersSent = true;
      finish(classifyAnswer(this.statusCode, body));
      setImmediate(() => { this.emit("finish"); this.emit("close"); });
      return this;
    },
  });
  req.res = res;
  const failed = (err) => {
    if (res.writableEnded) return;
    if (err) {
      logger.error({ code: err?.code, heldId: row.id, context: "heldText.release" }, "Held-text release raised; outcome unknown");
      return finish({ kind: "in_doubt", code: "release_error" });
    }
    // The routers fell through without answering: no route took the request.
    finish({ kind: "refused", status: 404, code: "held_route_unavailable" });
  };
  return { req, res, result, failed };
}

/**
 * Perform the held write `row` (a held_texts row in state releasing) as its
 * sender. Returns { kind, status, code }. Never throws for an outcome.
 */
export async function dispatchHeldRelease(row, { mounts = RELEASE_MOUNTS, appGates = null, sessionUserFor = defaultSessionUser, timeoutMs = RELEASE_TIMEOUT_MS } = {}) {
  const request = row?.request || {};
  const url = String(request.url || "");
  const mount = mounts.find((m) => url === m.path || url.startsWith(`${m.path}/`));
  if (!mount) return { kind: "refused", status: 410, code: "held_route_unavailable" };
  const router = await mount.load();
  // The route that held it must still exist, with its text gate, for this surface.
  const known = gatedRoutes(router).some((r) => r.method === String(row.route_method).toUpperCase() && r.path === request.routePath && r.surface === row.surface);
  if (!known) return { kind: "refused", status: 410, code: "held_route_unavailable" };
  let sessionUser;
  try { sessionUser = await sessionUserFor(row.user_id); }
  catch (err) {
    logger.error({ code: err?.code, heldId: row.id, context: "heldText.release" }, "Sender account unreadable; release not attempted");
    return { kind: "retry", status: 503, code: "sender_unavailable" };
  }
  if (!sessionUser) return { kind: "refused", status: 410, code: "sender_account_missing" };
  const gates = appGates || [(await import("../emergencyMiddleware.js")).default];
  const { req, res, result, failed } = syntheticExchange({ row, request, mount, sessionUser, timeoutMs });
  runChain(gates, req, res, (err) => (err ? failed(err) : router.handle(req, res, failed)));
  return result;
}
