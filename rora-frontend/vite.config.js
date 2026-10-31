import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { assertLegalArtifactIntegrity } from "../shared/legal/releaseGuard.mjs";
import { viewportUnitsInlinePlugin, viewportUnitsPostcss } from "./scripts/viewportUnitsPlugin.mjs";
import { publicDocumentsPlugin } from "./scripts/publicDocumentsPlugin.mjs";

export default defineConfig(({ mode }) => ({
  // Adaptive large-display scaling: route every viewport unit (stylesheets
  // and inline style literals) through the --rora-v* tokens so root zoom can
  // re-base them. Identity for every unscaled viewport; see the plugin file.
  css: { postcss: { plugins: [viewportUnitsPostcss()] } },
  plugins: [react(), viewportUnitsInlinePlugin(), publicDocumentsPlugin(), {
    name: 'coordinated-legal-release-check',
    apply: 'build',
    buildStart() { if (mode !== 'legal-preview') assertLegalArtifactIntegrity(); },
  }, ...(mode === "legal-preview" ? [{
    name: "isolated-canonical-legal-preview",
    enforce: "pre",
    resolveId(source) {
      if (source.endsWith("shared/legal/catalog.json")) return fileURLToPath(new URL("../docs/reports/legal-completion-2026-09-06/refinement/release/catalog.next.json", import.meta.url));
    },
    transformIndexHtml(html) {
      return html.replace("<body>", '<body><style>.info-page{padding-top:34px;box-sizing:border-box}</style><aside style="position:fixed;top:0;left:0;right:0;z-index:99999;background:#221500;color:#fff;text-align:center;font:12px sans-serif;padding:3px;pointer-events:none">Local legal release preview — not published or in force</aside>');
    },
  }] : [])],
  build: {
    rollupOptions: {
      maxParallelFileOps: 1,
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            return "vendor";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    // WSL native fs supports inotify — polling is only needed when working
    // from /mnt/c (Windows fs). Opt into polling via VITE_USE_POLLING=1 if
    // the tree ever moves to a mounted Windows path. Default off keeps CPU
    // free for the backend instead of pinning a core scanning files.
    watch: process.env.VITE_USE_POLLING === "1"
      ? { usePolling: true, interval: 1000 }
      : { usePolling: false },
    proxy: {
      "/rora": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
      "/verses": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
      "/api": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
      "/uploads": {
        target: process.env.VITE_DEV_BACKEND_URL || "http://127.0.0.1:5000",
        changeOrigin: true,
        secure: false,
      },
    },
  },
}));
