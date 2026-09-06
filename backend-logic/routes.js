import path from "path";
import shellController from "./roraShell/shellController.js";
import mainController from "./roraArch/mainController.js";
import realtimeRouter from "./realtimeArch/realtimeRoutes.js";
import verseController from "./verseArch/verseController.js";
import moderationController from "./moderationArch/moderationController.js";
import privilegeRouter from "./moderationArch/privilege/privilegeRouter.js";
import waitlistRoute from "./waitlistRoute.js";
import { publicEntryRouter as shareEntryRouter, apiRouter as shareApiRouter } from "./shareArch/shareController.js";
import { fileURLToPath } from "url";
import { logger } from "./shared/logger.js";
import { attachPrivPortal } from "./moderationArch/privilege/privPortalMount.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRIV_PORTAL_DIST_DIR = path.join(__dirname, "priv-portal-dist");

export default function attachRoutes(app) {
  const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  // Legacy compatibility — keep /shell only in non-production environments.
  if (!isProduction) {
    app.use("/shell", shellController);
  }

  // Rora Realtime Gateway — the public application realtime contract. Mounted
  // as ordinary routes on purpose: helmet, CORS, the session, sessionTimeout,
  // the CSRF guard and emergency containment all apply, which is precisely what
  // a WebSocket upgrade would have bypassed.
  app.use("/rora/realtime", realtimeRouter);

  // Main V2 domain controller — new architecture path
  app.use("/rora/main", mainController);

  // Public moderation endpoints (report submission)
  app.use("/rora/main/moderation", moderationController);

  // Verse backend remains isolated
  app.use("/verses", verseController);

  // Public waitlist signup — no auth required
  app.use("/waitlist", waitlistRoute);

  // Public share entry — desktop-first external share landing.
  // /s/:type/:id/:slug? serves crawler-aware OG metadata or redirects humans
  // to the SPA's public landing page. /api/share/* exposes the JSON contract.
  app.use("/s", shareEntryRouter);
  app.use("/api/share", shareApiRouter);

  // Hidden privilege portal — path loaded from environment, not hardcoded.
  // Any request to /p/:token where token doesn't match returns 404.
  const portalToken = process.env.PRIV_PORTAL_TOKEN;
  if (portalToken) {
    // R0 / F-02 — the static / document / API classification and the mount
    // order live in privPortalMount.js so a test can exercise the exact same
    // sequence without importing every controller in this file. The previous
    // inline version asked `path.extname(req.path)` whether a request was a
    // file, which was true for every dotted control-plane system id and made
    // that whole surface unreachable.
    attachPrivPortal(app, {
      portalBasePath: `/p/${portalToken}`,
      distDir: PRIV_PORTAL_DIST_DIR,
      router: privilegeRouter,
    });
    logger.info("Privilege portal route mounted");
  } else {
    logger.warn("PRIV_PORTAL_TOKEN not set - privilege portal disabled");
  }

  // Catch-all for /p/* — return generic 404 (no indication portal exists)
  app.use("/p", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
}
