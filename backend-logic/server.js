import express from "express";
import dotenv from "dotenv";
dotenv.config();

import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import attachRoutes from "./routes.js";
import sessionTimeout, { SESSION_IDLE_MAX_AGE_MS } from "./middlewares/sessionTimeout.js";
import csrfDoubleSubmit, { mintCsrfToken } from "./middlewares/csrfDoubleSubmit.js";
import emergencyMiddleware from "./moderationArch/emergencyMiddleware.js";
import passport from "passport";
import path from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";
import { logger } from "./shared/logger.js";
import { supabase } from "./shared/db.js";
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
import { startPlatformHeartbeat } from "./verseArch/platformHeartbeat/platformHeartbeatWriter.js";
import { startPlatformProbe } from "./verseArch/platformProbe/platformProbeRunner.js";
// Gate L (§17) — safe worker last-success summaries + exact deployed backend SHA
// for /health. Aggregate-safe (counts/timestamps only; no ids/secrets/config).
import { getPublicWorkerHealth } from "./verseArch/configCore/workerObservability.js";
import { getDeployedVersion } from "./shared/deploymentVersion.js";
import { mapUploadError } from "./middlewares/multer.js";
import { getRateLimitHealth } from "./shared/rateLimit.js";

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

function normalizeOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
}

function parseOriginList(value) {
  return String(value || "")
    .split(",")
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean);
}

// ─── Request ID propagation ──────────────────────────────────────────
app.use((req, res, next) => {
  req.requestId = req.headers["x-request-id"] ?? randomUUID();
  res.setHeader("X-Request-ID", req.requestId);
  next();
});

app.use(pinoHttp({
  logger,
  autoLogging: { ignore: (req) => req.url === "/" || req.url === "/health" },
  customProps: (req) => ({ requestId: req.requestId }),
}));

// After pino-http attaches req.log, enrich with requestId
app.use((req, _res, next) => {
  if (req.log && req.requestId) {
    req.log = req.log.child({ requestId: req.requestId });
  }
  next();
});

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

const allowedOrigins = [
  normalizeOrigin("http://localhost:5173"),
  normalizeOrigin("http://100.70.158.44:5173"),
  normalizeOrigin(process.env.FRONTEND_URL),
  normalizeOrigin(process.env.FRONTEND_ORIGIN),
  ...parseOriginList(process.env.FRONTEND_ALLOWED_ORIGINS),
];
const uniqueAllowedOrigins = Array.from(new Set(allowedOrigins.filter(Boolean)));

logger.info({ origins: uniqueAllowedOrigins }, "Allowed origins");

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);

    const normalizedOrigin = normalizeOrigin(origin);
    if (uniqueAllowedOrigins.includes(normalizedOrigin)) {
      return cb(null, true);
    }

    return cb(null, false);
  },
  credentials: true,
  exposedHeaders: ["Retry-After"],
}));

app.use("/rora/main/calls/webhook", express.raw({ type: "application/json", limit: "2mb" }));
app.use(express.json({ limit: "2mb" }));

app.use(cookieParser());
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
if (hasPgSessionConfig) {
  const PgStore = connectPgSimple(session);
  sessionConfig.store = new PgStore({
    conString: databaseUrl,
    tableName: "session",
    createTableIfMissing: true,
    pruneSessionInterval: 60 * 15, // prune expired sessions every 15 min
  });
  logger.info("[session] Using Postgres session store");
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
  });
});

app.use(session(sessionConfig));

app.use(passport.initialize());
app.use(sessionTimeout);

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
]));

// ─── Platform Emergency State Check ──────────────────────────────────
app.use(emergencyMiddleware);

app.get("/", (req, res) => {
  res.send("✅ Backend is running clean");
});

try {
  attachRoutes(app);
  logger.info("Routes attached");
} catch (err) {
  logger.fatal({ err }, "Failed to attach routes");
  throw err;
}

// Unified API error response for middleware-level failures (multer, validation, ApiError, etc.).
app.use((err, _req, res, next) => {
  if (!err) return next();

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

// Seed asset promotion — moved out of getFeed request path (runs every 5 minutes)
const PROMOTION_INTERVAL_MS = 5 * 60 * 1000;
setInterval(async () => {
  try {
    const { promoteEligibleSeedAssets } = await import("./verseArch/seedAssetPromotionService.js");
    const result = await promoteEligibleSeedAssets({ verseType: "aesthetics", limit: 60 });
    if (result?.promotedCount > 0) {
      logger.info({ promotedCount: result.promotedCount }, "Background seed promotion completed");
    }
  } catch (err) {
    logger.error({ err, context: "backgroundSeedPromotion" }, "Seed promotion background job failed");
  }
}, PROMOTION_INTERVAL_MS);

// Impression cleanup — delete impressions older than 30 days (runs once per day)
const IMPRESSION_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
setInterval(async () => {
  try {
    const verseModel = await import("./verseArch/verseModel.js");
    await verseModel.cleanupOldImpressions();
    logger.info("Impression cleanup completed");
  } catch (err) {
    logger.error({ err, context: "impressionCleanup" }, "Impression cleanup failed");
  }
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
setInterval(async () => {
  try {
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
  } catch (err) {
    logger.error({ err, context: "messageSignalCleanup" }, "Message signal cleanup failed");
  }
}, MESSAGE_SIGNAL_CLEANUP_INTERVAL_MS);

// Tripwire table cleanup — prune diagnostic data older than 60 days (runs weekly)
const TRIPWIRE_CLEANUP_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
setInterval(async () => {
  try {
    const verseModel = await import("./verseArch/verseModel.js");
    await verseModel.cleanupTripwireTables();
    logger.info("Tripwire cleanup completed");
  } catch (err) {
    logger.error({ err, context: "tripwireCleanup" }, "Tripwire cleanup failed");
  }
}, TRIPWIRE_CLEANUP_INTERVAL_MS);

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
    startPlatformHeartbeat();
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
