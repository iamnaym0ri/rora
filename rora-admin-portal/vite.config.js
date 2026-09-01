import fs from "fs";
import path from "path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { PRIV_PORTAL_API_PATTERNS } from "../backend-logic/moderationArch/privilege/privPortalRouteAllowlist.js";

// PHASE 2 (§22) — the dev proxy is DERIVED from the production route allowlist.
//
// It used to be a second hand-maintained regex, and it had already drifted: it
// admitted none of `/ops/*`, `/platform/readiness`, `/system-settings/*`,
// `/mail/*`, `/fulfillment/*`, `/sessions/*/revoke` or the erase/purge/case-note
// user routes, all of which production serves. A developer hitting one of those
// under `vite dev` got the SPA shell instead of the API, and the mismatch is
// invisible until somebody tries.
//
// The recon called drift between "frontend route / backend mount / production
// allowlist / dev proxy / test mocks / action policy" a critical risk class, and
// the Support outage was one instance of it. §22 asks for the POSSIBILITY of
// recurrence to be reduced rather than for this instance to be patched — so the
// second catalog is deleted instead of corrected. There is now one authoritative
// source and this file computes from it.
//
// Each allowlist pattern is anchored `^…$` against a PORTAL-RELATIVE path; the
// proxy matches a full URL, so the anchors are stripped and re-anchored under
// the concealed `/p/:token` prefix.
const PORTAL_API_PATTERN = new RegExp(
  `^/p/[^/]+(?:${PRIV_PORTAL_API_PATTERNS
    .map((pattern) => pattern.source.replace(/^\^/, "").replace(/\$$/, ""))
    .join("|")})$`,
);

function shouldServePortalShell(req) {
  const pathname = String(req.url || "").split("?")[0];
  if (!pathname.startsWith("/p/")) return false;
  if (pathname.includes("/@vite/")) return false;
  if (pathname.startsWith("/node_modules/")) return false;
  if (path.extname(pathname)) return false;

  const accept = String(req.headers?.accept || "").toLowerCase();
  const secFetchDest = String(req.headers?.["sec-fetch-dest"] || "").toLowerCase();
  const secFetchMode = String(req.headers?.["sec-fetch-mode"] || "").toLowerCase();

  return accept.includes("text/html") || secFetchDest === "document" || secFetchMode === "navigate";
}

function portalSpaFallbackPlugin() {
  const indexTemplatePath = path.resolve("index.html");
  const previewIndexPath = path.resolve("../backend-logic/priv-portal-dist/index.html");

  return {
    name: "portal-spa-fallback",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== "GET" || !shouldServePortalShell(req)) {
          return next();
        }

        const template = fs.readFileSync(indexTemplatePath, "utf8");
        const html = await server.transformIndexHtml(req.url, template);
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html");
        return res.end(html);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== "GET" || !shouldServePortalShell(req)) {
          return next();
        }

        const html = fs.readFileSync(previewIndexPath, "utf8");
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html");
        return res.end(html);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendTarget = String(env.VITE_BACKEND_PROXY_TARGET || "http://127.0.0.1:5000").trim();

  return {
    appType: "spa",
    base: "./",
    plugins: [react(), portalSpaFallbackPlugin()],
    build: {
      outDir: "../backend-logic/priv-portal-dist",
      emptyOutDir: true,
    },
    server: {
      proxy: {
        [PORTAL_API_PATTERN.source]: {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});
