import fs from "fs";
import path from "path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { PRIV_PORTAL_API_PATTERNS } from "../backend-logic/moderationArch/privilege/privPortalRouteAllowlist.js";
import { isPortalDocumentRequest } from "../backend-logic/moderationArch/privilege/privPortalRequestClass.js";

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

// Vite's own dev-server endpoints, which never belong to the portal. These are
// dev-only and therefore live here rather than in the shared classifier.
const VITE_INTERNAL_PREFIXES = ["/@vite/", "/@fs/", "/@id/", "/@react-refresh", "/src/", "/node_modules/"];

// R0 / F-02 — the document decision is now the SAME function production uses.
//
// It used to be `path.extname(pathname)`, which refused every control-plane
// system id because they all contain a dot, so `/p/<token>/control-plane/
// systems/postgres.primary` never got the SPA shell in development either.
// `privilegeDevProxyParity.test.mjs` kept passing throughout, because the
// allowlist and the proxy regex were both correct — the classifier above them
// was not. Sharing it removes the possibility of the two drifting again.
function shouldServePortalShell(req) {
  const pathname = String(req.url || "").split("?")[0];
  if (!pathname.startsWith("/p/")) return false;

  // Strip `/p/<token>` to get the portal-relative path the classifier expects.
  const portalPath = pathname.replace(/^\/p\/[^/]+/, "") || "/";
  if (VITE_INTERNAL_PREFIXES.some((prefix) => portalPath.startsWith(prefix))) return false;

  return isPortalDocumentRequest({
    method: req.method || "GET",
    portalPath,
    accept: req.headers?.accept || "",
    secFetchDest: req.headers?.["sec-fetch-dest"] || "",
    secFetchMode: req.headers?.["sec-fetch-mode"] || "",
  });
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

// The dev/preview port is configurable and defaults to the historical 4174.
//
// 4174 was occupied by an unrelated checkout's preview during the recon, and
// `playwright.config.ts` pins `--strictPort`, so the visual suite could not
// start at all. One env var, read by the dev server, the preview server and the
// visual suite, keeps them on the same port without editing three files.
const DEFAULT_PORT = 4174;
export function resolveAdminPort(env = process.env) {
  const raw = Number.parseInt(String(env.RORA_ADMIN_PORT || "").trim(), 10);
  return Number.isInteger(raw) && raw > 0 && raw < 65536 ? raw : DEFAULT_PORT;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const backendTarget = String(env.VITE_BACKEND_PROXY_TARGET || "http://127.0.0.1:5000").trim();
  const port = resolveAdminPort({ ...env, ...process.env });

  return {
    appType: "spa",
    base: "./",
    plugins: [react(), portalSpaFallbackPlugin()],
    build: {
      rollupOptions: { maxParallelFileOps: 1 },
      outDir: "../backend-logic/priv-portal-dist",
      emptyOutDir: true,
    },
    server: {
      port,
      proxy: {
        [PORTAL_API_PATTERN.source]: {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
      },
    },
    preview: { port },
  };
});
