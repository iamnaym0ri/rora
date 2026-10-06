// Two bundles of the harness: `fixed` with the checkout's tracker, `old` with
// the tracker as committed at a60312e6 (git show), everything else identical.
// Uses the frontend's own esbuild and node_modules. Outputs: dist/, old/.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, "../../../..").replace(/\\/g, "/");
const FRONTEND = `${REPO}/rora-frontend`;
const esbuild = createRequire(import.meta.url)(`${FRONTEND}/node_modules/esbuild`);
const old = execFileSync("git", ["-C", REPO, "show", "a60312e6:rora-frontend/src/main/mobile/swipeGestures.js"], { encoding: "utf8" })
  .replace('"../../platform/native.js"', `"${FRONTEND}/src/platform/native.js"`)
  .replace('"../../platform/motionPreference.js"', `"${FRONTEND}/src/platform/motionPreference.js"`);
mkdirSync(join(here, "old"), { recursive: true });
writeFileSync(join(here, "old", "swipeGestures.js"), old);

const html = (name) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="${name}.css"><style>html,body{margin:0;background:#000}</style></head>
<body><div id="root"></div>
<script>window.__errors=[];addEventListener('error',(e)=>__errors.push(String(e.message)));addEventListener('unhandledrejection',(e)=>__errors.push(String(e.reason)));</script>
<script src="${name}.js"></script></body></html>`;

for (const name of ["fixed", "old"]) {
  const plugins = name === "old" ? [{
    name: "old-tracker",
    setup(build) {
      build.onResolve({ filter: /mobile\/swipeGestures\.js$/ }, () => ({ path: join(here, "old", "swipeGestures.js") }));
    },
  }] : [];
  await esbuild.build({
    entryPoints: { [name]: join(here, "entry.jsx") },
    outdir: join(here, "dist"),
    bundle: true,
    format: "iife",
    jsx: "automatic",
    loader: { ".js": "jsx", ".png": "empty", ".svg": "empty", ".woff2": "empty", ".woff": "empty", ".ttf": "empty" },
    define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"development"' },
    nodePaths: [`${FRONTEND}/node_modules`],
    external: ["/*"],
    plugins,
    logLevel: "warning",
  });
  writeFileSync(join(here, "dist", `${name}.html`), html(name));
}
console.log("built", join(here, "dist"));
