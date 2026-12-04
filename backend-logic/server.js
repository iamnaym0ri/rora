import { startCallLifecycleScheduler } from './roraArch/services/callLifecycle.js';
import { runCallLifecycleMaintenance } from './roraArch/services/callService.js';
import { assertMobileSchemaReady } from "./pushArch/mobileReleasePrerequisites.js";
import { startAccountLifecycleScheduler } from "./roraArch/services/accountLifecycleScheduler.js";
import { pruneActivityRetention, ACTIVITY_RETENTION_INTERVAL_MS, ACTIVITY_RETENTION_FIRST_RUN_MS } from "./roraArch/services/activityRetention.js";
import { startMediaReleaseDrainer } from "./roraArch/services/mediaReleaseDrainer.js";
import { startPostPublicationEvents } from "./roraArch/services/postPublicationEvents.js";
import {createMediaRuntimeBoundary,startMediaCleanupScheduler} from './mediaArch/mediaRuntime.js';
import { legalReleaseBoundary } from "./middlewares/legalReleaseBoundary.js";
import ownedMediaRouter from "./mediaArch/ownedMedia.js";
import { createMediaDeliveryProgress, createDeliveryStatusHandler } from './mediaArch/mediaDeliveryProgress.js';
import express from "express";
import dotenv from "dotenv";
dotenv.config();

import cors from "cors";
import { corsOptions, normalizeOrigin } from "./middlewares/corsPolicy.js";
import helmet from "helmet";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { ProtectedSessionStore, registerProtectedSessionStore } from "./roraArch/services/protectedSessionStore.js";
import { FAMILIES as PROTECTED_FAMILIES, keyringStatus, protectedDataReady } from "./shared/protectedData.js";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import attachRoutes from "./routes.js";
import sessionTimeout, { SESSION_IDLE_MAX_AGE_MS } from "./middlewares/sessionTimeout.js";
import { unlessSessionless } from "./shared/sessionlessRoutes.js";
import csrfDoubleSubmit, { mintCsrfToken } from "./middlewares/csrfDoubleSubmit.js";
import emergencyMiddleware from "./moderationArch/emergencyMiddleware.js";
import passport from "passport";
import path from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";
import { logger } from "./shared/logger.js";
import { createHttpLoggingOptions } from "./shared/httpRequestLogging.js";
import { supabase } from "./shared/db.js";
import { boundedTimeoutMs } from "./shared/boundedFetch.js";
import { classifyInfrastructureError } from "./shared/infrastructureError.js";
// Variant Layer — observable rollout-flag state (no secrets). Lets an operator
// verify which Config Core rollout flags are live AFTER a Railway deploy / env
// change, so the Gate F cutover is never run against a backend whose flags are
// not what we think they are. Pure function; no DB, no side effects.
import { rolloutFlagsSnapshot } from "./verseArch/configCore/rolloutFlags.js";
// Variant Layer background workers (durable event poller + recurring drift scan);
// gated by their rollout flags, started after listen. See backgroundWorkers.js.
import { startVariantLayerWorkers } from "./verseArch/configCore/backgroundWorkers.js";
import { startModerationReviewScheduler } from "./verseArch/moderationService/moderationReviewScheduler.js";
import { startInterpretationScheduler } from "./verseArch/interpretationService/interpretationScheduler.js";
import { startAutomationScheduler } from "./automationArch/automationScheduler.js";
import { startDatabaseOutageAlert } from "./roraArch/services/databaseOutageAlert.js";
import { startObserverScheduler } from "./observerArch/observerScheduler.js";
import { startPlatformHeartbeat } from "./verseArch/platformHeartbeat/platformHeartbeatWriter.js";
import { startPlatformProbe } from "./verseArch/platformProbe/platformProbeRunner.js";
// Gate L (§17) — safe worker last-success summaries + exact deployed backend SHA
// for /health. Aggregate-safe (counts/timestamps only; no ids/secrets/config).
import { getPublicWorkerHealth } from "./verseArch/configCore/workerObservability.js";
import { getDeployedVersion } from "./shared/deploymentVersion.js";
import { getKnownContentHealth, knownContentHeartbeatSummary } from "./mediaArch/knownContent/admissionStage.js";
import { mapUploadError } from "./middlewares/multer.js";
import { getRateLimitHealth } from "./shared/rateLimit.js";
import observerRouter from "./observerArch/observerRouter.js";
import connectorBridgeRouter from "./internalArch/connectorBridgeRouter.js";
import audienceRouter from "./verseArch/audience/audienceRoutes.js";
import { mountMediaGateway, mountPublicMediaGateway } from "./mediaArch/mediaRouter.js";
import { startRealtimeBus, stopRealtimeBus } from "./realtimeArch/realtimeBus.js";
import { drainAll as drainRealtime } from "./realtimeArch/realtimeHub.js";
import { webViewAllowedOrigins } from "./mobileArch/webViewOrigins.js";
import { installedClientMiddleware } from "./roraArch/contracts/installedClient.js";
import { createOriginLock } from "./shared/originLock.js";
import { createAppVersionGate } from "./roraArch/contracts/appVersion.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = Number(process.env.PORT) || 5000;
const SESSION_SECRET = String(process.env.SESSION_SECRET || "").trim();
if (!SESSION_SECRET) {
  throw new Error("SESSION_SECRET is required");
}
const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
const allowInsecureLocalCookies = String(process.env.ALLOW_INSECURE_LOCAL_COOKIES || "").trim() === "1";

function parseOriginList(value) {
  return String(value || "")
    .split(",")
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);
}

// ─── Request ID propagation ──────────────────────────────────────────
app.use((req, res, next) => {
  const suppliedRequestId = req.headers["x-request-id"];
  req.requestId = typeof suppliedRequestId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(suppliedRequestId)
    ? suppliedRequestId
    : randomUUID();
  res.setHeader("X-Request-ID", req.requestId);
  next();
});

app.use(pinoHttp(createHttpLoggingOptions(logger)));

// After pino-http attaches req.log, enrich with requestId
app.use((req, _res, next) => {
  if (req.log && req.requestId) {
    req.log = req.log.child({ requestId: req.requestId });
  }
  next();
});

// G-0 (PS-SEC-INFRA-047): only requests that came through Cloudflare carry the
// origin-lock header. Inert until RORA_ORIGIN_LOCK_SECRET is set; before every
// other middleware so a direct request reaches nothing (the refusal is logged).
app.use(createOriginLock());

app.set("trust proxy", 1);

app.use(helmet({
  hsts: false,
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      "img-src": ["'self'", "data:", "blob:", "https:"],
      "media-src": ["'self'", "data:", "blob:", "https:"],
    },
  },
}));
if (isProduction) {
  app.use(helmet.hsts({
    maxAge: 15552000,
    includeSubDomains: true,
    preload: true,
  }));
}

// PS-SEC-API-015: the local Vite dev origins are never allowed in production
// (credentialed CORS with SameSite=None cookies would let a page served there
// read the CSRF token). Development tiers keep them.
const DEV_ORIGINS = isProduction ? [] : ["http://localhost:5173", "http://100.70.158.44:5173"];
const allowedOrigins = [
  ...DEV_ORIGINS.map((origin) => normalizeOrigin(origin)),
  normalizeOrigin(process.env.FRONTEND_URL),
  normalizeOrigin(process.env.FRONTEND_ORIGIN),
  ...parseOriginList(process.env.FRONTEND_ALLOWED_ORIGINS),
  // Empty unless the mobile trial is configured on a non-production tier.
  ...webViewAllowedOrigins().map((origin) => normalizeOrigin(origin)),
];
const uniqueAllowedOrigins = Array.from(new Set(allowedOrigins.filter(Boolean)));

logger.info({ origins: uniqueAllowedOrigins }, "Allowed origins");

// Origin allowlist, credentials, preflight caching and exposed headers (incl. ETag): middlewares/corsPolicy.js.
app.use(cors(corsOptions(uniqueAllowedOrigins)));

app.use('/media',createMediaRuntimeBoundary());
app.use(legalReleaseBoundary);
app.use("/rora/main/calls/webhook", express.raw({ type: "application/json", limit: "2mb" }));
app.use(express.json({ limit: "2mb" }));

// Phase 3 resident observer: a non-browser, token-authenticated control-plane
// identity. Mount before cookie sessions, CSRF and emergency containment so it
// neither impersonates an Admin nor disappears precisely when product traffic
// is locked down. The router owns bearer auth, capability checks and rate limit.
app.use("/internal/control-plane/observer", observerRouter);

// Connector activity bridge. The one product flow whose writer lives outside
// this process — a Railway cron poller — and therefore the one that cannot emit
// its Realtime doorbell in-process. Mounted here for the same reasons as the
// observer above: it is a non-browser bearer identity, so a session would be
// meaningless and a CSRF token nonsense, and it must not disappear exactly when
// product traffic is contained. The router owns its auth, rate limit and the
// single narrowly-typed action it accepts.
app.use("/internal/connectors", connectorBridgeRouter);

// Track A / A2c — the audience service API: the external audience project's
// read-only window onto the Verses it has been granted. Mounted here for the
// same reasons as the two routers above, and for one more: mounting BEFORE the
// cookie and session stack is what exempts this bearer interface from
// browser-session CSRF, without touching the exempt list that protects
// everything else. It owns its own auth, scope checks, per-token rate limit
// and Verse grants, and with RORA_AUDIENCE_API_ENABLED off every handler falls
// through to the 404 that answered these paths before.
app.use("/internal/audience", audienceRouter);

// Track B — purely descriptive, and deliberately before the session so a
// compatibility decision can never be confused with an account decision.
// Attaches `req.installedClient`; grants nothing.
//
// After the audience router, not before it: that router owns its own auth and
// answers a bearer interface that has no installed client, so there is nothing
// for this to describe there. Both sit before `cookieParser()`, which is what
// each of them needs.
app.use(installedClientMiddleware);
// PS-OPS-API-057: a declared iOS/Android build below the minimum gets 426
// update_required on /rora/main and /verses, before any session work.
app.use(createAppVersionGate());

app.use(cookieParser());
// Historical local message attachments are not public static assets. They
// need classified migration to the protected domain before they are served.
app.use("/uploads/main-messages", (_req, res) => res.status(404).end());
app.use("/uploads/chat", (_req, res) => res.status(404).end());
app.use("/uploads/verse-chat", (_req, res) => res.status(404).end());
app.use("/uploads/verse-dm", (_req, res) => res.status(404).end());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ─── Session store: Postgres in production, MemoryStore for local dev ────
// Constructed BEFORE the /health route so the health check can probe the ACTUAL
// configured store instance. The previous /health checked `req.sessionStore`,
// which the session middleware only populates on requests it RUNS — and /health
// is registered before app.use(session(...)), so it was always undefined => a
// permanent false 503 (Gate L §17 P2). We now reference the store directly.
const sessionConfig = {
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  // `rolling` re-issues the cookie on every response, so an active person's
  // 30 days is measured from their LAST visit rather than their first. Without
  // it the cookie would expire on a fixed date no matter how much they used
  // the product, and they would be signed out mid-use.
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: allowInsecureLocalCookies ? false : true,
    sameSite: allowInsecureLocalCookies ? "lax" : "none",
    // Was 24 hours, which with two-factor sign-in meant a fresh emailed code
    // roughly every day. Thirty days is the ordinary shape for a consumer
    // social product. Kept in step with SESSION_IDLE_MAX_AGE_MS in
    // middlewares/sessionTimeout.js — the two must not disagree, or one of them
    // silently wins and nobody knows which.
    maxAge: SESSION_IDLE_MAX_AGE_MS,
  },
};

const databaseUrl = String(process.env.DATABASE_URL || "").trim();
const hasPgSessionConfig = Boolean(databaseUrl);
const requiresPgSessionStore = isProduction;
const sessionConnectionTimeoutMs = boundedTimeoutMs(
  process.env.SESSION_DB_CONNECTION_TIMEOUT_MS,
  2_000,
  { minMs: 500, maxMs: 10_000 },
);
const sessionQueryTimeoutMs = boundedTimeoutMs(
  process.env.SESSION_DB_QUERY_TIMEOUT_MS,
  3_000,
  { minMs: 1_000, maxMs: 15_000 },
);
// ─── Protected-data boot contract (production) ───────────────────────────────
//
// The session store below already refuses to start without the DATA key. The
// other two families, and the two mode variables, had no such gate, and each
// failed in a way a deploy would not show:
//
//   * `RORA_VERIFIER_KEY_ACTIVE` is read with no mode gate by every signup,
//     password reset and 2FA enrolment (roraArch/contracts/verificationCode.js).
//     Missing, the process boots, /health returns 200, and the first person to
//     request a code gets an error. A green deploy with dead auth.
//   * `RORA_PROTECTED_FIELDS` and `RORA_PROTECTED_CONVERSATIONS` default to
//     "off", which writes plaintext addresses, birthdays and message bodies
//     into a schema that looks sealed. Nothing logs it and /health does not
//     report it, so the only way to notice is to ask the provider what the
//     variable says.
//
// Sessions failed closed while fields and conversations failed open; that
// asymmetry is the bug. In production every family must be present and both
// modes must be stated outright — "off" is a choice that has to be typed, not
// a default that can be arrived at by a variable failing to propagate.
//
// Scope: only the `rora` service runs this file. The recommendation and
// scraper services start other scripts and hold none of these variables.
if (isProduction) {
  const missingKeys = Object.values(PROTECTED_FAMILIES).filter(
    (family) => !protectedDataReady([family]),
  );
  if (missingKeys.length) {
    throw new Error(
      `Protected data keys are not configured: ${missingKeys.join(", ")}. `
      + "Every family must be present before this service starts; a missing one fails at "
      + "the first request instead, with a healthy /health. Provision with "
      + "`node scripts/protectedKeys.mjs generate --family=all --id=k1 --target=railway`.",
    );
  }
  for (const name of ["RORA_PROTECTED_FIELDS", "RORA_PROTECTED_CONVERSATIONS"]) {
    if (!String(process.env[name] || "").trim()) {
      throw new Error(
        `${name} is not set. In production it must be stated explicitly (off | dual | sealed): `
        + "defaulting would write plaintext into a schema that looks sealed, with nothing to show for it.",
      );
    }
  }
}

// The session table is written SEALED: a hashed row key and an encrypted
// payload, with only the account id and last activity in the clear (see
// roraArch/services/protectedSessionStore.js). The store needs the data key
// family; without it there is no unencrypted fallback in production — a
// deployment that lost its keys fails to start rather than writing plaintext.
// `SESSION_DATABASE_URL` lets the store connect as the narrow
// `rora_session_store` role instead of the general DATABASE_URL identity.
const sessionDatabaseUrl = String(process.env.SESSION_DATABASE_URL || "").trim() || databaseUrl;
// PS-SEC-API-023: legacy plaintext session reads are off unless explicitly
// enabled (live 28 Oct: 0 plaintext session rows remain, all sealed).
const sessionLegacyReads = String(process.env.RORA_SESSION_LEGACY_READS || "false").trim().toLowerCase() === "true";
if (hasPgSessionConfig && protectedDataReady([PROTECTED_FAMILIES.DATA])) {
  const store = new ProtectedSessionStore({
    connectionString: sessionDatabaseUrl,
    connectionTimeoutMillis: sessionConnectionTimeoutMs,
    queryTimeoutMillis: sessionQueryTimeoutMs,
    tableName: "session",
    pruneIntervalSeconds: 60 * 15, // prune expired sessions every 15 min
    ttlMs: SESSION_IDLE_MAX_AGE_MS,
    legacyReads: sessionLegacyReads,
    log: (level, code, err) => {
      logger[level === "warn" ? "warn" : "error"](
        { context: "sessionStore", code, err: { name: err?.name, code: err?.code } },
        "Protected session store event",
      );
    },
  });
  registerProtectedSessionStore(store);
  sessionConfig.store = store;
  logger.info(
    {
      connectionTimeoutMs: sessionConnectionTimeoutMs,
      queryTimeoutMs: sessionQueryTimeoutMs,
      legacyReads: sessionLegacyReads,
      narrowRole: Boolean(process.env.SESSION_DATABASE_URL),
      keys: keyringStatus().data,
      // Redis session speed-ups (22 Nov 2026): cached sealed lookups (60 s) and a 10-minute touch, when REDIS_URL is set.
      redisSessionCache: Boolean(store.cache),
    },
    "[session] Using the protected Postgres session store",
  );
} else if (hasPgSessionConfig) {
  if (isProduction || process.env.RORA_SESSION_PLAINTEXT_DEV !== "1") {
    throw new Error(
      "RORA_DATA_KEY_ACTIVE is not configured: the session store cannot start. "
      + "Provision keys with `node scripts/protectedKeys.mjs generate --family=all --id=k1 --target=railway` "
      + "(local development may set RORA_SESSION_PLAINTEXT_DEV=1 to use the plain store).",
    );
  }
  // Explicit, loud, non-production only: the plain connect-pg-simple store.
  const PgStore = connectPgSimple(session);
  sessionConfig.store = new PgStore({
    conObject: {
      connectionString: databaseUrl,
      connectionTimeoutMillis: sessionConnectionTimeoutMs,
      query_timeout: sessionQueryTimeoutMs,
    },
    tableName: "session",
    createTableIfMissing: true,
    pruneSessionInterval: 60 * 15,
    errorLog: (message, error) => {
      const storeError = error || (message instanceof Error ? message : null);
      logger.error(
        { context: "sessionStore", err: { name: storeError?.name, code: storeError?.code, message: storeError?.message } },
        typeof message === "string" ? message : "Postgres session store error",
      );
    },
  });
  logger.warn("[session] RORA_SESSION_PLAINTEXT_DEV=1 — PLAIN session payloads (development only, never production)");
} else {
  logger.warn("[session] No DATABASE_URL — using in-memory session store (dev only)");
}
const configuredSessionStore = sessionConfig.store || null;

// Accurately check the CONFIGURED session store (Gate L §17):
//   - Postgres store configured -> probe a store.get() to prove reachability;
//   - production expected a Pg store but it is missing -> unhealthy (misconfig);
//   - dev (no DATABASE_URL, express-session's built-in MemoryStore) -> healthy.
async function sessionStoreHealthy() {
  if (!configuredSessionStore) return !requiresPgSessionStore;
  if (typeof configuredSessionStore.get !== "function") return true;
  return await new Promise((resolve) => {
    let settled = false;
    const done = (ok) => { if (!settled) { settled = true; resolve(ok); } };
    // Cap the probe so a hung store never hangs /health.
    const timer = setTimeout(() => done(false), 2000);
    if (typeof timer.unref === "function") timer.unref();
    try {
      configuredSessionStore.get("__vl_health_probe__", (err) => { clearTimeout(timer); done(!err); });
    } catch { clearTimeout(timer); done(false); }
  });
}

async function withHealthTimeout(value, timeoutMs, label) {
  let timeout;
  try {
    return await Promise.race([
      Promise.resolve(value),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`${label} health probe timed out`)), timeoutMs);
        if (typeof timeout.unref === "function") timeout.unref();
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Health check (before auth middleware) ───────────────────────────
app.get("/health", async (req, res) => {
  const checks = {};

  // Supabase check
  try {
    const { error } = await withHealthTimeout(
      supabase.from("rora").select("id").limit(1),
      2500,
      "Supabase",
    );
    checks.supabase = error ? "unhealthy" : "healthy";
  } catch { checks.supabase = "unhealthy"; }

  // Session store check — probes the CONFIGURED store, independent of middleware
  // request order (fixes the permanent false 503).
  try {
    checks.sessionStore = (await sessionStoreHealthy()) ? "healthy" : "unhealthy";
  } catch { checks.sessionStore = "unhealthy"; }

  // Redis check (skip if not configured)
  if (process.env.REDIS_URL) {
    try {
      const redisHealth = await withHealthTimeout(getRateLimitHealth(), 4000, "Redis");
      checks.redis = redisHealth.ready ? "healthy" : "unhealthy";
    } catch { checks.redis = "unhealthy"; }
  }

  const allHealthy = Object.values(checks).every((v) => v === "healthy");
  const version = getDeployedVersion();
  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? "ok" : "degraded",
    checks,
    // Exact deployed backend version so an operator can distinguish deployments
    // (§17). A commit SHA is not a secret; never claimed from a local commit.
    version: version.short,
    deployedSha: version.sha,
    // Variant Layer rollout-flag snapshot (booleans only; never secrets). Used
    // to confirm the live authority-aware backend + which flags are enabled.
    variantLayer: rolloutFlagsSnapshot(),
    // Safe worker last-success summaries (§17): coarse status + timestamps +
    // COUNTS + halted only — no cursor ids, verse ids, secrets, or config.
    workers: getPublicWorkerHealth(),
    // CHILD-SAFETY-L1: known-content check readiness, scan success rate and
    // latency (counts and presence only; never a match count or a value).
    knownContent: getKnownContentHealth(),
  });
});

// Public media first: an object anyone may read is answered before the
// session stack, so it carries no Set-Cookie and the edge can cache it for
// logged-in viewers too. Everything else falls through to the session-aware
// gateway mounted after the session below.
mountPublicMediaGateway(app);

const sessionMiddleware = session(sessionConfig);
// Bearer-only routes (the notification display routes) skip the session even
// when the request carries its cookie: see shared/sessionlessRoutes.js.
app.use(unlessSessionless((req, res, next) => {
  sessionMiddleware(req, res, (error) => {
    if (error) {
      const sessionError = error instanceof Error
        ? error
        : new Error(String(error || "Session store request failed"));
      sessionError.roraDependency = "postgres_session_store";
      return next(sessionError);
    }
    return next();
  });
}));

app.use(passport.initialize());
app.use(sessionTimeout);
// Historical references can now belong to private conversations or Verses.
// Resolve the session before checking their current domain audience.
mountMediaGateway(app);
app.use("/media", ownedMediaRouter);
app.get('/media/delivery-status/:ticket', createDeliveryStatusHandler());

// ─── CSRF Double-Submit Cookie ───────────────────────────────────────
app.get("/rora/main/csrf", (req, res) => {
  const token = mintCsrfToken(req, res);
  res.json({ ok: true, token });
});

app.use(csrfDoubleSubmit([
  "/calls/webhook",
  "/auth/google/callback",
  "/auth/discord/callback",
  "/rora/main/csrf",
  "/p/",  // Privilege portal has its own CSRF
  "/waitlist",  // Public waitlist — no session/CSRF
  // Server-to-server, called by the scheduled emergent-seed builder. It carries
  // no cookie and therefore cannot be the target of a cross-site request — CSRF
  // protects a session, and this route has none. Its own bearer token is the
  // authority, exactly as /calls/webhook works above.
  "/verses/internal/",
]));

// ─── Platform Emergency State Check ──────────────────────────────────
app.use(emergencyMiddleware);
app.use(createMediaDeliveryProgress());

app.get("/", (req, res) => {
  res.send("✅ Backend is running clean");
});

try {
  attachRoutes(app);
  logger.info("Routes attached");
  startAccountLifecycleScheduler();
  startCallLifecycleScheduler({ run: runCallLifecycleMaintenance });
  startMediaCleanupScheduler();
  // Media safety §3.5: delivers released media (doorbell, unread, seats, inbox)
  // from the release outbox. Leased rows, so every instance may run it.
  startMediaReleaseDrainer();
  // 2.2.19k H2 (contract S5): a post's screening finished → realtime events to
  // its poster and the Verse's members, from migration 63's outbox. Leased rows
  // (every instance may run it); it never throws, and backs off when the
  // outbox is not installed.
  startPostPublicationEvents();
} catch (err) {
  logger.fatal({ err }, "Failed to attach routes");
  throw err;
}

// Unified API error response for middleware-level failures (multer, validation, ApiError, etc.).
app.use((err, req, res, next) => {
  if (!err) return next();

  // A session-store callback can report a dependency failure after a response
  // has already started (for example while a slow managed-Supabase request is
  // being abandoned). Express's only safe action at that point is its standard
  // post-headers error path. Trying to add Retry-After or serialize a second
  // response raises ERR_HTTP_HEADERS_SENT and hides the original dependency
  // failure behind a misleading application exception.
  if (res.headersSent) {
    logger.warn(
      { context: "requestFailureAfterHeaders", requestId: req.requestId },
      "Request dependency failed after response headers were sent",
    );
    return next(err);
  }

  const infrastructureError = classifyInfrastructureError(err);
  if (infrastructureError) {
    const retryAfterSeconds = 5;
    logger.warn(
      {
        context: "requestInfrastructureFailure",
        requestId: req.requestId,
        dependency: infrastructureError.dependency,
        causeCode: infrastructureError.causeCode,
      },
      "Request stopped because a database dependency is unavailable",
    );
    res.setHeader("Retry-After", String(retryAfterSeconds));
    return res.status(503).json({
      code: infrastructureError.code,
      message: "Rora's database is temporarily unavailable. Please retry shortly.",
      dependency: infrastructureError.dependency,
      retryable: true,
      retryAfterSeconds,
      requestId: req.requestId || null,
    });
  }

  // ApiError: structured error from service/controller code
  if (err.name === "ApiError") {
    return res.status(err.status || 500).json(err.toJSON());
  }

  const uploadError = mapUploadError(err);
  if (uploadError) return res.status(uploadError.status).json(uploadError.body);

  const status = Number(err.status || 500);
  if (status >= 400 && status < 600) {
    return res.status(status).json({
      code: String(err.code || "request_failed"),
      message: String(err.message || "Request failed."),
    });
  }

  return res.status(500).json({
    code: "internal_error",
    message: "Internal server error.",
  });
});

let httpServer = null;
let shuttingDown = false;

function shutdown(reason, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  const log = exitCode === 0 ? logger.info.bind(logger) : logger.fatal.bind(logger);
  log({ reason, exitCode }, "Backend shutdown started");

  const forceExit = setTimeout(() => {
    logger.fatal({ reason, exitCode }, "Backend shutdown timed out");
    process.exit(exitCode || 1);
  }, 10_000);
  if (typeof forceExit.unref === "function") forceExit.unref();

  // An SSE response is an open, never-ending HTTP response, and
  // `httpServer.close()` waits for in-flight responses to finish. Without this
  // every deploy would sit out the 10-second force-exit above. Each client is
  // told to resync on the way out, so it reconnects to the new instance and
  // rereads rather than silently missing the gap.
  try {
    drainRealtime("shutdown");
    void stopRealtimeBus();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "realtime.drain" }, "Realtime drain failed (non-fatal)");
  }

  if (!httpServer) {
    clearTimeout(forceExit);
    process.exit(exitCode);
    return;
  }

  httpServer.close((error) => {
    clearTimeout(forceExit);
    if (error) {
      logger.fatal({ err: error, reason }, "Backend shutdown failed");
      process.exit(1);
      return;
    }
    process.exit(exitCode);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM", 0));
process.on("SIGINT", () => shutdown("SIGINT", 0));
process.on("unhandledRejection", (err) => {
  logger.fatal({ err }, "Unhandled Rejection");
  shutdown("unhandledRejection", 1);
});
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "Uncaught Exception");
  shutdown("uncaughtException", 1);
});

// ─── Startup: OAuth host consistency check ──────────────────────────
(function validateOAuthHosts() {
  const callbackUrl = process.env.DISCORD_CALLBACK_URL || "";
  const frontendUrl = process.env.FRONTEND_ORIGIN || process.env.FRONTEND_URL || "";
  if (!callbackUrl || !frontendUrl) return;

  try {
    const callbackHost = new URL(callbackUrl).host;
    const frontendHost = new URL(frontendUrl).host;
    // Callback is on backend, frontend is separate — that's expected.
    // But warn if callback host matches frontend host (misconfiguration).
    if (callbackHost === frontendHost) {
      logger.warn("[oauth-host-check] DISCORD_CALLBACK_URL host matches FRONTEND_URL — callback should point to the backend, not the frontend.");
    }
  } catch {
    // non-fatal parse error
  }

  // Warn if Google callback has same issue
  const googleCallback = process.env.GOOGLE_CALLBACK_URL || "";
  if (googleCallback) {
    try {
      const gHost = new URL(googleCallback).host;
      const fHost = new URL(frontendUrl).host;
      if (gHost === fHost) {
        logger.warn("[oauth-host-check] GOOGLE_CALLBACK_URL host matches FRONTEND_URL — callback should point to the backend, not the frontend.");
      }
    } catch { /* */ }
  }
})();

// ── Wave 3: Background jobs ──────────────────────────────────────────
//
// CLOSURE PHASE — these five now leave DURABLE EVIDENCE.
//
// Phase 3 declared `worker.retention_jobs: retention.logs` and could not
// implement it, because every job here wrote to the logger and nowhere else:
// there was literally nothing for a collector to read. §14 asks for last run,
// last success, last failure, duration, rows affected and expected cadence,
// and explicitly forbids inferring success from scheduler liveness.
//
// `retentionJob(...)` wraps each one in a `platform_process_runs` record. It
// changes NOTHING about the work: the same function runs, the same errors are
// logged, and a failure of the evidence write is swallowed rather than allowed
// to break the cleanup it was only observing.
const RETENTION_PROCESS_PREFIX = "worker.retention_jobs";

async function retentionJob(jobKey, cadenceSeconds, work) {
  const { processRunModel } = await import("./observerArch/processRunModel.js");
  const runId = `${jobKey}:${Date.now()}`;
  try {
    return await processRunModel.record(
      { processKey: `${RETENTION_PROCESS_PREFIX}:${jobKey}`, runId, cadenceSeconds },
      work,
    );
  } catch (err) {
    // Already recorded as a failed run by `record` before it re-threw. Logged
    // here in the shape the existing jobs used, so operator log-greps keep
    // working unchanged.
    logger.error({ err, context: jobKey }, `${jobKey} background job failed`);
    return null;
  }
}

// Seed asset promotion — moved out of getFeed request path (runs every 5 minutes)
const PROMOTION_INTERVAL_MS = 5 * 60 * 1000;
setInterval(() => {
  retentionJob("seed_promotion", PROMOTION_INTERVAL_MS / 1000, async () => {
    const { promoteEligibleSeedAssets } = await import("./verseArch/seedAssetPromotionService.js");
    const result = await promoteEligibleSeedAssets({ verseType: "aesthetics", limit: 60 });
    // The service answers one result per asset; `promotedCount` never existed on it, so every run recorded 0.
    const promotedCount = Array.isArray(result) ? result.filter((entry) => entry?.created === true).length : 0;
    if (promotedCount > 0) {
      logger.info({ promotedCount }, "Background seed promotion completed");
    }
    return { rowsAffected: promotedCount };
  });
}, PROMOTION_INTERVAL_MS);

// Impression cleanup — delete impressions older than 30 days (runs once per day)
const IMPRESSION_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
setInterval(() => {
  retentionJob("impression_cleanup", IMPRESSION_CLEANUP_INTERVAL_MS / 1000, async () => {
    const verseModel = await import("./verseArch/verseModel.js");
    await verseModel.cleanupOldImpressions();
    logger.info("Impression cleanup completed");
    // No count is reported by the model, and `rowsAffected: null` is the
    // truthful answer — different from zero, which would claim it deleted
    // nothing.
    return { rowsAffected: null };
  });
}, IMPRESSION_CLEANUP_INTERVAL_MS);

// Message unread signal cleanup — prune doorbells older than 30 days (daily).
//
// `message_unread_signals` is written per unread message per recipient and
// deleted when that person reads the thread. Anyone who never reads leaves
// rows nothing clears, so the table needs a floor.
//
// Safe to run unattended: a signal is NOT the source of truth. It only tells a
// client "re-read /messages/unread-summary"; the count always comes from that
// endpoint. A signal past the cutoff has already been acted on or superseded,
// and the badge poll floors correctness regardless. Nothing user-visible is
// deleted — a doorbell carries no message content.
//
// In-process rather than a separate Railway cron service, matching the two
// cleanups below and above: this codebase has no cron config at all.
const MESSAGE_SIGNAL_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const MESSAGE_SIGNAL_RETENTION_DAYS = 30;
setInterval(() => {
  retentionJob("message_signal_cleanup", MESSAGE_SIGNAL_CLEANUP_INTERVAL_MS / 1000, async () => {
    const { supabase } = await import("./shared/db.js");
    const cutoff = new Date(
      Date.now() - MESSAGE_SIGNAL_RETENTION_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();
    const { data, error } = await supabase
      .from("message_unread_signals")
      .delete()
      .lt("created_at", cutoff)
      .select("id");
    if (error) throw error;
    if ((data || []).length > 0) {
      logger.info({ deleted: data.length }, "Message unread signal cleanup completed");
    }
    return { rowsAffected: (data || []).length };
  });
}, MESSAGE_SIGNAL_CLEANUP_INTERVAL_MS);

// Age derivative recheck — daily. Once birthdays are sealed, `is_minor` and
// `age_band` are stored values; this recomputes the ones that can have changed
// (every minor, one seventh of adults) from the sealed date, so protections end
// on an eighteenth birthday without a stored transition date. The first run is
// ten minutes after start: a daily interval alone would never fire on a
// service redeployed more often than once a day. Idempotent across instances
// (compare-and-set per account); a no-op while RORA_PROTECTED_FIELDS=off.
const AGE_RECHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
const runAgeRecheck = () => retentionJob("age_derivative_recheck", AGE_RECHECK_INTERVAL_MS / 1000, async () => {
  const { runAgeDerivativeRecheck } = await import("./roraArch/services/ageDerivativeRecheck.js");
  const result = await runAgeDerivativeRecheck();
  if (result.failed > 0) throw Object.assign(new Error("Age derivative recheck incomplete"), { code: "age_recheck_incomplete" });
  return { rowsAffected: result.changed ?? 0 };
});
setTimeout(runAgeRecheck, 10 * 60 * 1000).unref?.();
setInterval(runAgeRecheck, AGE_RECHECK_INTERVAL_MS).unref?.();

// Recommendation taste checkpoints are deliberately long-lived but not
// permanent. The current projection remains until consent reset/account
// deletion; sparse history expires at each row's retain_until (currently 730
// days). No raw Verse event or user content is touched by this job.
const TASTE_CHECKPOINT_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
setInterval(() => {
  retentionJob("taste_checkpoint_cleanup", TASTE_CHECKPOINT_CLEANUP_INTERVAL_MS / 1000, async () => {
    const recommendationModel = await import("./roraArch/models/recommendationV2Model.js");
    const deleted = await recommendationModel.cleanupExpiredTasteCheckpoints();
    if (deleted > 0) logger.info({ deleted }, "Recommendation taste checkpoint cleanup completed");
    return { rowsAffected: deleted ?? 0 };
  });
}, TASTE_CHECKPOINT_CLEANUP_INTERVAL_MS);

// Activity retention — daily (REFINEMENT #2956). The 14-day activity tables, connector activity (30 days) and the
// diagnostic tripwires (60 days, formerly a weekly interval that never fired). The first pass runs ten minutes after
// start, then every day: like the age recheck, a long interval alone never fires on a service redeployed more often.
// One log line per run; a failed table fails the run (warn line + failed process run = the observer's signal).
const runActivityRetention = () => retentionJob("activity_retention", ACTIVITY_RETENTION_INTERVAL_MS / 1000, async () => {
  const startedAt = Date.now();
  const result = await pruneActivityRetention({ now: startedAt });
  return { rowsAffected: result.rowsAffected, detail: {
    ...Object.fromEntries(result.tables.map((row) => [row.table, row.deleted])),
    nextRunAt: new Date(startedAt + ACTIVITY_RETENTION_INTERVAL_MS).toISOString() } };
});
setTimeout(() => {
  void runActivityRetention();
  setInterval(runActivityRetention, ACTIVITY_RETENTION_INTERVAL_MS).unref?.();
}, ACTIVITY_RETENTION_FIRST_RUN_MS).unref?.();

if (isProduction) await assertMobileSchemaReady();

httpServer = app.listen(PORT, "0.0.0.0", () => {
  logger.info({ port: PORT }, "Server listening");
  // Variant Layer background workers (durable event poller + recurring drift
  // scan). Started unconditionally but each tick is GATED on its rollout flag
  // (VARIANT_EVENT_POLLER_ENABLED / VARIANT_DRIFT_JOB_ENABLED), so this is
  // dormant until an operator opts in — no restart needed to flip. Wrapped so a
  // worker failure can never affect request serving.
  try {
    startVariantLayerWorkers();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "vl.workers" }, "Variant Layer workers failed to start (non-fatal)");
  }
  // Rora Realtime Gateway — the cross-instance event bus. Without REDIS_URL it
  // degrades to single-instance fan-out rather than failing, and the gateway
  // itself is gated on RORA_REALTIME_ENABLED, so this is dormant until an
  // operator opts in. Wrapped for the same reason as every worker above: a bus
  // failure must never affect request serving.
  try {
    void startRealtimeBus();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "realtime.bus" }, "Realtime bus failed to start (non-fatal)");
  }
  // Command Panel V2, Phase 5b.1 — the moderation review scheduler. It listens
  // for content emissions and runs one debounced pass per Verse; a Verse with no
  // moderation binding simply has its pull refused by name, so this costs
  // nothing until an owner attaches the service. Wrapped for the same reason the
  // workers above are: a scheduler failure must never affect request serving.
  try {
    startModerationReviewScheduler();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "moderation.scheduler" }, "Moderation review scheduler failed to start (non-fatal)");
  }
  // Command Panel V2, Phase 5d — the interpretation scheduler. Not event-driven:
  // the `rollups` class serves closed buckets that settle for a day, so it
  // sweeps every bound Verse once a day and once shortly after boot. A Verse
  // with no analytics binding has its pull refused by name. Wrapped for the
  // same reason as the two above.
  try {
    startInterpretationScheduler();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "interpretation.scheduler" }, "Interpretation scheduler failed to start (non-fatal)");
  }
  // ADMIN CONTROL PLANE, closure phase — the RESIDENT OBSERVER.
  //
  // Started here rather than as a second managed process because Rora deploys
  // as one service and there is no process manager to hand a sidecar to. It is
  // the same `observerService.runSweep()` the out-of-process
  // `npm run observer:start` script drives over HTTP — one observer, two
  // possible triggers, and `RORA_OBSERVER_IN_PROCESS=false` disables this one
  // so the two can never both sweep.
  //
  // Started BEFORE the automation cycle deliberately: the cycle refuses to act
  // on evidence older than fifteen minutes, so the thing that produces evidence
  // should be running first.
  try {
    const observerStart = startObserverScheduler();
    if (!observerStart.started) {
      logger.warn({ reason: observerStart.reason, context: "observer.scheduler" }, "Resident observer sweep not started");
    }
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "observer.scheduler" }, "Observer scheduler failed to start (non-fatal)");
  }

  // ADMIN CONTROL PLANE, Phase 5 — the automation cycle. It promotes confirmed
  // anomalies to incidents, sweeps elapsed monitoring windows, and evaluates
  // enabled auto-execute policies. Starting it is NOT starting automation:
  // `automation_runtime_state.posture` defaults to `paused` in the database and
  // in the code that reads it, so on a deployment where nobody has armed
  // anything this pass opens incidents and decides, every time, not to act.
  // Wrapped for the same reason as the three above.
  try {
    startAutomationScheduler();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "automation.scheduler" }, "Automation scheduler failed to start (non-fatal)");
  }
  // 2.2.19z uptime monitor, the VPS-down case: the uptime checker on the data VPS cannot alert while the VPS or its
  // database is down, so the API emails the operator after 2 minutes without the database, and again when it is back.
  // Production only (a laptop pointed at a dead database must not email the operator). Read-only: a probe per 20 s.
  if (isProduction) {
    try {
      startDatabaseOutageAlert();
    } catch (err) {
      logger.warn({ err: String(err && err.message), context: "uptime.database" }, "Database outage alert failed to start (non-fatal)");
    }
  }
  // Command Panel V2, Phase 7.1 — the platform heartbeat. UNLIKE the three
  // above it is not Verse-scoped and does not wait for a binding: it writes one
  // row every five minutes for as long as this process is alive, so that a
  // Verse with no observations can be told apart from a Verse nobody was
  // watching. It is deliberately the LAST thing armed, because it is the only
  // one whose absence is itself the signal — if this line never runs, the gap
  // it leaves is exactly what Diagnostics is supposed to show. Wrapped for the
  // same reason as the three above.
  //
  // CORRECTIVE PASS F1 — the one env gate on this pair.
  //
  // Both writers are unconditional, so ANY `node server.js` writes into the
  // production health plane: a developer's laptop appears in
  // `platform_heartbeats` as `local.<pid>`, and the coverage attestation — "at
  // least one backend instance was alive and recorded it" — then counts it.
  // That is a false claim about production made by a machine that is not
  // production, and it has already happened three times in this repository.
  //
  // The gate is opt-OUT rather than opt-in on purpose: production sets nothing
  // and keeps working, and only a developer who knows they are not production
  // has to say so. It gates the WRITERS, not the readers, so Diagnostics still
  // renders locally and correctly reports that nothing is checking in.
  if (process.env.DISABLE_PLATFORM_TELEMETRY_WRITERS === "1") {
    logger.warn({ context: "platform.telemetry" },
      "Platform heartbeat and probe writers are DISABLED by DISABLE_PLATFORM_TELEMETRY_WRITERS=1");
  } else {
  try {
    // CHILD-SAFETY-L1: each tick carries the known-content check's public-safe
    // summary (readiness, success rate, p95, holds; never a match count).
    startPlatformHeartbeat({ components: () => ({ knownContent: knownContentHeartbeatSummary() }) });
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "platform.heartbeat" }, "Platform heartbeat failed to start (non-fatal)");
  }
  // Command Panel V2, Phase 7.2 — the platform probes. Like the heartbeat this
  // is platform-scoped and waits for no binding, and unlike EVERY other
  // scheduler here it is the only one that TOUCHES A SUBSTRATE on purpose:
  // every five minutes it reads the database and lists an unoccupied prefix in
  // each storage bucket, so that "this dependency was last observed
  // unavailable" can become a bounded statement instead of an open-ended one.
  //
  // It is armed AFTER the heartbeat because the heartbeat answers "was anything
  // running?" and the probes answer "did the things it depends on answer?" — an
  // unarmed prober with a live heartbeat reads as `probe_never_ran`, which is
  // exactly the honest description of this line not having run. Wrapped for the
  // same reason as the four above: a scheduler failure must never affect
  // request serving.
  try {
    startPlatformProbe();
  } catch (err) {
    logger.warn({ err: String(err && err.message), context: "platform.probe" }, "Platform probe failed to start (non-fatal)");
  }
  }
});
httpServer.on("error", (err) => {
  logger.fatal({ err }, "HTTP server failed");
  shutdown("httpServerError", 1);
});
