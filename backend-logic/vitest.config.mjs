// The backend's tests are two kinds: vitest suites, and node:test suites
// (`import ... from "node:test"`), which run under `node --test` through their
// own npm scripts (test:push, test:realtime, test:account:*, ...). A bare
// `vitest run` collected the node:test files too and reported each as a failed
// file ("No test suite found" / "mock.module is not a function") although no
// test in it had run. Those files are excluded here, found by their import, so
// a whole `vitest run` measures exactly the vitest suites (PLATFORM-SWEEP #217).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));
const NODE_TEST = /from\s+["']node:test["']/;
function nodeTestFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".") || entry.name === "priv-portal-dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...nodeTestFiles(full));
    else if (/\.test\.(m?js|cjs)$/.test(entry.name) && NODE_TEST.test(fs.readFileSync(full, "utf8"))) out.push(path.relative(root, full).split(path.sep).join("/"));
  }
  return out;
}

export default defineConfig({
  // The whole backend tree (tests/ and the node:test suites beside their modules, e.g. mobileArch).
  // setupFiles: the L1 object fence answers from an empty set in suites without a database (tests/helpers/vitestSetup.mjs).
  test: { exclude: [...configDefaults.exclude, ...nodeTestFiles(root)], setupFiles: ["tests/helpers/vitestSetup.mjs"] },
});
