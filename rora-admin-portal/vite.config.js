import fs from "fs";
import path from "path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const PORTAL_API_PATTERN = /^\/p\/[^/]+\/(csrf|auth(?:\/.*)?|stats|queue\/(?:pending|flagged|assign|item\/[^/]+\/[^/]+)|actions(?:\/.*)?|reports(?:\/(?:transparency|\d+|(?:\d+\/(?:resolve|escalate)))?)?|audit|users\/(?:search|[^/]+\/(?:detail|restrict|ban|lift-ban))|accounts(?:\/(?:create|performance|[^/]+\/(?:suspend|revoke|reactivate|reset-credentials)))?|policy\/(?:active|versions|create|[^/]+\/activate)|emergency\/(?:state|writes-disabled|full-lockdown|deactivate|mass-revoke-sessions)|bug-reports(?:\/(?:[^/]+(?:\/(?:status|override-severity|assign|comment|resolve))?))?|feedback(?:\/(?:[^/]+(?:\/(?:respond|close|assign))?))?|appeals(?:\/(?:[^/]+(?:\/(?:uphold|overturn|escalate)))?)?)$/;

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
