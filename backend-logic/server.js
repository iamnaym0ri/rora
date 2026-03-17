import express from "express";
import dotenv from "dotenv";
dotenv.config();

import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import cookieParser from "cookie-parser";
import attachRoutes from "./routes.js";
import sessionTimeout from "./middlewares/sessionTimeout.js";
import csrfDoubleSubmit, { mintCsrfToken } from "./middlewares/csrfDoubleSubmit.js";
import emergencyMiddleware from "./moderationArch/emergencyMiddleware.js";
import passport from "passport";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const PORT = Number(process.env.PORT) || 5000;
const SESSION_SECRET = String(process.env.SESSION_SECRET).trim();
if (!SESSION_SECRET) {
  throw new Error("SESSION_SECRET is required");
}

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

app.use((req, res, next) => {
  console.log("➡️ Incoming:", req.method, req.path);
  next();
});

app.set("trust proxy", 1);

app.use(helmet({ hsts: false }));
if (String(process.env.NODE_ENV || "").trim().toLowerCase() === "production") {
  app.use(helmet.hsts({
    maxAge: 15552000,
    includeSubDomains: true,
    preload: true,
  }));
}

const allowedOrigins = [
  normalizeOrigin("http://localhost:5173"),
  normalizeOrigin(process.env.FRONTEND_URL),
  normalizeOrigin(process.env.FRONTEND_ORIGIN),
  ...parseOriginList(process.env.FRONTEND_ALLOWED_ORIGINS),
];
const uniqueAllowedOrigins = Array.from(new Set(allowedOrigins.filter(Boolean)));

console.log("Allowed origins:", uniqueAllowedOrigins);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);

    const normalizedOrigin = normalizeOrigin(origin);
    if (uniqueAllowedOrigins.includes(normalizedOrigin)) {
      return cb(null, true);
    }

    return cb(null, false);
  },
  credentials: true
}));

app.use(express.json({
  limit: "2mb",
  verify: (req, _res, buf) => {
    // Preserve raw body for webhook signature verification (LiveKit)
    if (req.url && req.url.includes("/calls/webhook")) {
      req.rawBody = buf.toString();
    }
  },
}));

app.use(cookieParser());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ─── Session store: Postgres in production, MemoryStore for local dev ────
const sessionConfig = {
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    maxAge: 1000 * 60 * 60 * 24,
  },
};

if (process.env.DATABASE_URL) {
  const PgStore = connectPgSimple(session);
  sessionConfig.store = new PgStore({
    conString: process.env.DATABASE_URL,
    tableName: "session",
    createTableIfMissing: true,
    pruneSessionInterval: 60 * 15, // prune expired sessions every 15 min
  });
  console.log("[session] Using Postgres session store");
} else {
  console.warn("[session] No DATABASE_URL — using in-memory session store (dev only)");
}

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
  console.log("✅ Routes attached");
} catch (err) {
  console.error("❌ Failed to attach routes:", err);
}

// Unified API error response for middleware-level failures (multer, validation, etc.).
app.use((err, _req, res, next) => {
  if (!err) return next();

  if (err.code === "unsupported_media_type") {
    return res.status(400).json({
      code: "unsupported_media_type",
      message: "Unsupported attachment type.",
    });
  }

  if (err.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        code: "file_too_large",
        message: "Attachment exceeds upload size limit.",
      });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        code: "too_many_files",
        message: "Too many attachments uploaded.",
      });
    }
    return res.status(400).json({
      code: "upload_error",
      message: "Invalid upload payload.",
    });
  }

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

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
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
      console.warn("[oauth-host-check] DISCORD_CALLBACK_URL host matches FRONTEND_URL — callback should point to the backend, not the frontend.");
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
        console.warn("[oauth-host-check] GOOGLE_CALLBACK_URL host matches FRONTEND_URL — callback should point to the backend, not the frontend.");
      }
    } catch { /* */ }
  }
})();

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server listening at http://localhost:${PORT}`);
});
