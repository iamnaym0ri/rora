import express from "express";
import fs from "fs";
import path from "path";
import shellController from "./roraShell/shellController.js";
import mainController from "./roraArch/mainController.js";
import verseController from "./verseArch/verseController.js";
import moderationController from "./moderationArch/moderationController.js";
import privilegeRouter from "./moderationArch/privilege/privilegeRouter.js";
import waitlistRoute from "./waitlistRoute.js";
import { publicEntryRouter as shareEntryRouter, apiRouter as shareApiRouter } from "./shareArch/shareController.js";
import { fileURLToPath } from "url";
import { logger } from "./shared/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PRIV_PORTAL_DIST_DIR = path.join(__dirname, "priv-portal-dist");
const PRIV_PORTAL_API_PATH = /^\/(csrf|auth(?:\/.*)?|stats|queue\/(?:pending|flagged|assign|item\/[^/]+\/[^/]+)|actions(?:\/.*)?|reports(?:\/(?:transparency|\d+|(?:\d+\/(?:resolve|escalate)))?)?|audit|users\/(?:search|[^/]+\/(?:detail|restrict|ban|lift-ban))|accounts(?:\/(?:create|performance|[^/]+\/(?:suspend|revoke|reactivate|reset-credentials)))?|policy\/(?:active|versions|create|[^/]+\/activate)|emergency\/(?:state|writes-disabled|full-lockdown|deactivate|mass-revoke-sessions)|bug-reports(?:\/(?:[^/]+(?:\/(?:status|override-severity|assign|comment|resolve))?))?|feedback(?:\/(?:[^/]+(?:\/(?:respond|close|assign))?))?|appeals(?:\/(?:[^/]+(?:\/(?:uphold|overturn|escalate))?))?|system-settings\/[^/]+|mail\/(?:health|test-send)|fulfillment\/(?:reservations(?:\/(?:import|process|release-expired|confirmation-blast\/(?:preview|execute)|reopen-blast\/(?:preview|execute)|[^/]+(?:\/reissue-claim-code)?))?|backer-codes(?:\/(?:generate|stats|inspect|cleanup-reservations|[^/]+\/revoke))?|backer-badge\/grant)|platform\/readiness)/;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isPortalDocumentRequest(req) {
  if (req.method !== "GET") return false;
  if (path.extname(req.path)) return false;

  const accept = String(req.get("accept") || "").toLowerCase();
  const secFetchDest = String(req.get("sec-fetch-dest") || "").toLowerCase();
  const secFetchMode = String(req.get("sec-fetch-mode") || "").toLowerCase();

  return accept.includes("text/html") || secFetchDest === "document" || secFetchMode === "navigate";
}

function sendPortalIndex(res, portalBasePath) {
  const indexPath = path.join(PRIV_PORTAL_DIST_DIR, "index.html");
  if (!fs.existsSync(indexPath)) {
    return res.status(404).send("Privilege portal bundle not found.");
  }

  const baseHref = `${portalBasePath.replace(/\/+$/, "")}/`;
  const indexHtml = fs
    .readFileSync(indexPath, "utf8")
    .replace('<base data-portal-base="true" href="/" />', `<base data-portal-base="true" href="${baseHref}" />`);

  return res.type("html").send(indexHtml);
}

export default function attachRoutes(app) {
  const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  // Legacy compatibility — keep /shell only in non-production environments.
  if (!isProduction) {
    app.use("/shell", shellController);
  }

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
    const portalBasePath = `/p/${portalToken}`;
    const portalFallbackPattern = new RegExp(`^${escapeRegex(portalBasePath)}(?:/.*)?$`);

    app.use(portalBasePath, (req, res, next) => {
      if (isPortalDocumentRequest(req) || path.extname(req.path) || !PRIV_PORTAL_API_PATH.test(req.path)) {
        return next();
      }

      return privilegeRouter(req, res, next);
    });
    app.use(portalBasePath, express.static(PRIV_PORTAL_DIST_DIR, { index: false }));
    app.get(portalFallbackPattern, (req, res, next) => {
      if (!isPortalDocumentRequest(req)) {
        return next();
      }
      return sendPortalIndex(res, portalBasePath);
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
