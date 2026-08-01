#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../..");
const sourceBackend = path.join(repoRoot, "backend-logic");
const sourceShared = path.join(repoRoot, "shared", "designStudio");
const args = new Set(process.argv.slice(2));

const SHARED_PRODUCTION_INPUTS = Object.freeze([
  ["logic", "logic"],
  [path.join("recipes", "channelHub"), path.join("recipes", "channelHub")],
  ["registryCatalog.mjs", "registryCatalog.mjs"],
  ["registryDiagnostics.mjs", "registryDiagnostics.mjs"],
]);

const FORBIDDEN_RUNTIME_SEGMENTS = Object.freeze([
  `${path.sep}shared${path.sep}designStudio${path.sep}fixtures${path.sep}`,
  `${path.sep}shared${path.sep}designStudio${path.sep}recipes${path.sep}switchboard${path.sep}`,
  `${path.sep}rora-frontend${path.sep}`,
]);

function output(message) {
  process.stdout.write(`${message}\n`);
}

function bounded(text, max = 6000) {
  return String(text || "").slice(-max);
}

async function copyBackend(destination) {
  await fs.cp(sourceBackend, destination, {
    recursive: true,
    filter(source) {
      const relative = path.relative(sourceBackend, source);
      if (!relative) return true;
      const first = relative.split(path.sep)[0];
      if (["node_modules", "tests", "logs", "coverage"].includes(first)) return false;
      if (first === "uploads" && relative !== "uploads") return false;
      if (relative === path.join("scripts", "sql") || relative.startsWith(`${path.join("scripts", "sql")}${path.sep}`)) return false;
      return !path.basename(source).startsWith(".env");
    },
  });
}

async function assembleProductionTree(root) {
  const backendDestination = path.join(root, "backend-logic");
  await copyBackend(backendDestination);
  for (const [sourceRelative, destinationRelative] of SHARED_PRODUCTION_INPUTS) {
    const source = path.join(sourceShared, sourceRelative);
    const destination = path.join(root, "shared", "designStudio", destinationRelative);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.cp(source, destination, { recursive: true });
  }
  return backendDestination;
}

function localSpecifiers(source) {
  const executableSource = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const values = new Set();
  const patterns = [
    /\b(?:import|export)\s+(?:[^"']*?\s+from\s+)?["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of executableSource.matchAll(pattern)) values.add(match[1]);
  }
  return [...values].filter((specifier) => specifier.startsWith("."));
}

async function resolveLocalImport(parentFile, specifier) {
  const base = path.resolve(path.dirname(parentFile), specifier);
  const candidates = path.extname(base)
    ? [base]
    : [base, `${base}.js`, `${base}.mjs`, `${base}.cjs`, path.join(base, "index.js"), path.join(base, "index.mjs")];
  for (const candidate of candidates) {
    try {
      if ((await fs.stat(candidate)).isFile()) return candidate;
    } catch {
      // Try the next Node-compatible local resolution candidate.
    }
  }
  throw new Error(`missing local module: ${specifier} imported by ${parentFile}`);
}

async function scanLocalGraph(entrypoints, artifactRoot) {
  const queue = [...entrypoints];
  const visited = new Set();
  while (queue.length) {
    const current = queue.pop();
    if (visited.has(current)) continue;
    const relative = path.relative(artifactRoot, current);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(`local import escaped the artifact: ${current}`);
    }
    const source = await fs.readFile(current, "utf8");
    visited.add(current);
    for (const specifier of localSpecifiers(source)) {
      queue.push(await resolveLocalImport(current, specifier));
    }
  }
  return visited;
}

async function run(command, commandArgs, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, { ...options, shell: false });
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => { stdout += chunk; });
    child.stderr?.on("data", (chunk) => { stderr += chunk; });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) return resolve({ stdout, stderr });
      reject(new Error(`${command} exited ${code ?? signal}\n${bounded(stdout)}\n${bounded(stderr)}`));
    });
  });
}

async function unusedPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

async function proveNpmStart(backendRoot) {
  const port = await unusedPort();
  const env = {
    PATH: process.env.PATH,
    LANG: process.env.LANG || "C.UTF-8",
    NODE_ENV: "production",
    PORT: String(port),
    SESSION_SECRET: "production-layout-proof-session-secret",
    SUPABASE_URL: "http://127.0.0.1:9",
    SUPABASE_SERVICE_ROLE_KEY: "production-layout-proof-service-role",
    ALLOW_INSECURE_LOCAL_COOKIES: "1",
  };
  await new Promise((resolve, reject) => {
    const child = spawn("npm", ["start"], {
      cwd: backendRoot,
      env,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let combined = "";
    let settled = false;
    const timeout = setTimeout(() => finish(new Error(`npm start timed out\n${bounded(combined)}`)), 25_000);

    function finish(error) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
      if (error) reject(error);
      else resolve();
    }

    function onData(chunk) {
      combined += chunk;
      if (combined.includes("Server listening")) finish();
    }

    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.once("error", finish);
    child.once("exit", (code, signal) => {
      if (!settled) finish(new Error(`npm start exited before listen (${code ?? signal})\n${bounded(combined)}`));
    });
  });
}

async function main() {
  const artifactRoot = await fs.mkdtemp(path.join(os.tmpdir(), "rora-production-layout-"));
  const brokenRoot = await fs.mkdtemp(path.join(os.tmpdir(), "rora-production-layout-missing-"));
  try {
    const backendRoot = await assembleProductionTree(artifactRoot);
    const entrypoints = [
      path.join(backendRoot, "server.js"),
      path.join(backendRoot, "verseArch", "designStudio", "designStudioService.js"),
      path.join(backendRoot, "verseArch", "designStudio", "productionContractRegistry.js"),
    ];
    const graph = await scanLocalGraph(entrypoints, artifactRoot);
    assert.ok([...graph].some((file) => file.endsWith(path.join("shared", "designStudio", "logic", "compatibility.mjs"))));
    for (const file of graph) {
      assert.equal(FORBIDDEN_RUNTIME_SEGMENTS.some((segment) => file.includes(segment)), false, `forbidden production module: ${file}`);
    }

    await fs.cp(artifactRoot, brokenRoot, { recursive: true });
    await fs.rm(path.join(brokenRoot, "shared", "designStudio", "logic", "compatibility.mjs"));
    await assert.rejects(
      scanLocalGraph([
        path.join(brokenRoot, "backend-logic", "verseArch", "designStudio", "designStudioService.js"),
      ], brokenRoot),
      /missing local module/,
    );

    if (!args.has("--skip-install")) {
      await run("npm", ["ci", "--omit=dev", "--no-audit", "--no-fund"], { cwd: backendRoot, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    }
    if (!args.has("--skip-startup")) await proveNpmStart(backendRoot);

    output(`PASS production layout: ${graph.size} local modules resolved inside the artifact`);
    output("PASS missing shared module: deterministic failure detected");
    if (!args.has("--skip-startup")) output("PASS npm start: listener reached through the assembled production graph");
  } finally {
    await fs.rm(artifactRoot, { recursive: true, force: true });
    await fs.rm(brokenRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  process.stderr.write(`FAIL production layout: ${error.message}\n`);
  process.exitCode = 1;
});
