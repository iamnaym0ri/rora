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
const args = new Set(process.argv.slice(2));

const FORBIDDEN_RUNTIME_SEGMENTS = Object.freeze([
  `${path.sep}shared${path.sep}designStudio${path.sep}`,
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
  // The legal release shares its exact catalog/guard and birthday policy with
  // the frontend. Package these narrow runtime dependencies explicitly; the
  // forbidden frontend/Design Studio source graph remains excluded.
  for (const name of ["legal", "auth"]) {
    await fs.cp(path.join(repoRoot, "shared", name), path.join(root, "shared", name), { recursive: true });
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

function productionProofEnv(port, overrides = {}) {
  return {
    PATH: process.env.PATH,
    LANG: process.env.LANG || "C.UTF-8",
    NODE_ENV: "production",
    PORT: String(port),
    SESSION_SECRET: "production-layout-proof-session-secret",
    SUPABASE_URL: "http://127.0.0.1:9",
    SUPABASE_SERVICE_ROLE_KEY: "production-layout-proof-service-role",
    ALLOW_INSECURE_LOCAL_COOKIES: "1",
    ...overrides,
  };
}

async function waitForExit(child, timeoutMs, label, outputRef) {
  return await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      reject(new Error(`${label} timed out\n${bounded(outputRef())}`));
    }, timeoutMs);
    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("exit", (code, signal) => {
      clearTimeout(timeout);
      resolve({ code, signal });
    });
  });
}

async function proveDirectNodeStart(backendRoot) {
  const port = await unusedPort();
  const child = spawn(process.execPath, ["server.js"], {
    cwd: backendRoot,
    env: productionProofEnv(port),
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let combined = "";

  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`node server.js did not listen\n${bounded(combined)}`)), 25_000);
      const inspect = (chunk) => {
        combined += chunk;
        if (!combined.includes("Server listening")) return;
        clearTimeout(timeout);
        child.stdout.off("data", inspect);
        child.stderr.off("data", inspect);
        resolve();
      };
      child.stdout.on("data", inspect);
      child.stderr.on("data", inspect);
      child.once("exit", (code, signal) => {
        clearTimeout(timeout);
        reject(new Error(`node server.js exited before listen (${code ?? signal})\n${bounded(combined)}`));
      });
    });

    const response = await fetch(`http://127.0.0.1:${port}/health`);
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.status, "degraded");
    assert.equal(body.checks.supabase, "unhealthy");
    assert.equal(body.checks.sessionStore, "unhealthy");

    const exit = waitForExit(child, 12_000, "SIGTERM shutdown", () => combined);
    child.kill("SIGTERM");
    assert.deepEqual(await exit, { code: 0, signal: null });
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }
}

async function proveStartupFailuresAreFatal(backendRoot) {
  const missingSecretPort = await unusedPort();
  const missingSecretEnv = productionProofEnv(missingSecretPort);
  delete missingSecretEnv.SESSION_SECRET;
  const missingSecret = spawn(process.execPath, ["server.js"], {
    cwd: backendRoot,
    env: missingSecretEnv,
    shell: false,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let missingSecretOutput = "";
  missingSecret.stdout.on("data", (chunk) => { missingSecretOutput += chunk; });
  missingSecret.stderr.on("data", (chunk) => { missingSecretOutput += chunk; });
  const missingSecretExit = await waitForExit(
    missingSecret,
    10_000,
    "missing SESSION_SECRET probe",
    () => missingSecretOutput,
  );
  assert.notEqual(missingSecretExit.code, 0);
  assert.match(missingSecretOutput, /SESSION_SECRET is required/);

  for (const [eventName, trigger, expectedLog] of [
    ["uncaught exception", "setTimeout(() => { throw new Error('fatal-process-proof'); }, 100)", /Uncaught Exception/],
    ["unhandled rejection", "setTimeout(() => { Promise.reject(new Error('fatal-process-proof')); }, 100)", /Unhandled Rejection/],
  ]) {
    const port = await unusedPort();
    const child = spawn(
      process.execPath,
      ["--input-type=module", "--eval", `await import('./server.js'); ${trigger};`],
      {
        cwd: backendRoot,
        env: productionProofEnv(port),
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let combined = "";
    child.stdout.on("data", (chunk) => { combined += chunk; });
    child.stderr.on("data", (chunk) => { combined += chunk; });
    const result = await waitForExit(child, 25_000, eventName, () => combined);
    assert.equal(result.code, 1, `${eventName} must exit 1\n${bounded(combined)}`);
    assert.match(combined, expectedLog);
    assert.match(combined, /Backend shutdown started/);
  }
}

async function main() {
  const retainArg=[...args].find(arg=>arg.startsWith('--artifact-root='));
  const artifactRoot=retainArg?path.resolve(retainArg.slice('--artifact-root='.length)):await fs.mkdtemp(path.join(os.tmpdir(), "rora-production-layout-"));
  if(retainArg){
    assert.ok(path.isAbsolute(retainArg.slice('--artifact-root='.length))&&!artifactRoot.startsWith(repoRoot+path.sep),'artifact_must_be_outside_repository');
    await fs.mkdir(artifactRoot,{mode:0o700});
  }
  try {
    const backendRoot = await assembleProductionTree(artifactRoot);
    const entrypoints = [
      path.join(backendRoot, "server.js"),
      path.join(backendRoot, "verseArch", "designStudio", "designStudioService.js"),
      path.join(backendRoot, "verseArch", "designStudio", "productionContractRegistry.js"),
    ];
    const graph = await scanLocalGraph(entrypoints, artifactRoot);
    assert.ok([...graph].some((file) => file.endsWith(path.join("verseArch", "designStudio", "core", "logic", "compatibility.mjs"))));
    for (const file of graph) {
      assert.equal(FORBIDDEN_RUNTIME_SEGMENTS.some((segment) => file.includes(segment)), false, `forbidden production module: ${file}`);
    }

    // Negative proof needs one temporarily absent file, not a second tree copy.
    const core=path.join(backendRoot,'verseArch','designStudio','core','logic','compatibility.mjs');
    await fs.rename(core,core+'.proof-held');
    try{await assert.rejects(
      scanLocalGraph([
        path.join(backendRoot, "verseArch", "designStudio", "designStudioService.js"),
      ], artifactRoot),
      /missing local module/,
    );}finally{await fs.rename(core+'.proof-held',core);}

    if (!args.has("--skip-install")) {
      await run("npm", ["ci", "--omit=dev", "--no-audit", "--no-fund"], { cwd: backendRoot, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    }
    if(args.has('--reuse-deps'))await fs.symlink(path.join(sourceBackend,'node_modules'),path.join(backendRoot,'node_modules'),'dir');
    if (!args.has("--skip-startup")) {
      await proveDirectNodeStart(backendRoot);
      await proveStartupFailuresAreFatal(backendRoot);
    }

    output(`PASS production layout: ${graph.size} local modules resolved inside the artifact`);
    output("PASS missing backend core module: deterministic failure detected");
    if (!args.has("--skip-startup")) {
      output("PASS direct Node start: health degrades honestly and SIGTERM exits cleanly");
      output("PASS fatal startup/process paths: missing secret and fatal events exit non-zero");
    }
  } finally {
    if(args.has('--reuse-deps'))await fs.unlink(path.join(artifactRoot,'backend-logic','node_modules')).catch(()=>{});
    if(!retainArg)await fs.rm(artifactRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  process.stderr.write(`FAIL production layout: ${error.message}\n`);
  process.exitCode = 1;
});
