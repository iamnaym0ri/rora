// PRIV PORTAL MOUNT — the portal's static / document / API wiring, as one
// function `routes.js` calls and a test can call with safe dependencies.
//
// It lives here rather than inline in `routes.js` for a specific reason. The
// R0 defect (F-02) was in this wiring, not in the allowlist beneath it, and
// `routes.js` cannot be imported in a test without pulling in every controller
// and their module-scope Supabase clients. Extracting the mount lets
// `privPortalMount.test.mjs` exercise the exact production sequence — same
// classifier, same order, same fallbacks — against a stub privilege router,
// with no database, no scheduler and no provider anywhere near it.
//
// Nothing about authorization moved. The privileged session middleware, CSRF
// and `assertCan` all live inside the router this hands off to.

import express from "express";
import fs from "fs";
import path from "path";
import { classifyPortalRequest, toPortalRelativePath } from "./privPortalRequestClass.js";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Classify an Express request against the shared portal classifier. */
export function portalRequestClass(req, portalBasePath) {
  return classifyPortalRequest({
    method: req.method,
    portalPath: toPortalRelativePath(req.path, portalBasePath),
    accept: req.get("accept") || "",
    secFetchDest: req.get("sec-fetch-dest") || "",
    secFetchMode: req.get("sec-fetch-mode") || "",
  });
}

/**
 * Serve the built SPA shell with its `<base href>` rewritten to the concealed
 * portal path, so the bundle's relative asset URLs resolve under `/p/:token/`.
 */
export function sendPortalIndex(res, portalBasePath, distDir) {
  const indexPath = path.join(distDir, "index.html");
  if (!fs.existsSync(indexPath)) {
    return res.status(404).send("Privilege portal bundle not found.");
  }

  const baseHref = `${portalBasePath.replace(/\/+$/, "")}/`;
  const indexHtml = fs
    .readFileSync(indexPath, "utf8")
    .replace('<base data-portal-base="true" href="/" />', `<base data-portal-base="true" href="${baseHref}" />`);

  res.set("Cache-Control", "private, no-store");
  return res.type("html").send(indexHtml);
}

/**
 * Mount the privilege portal at `/p/<token>`.
 *
 * Order matters and is asserted by the test:
 *   1. classifier → only `api` reaches the privilege router
 *   2. express.static → serves a real asset
 *   3. SPA fallback → only `document` gets the shell, so a MISSING asset 404s
 *      instead of receiving an HTML body under a script content type
 *   4. (caller's) `/p` catch-all → everything else
 */
export function attachPrivPortal(app, { portalBasePath, distDir, router }) {
  const portalFallbackPattern = new RegExp(`^${escapeRegex(portalBasePath)}(?:/.*)?$`);

  app.use(portalBasePath, (req, res, next) => {
    if (portalRequestClass(req, portalBasePath) !== "api") return next();
    return router(req, res, next);
  });

  app.use(portalBasePath, express.static(distDir, { index: false }));

  app.get(portalFallbackPattern, (req, res, next) => {
    if (portalRequestClass(req, portalBasePath) !== "document") return next();
    return sendPortalIndex(res, portalBasePath, distDir);
  });

  return app;
}
