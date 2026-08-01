#!/usr/bin/env node

import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(scriptDir, "../..");

const HELP = `Design Studio binding operator

Usage:
  node backend-logic/scripts/ops/designStudioBinding.mjs inspect --verse-id <id> [--json]
  node backend-logic/scripts/ops/designStudioBinding.mjs bind --verse-id <id> --expected-contract-hash <hash> [--acknowledge-dormant-overrides] [--confirm] [--dry-run]
  node backend-logic/scripts/ops/designStudioBinding.mjs unbind --verse-id <id> --expected-contract-hash <hash> --reason <reason> [--confirm] [--dry-run]
  node backend-logic/scripts/ops/designStudioBinding.mjs seal --verse-id <id> --expected-contract-hash <hash> --certification-ref <ref> --release-ref <ref> [--confirm] [--dry-run]
  node backend-logic/scripts/ops/designStudioBinding.mjs suspend --verse-id <id> --reason <reason> [--confirm] [--dry-run]
  node backend-logic/scripts/ops/designStudioBinding.mjs resume --verse-id <id> [--confirm] [--dry-run]
  node backend-logic/scripts/ops/designStudioBinding.mjs rotate --verse-id <id> --expected-contract-hash <old-hash> --next-contract-hash <new-hash> --reason <reason> [--confirm-architecture-change] [--dry-run]

Mutations are dry-run by default. --confirm activates bind/unbind/seal/suspend/resume;
rotate requires --confirm-architecture-change. Credentials and the operator identity
come only from backend-logic/.env or the server environment. No secret CLI options are accepted.
`;

const COMMAND_OPTIONS = Object.freeze({
  inspect: new Set(["verse-id", "json"]),
  bind: new Set(["verse-id", "expected-contract-hash", "acknowledge-dormant-overrides", "confirm", "dry-run"]),
  unbind: new Set(["verse-id", "expected-contract-hash", "reason", "confirm", "dry-run"]),
  seal: new Set(["verse-id", "expected-contract-hash", "certification-ref", "release-ref", "confirm", "dry-run"]),
  suspend: new Set(["verse-id", "reason", "confirm", "dry-run"]),
  resume: new Set(["verse-id", "confirm", "dry-run"]),
  rotate: new Set(["verse-id", "expected-contract-hash", "next-contract-hash", "reason", "confirm-architecture-change", "dry-run"]),
});
const BOOLEAN_OPTIONS = new Set([
  "json",
  "acknowledge-dormant-overrides",
  "confirm",
  "confirm-architecture-change",
  "dry-run",
]);

function fail(message) {
  const error = new Error(message);
  error.code = "invalid_cli_arguments";
  throw error;
}

function parse(argv) {
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) return { help: true };
  const command = argv[0];
  if (!COMMAND_OPTIONS[command]) fail("Unknown command.");
  const options = {};
  for (let index = 1; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--") || token.includes("=")) fail("Options must use --name value form.");
    const name = token.slice(2);
    if (!COMMAND_OPTIONS[command].has(name) || Object.hasOwn(options, name)) {
      fail("Unknown or duplicate option.");
    }
    if (BOOLEAN_OPTIONS.has(name)) {
      options[name] = true;
    } else {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) fail(`Missing value for --${name}.`);
      options[name] = value;
      index += 1;
    }
  }
  if (!options["verse-id"]) fail("--verse-id is required.");
  return { command, options };
}

function requireOptions(options, names) {
  for (const name of names) {
    if (!options[name]) fail(`--${name} is required.`);
  }
}

function writeResult(result, json = false) {
  if (json) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return;
  }
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

async function main() {
  const parsed = parse(process.argv.slice(2));
  if (parsed.help) {
    process.stdout.write(HELP);
    return;
  }

  dotenv.config({ path: path.join(backendRoot, ".env") });
  const { designStudioBindingService } = await import(
    "../../verseArch/designStudio/designStudioBindingService.js"
  );
  const { command, options } = parsed;
  if (command === "inspect") {
    const result = await designStudioBindingService.inspect({ verseId: options["verse-id"] });
    writeResult(result, options.json === true);
    return;
  }

  const requirements = {
    bind: ["expected-contract-hash"],
    unbind: ["expected-contract-hash", "reason"],
    seal: ["expected-contract-hash", "certification-ref", "release-ref"],
    suspend: ["reason"],
    resume: [],
    rotate: ["expected-contract-hash", "next-contract-hash", "reason"],
  };
  requireOptions(options, requirements[command]);
  const confirmed = command === "rotate"
    ? options["confirm-architecture-change"] === true
    : options.confirm === true;
  const dryRun = options["dry-run"] === true || !confirmed;
  const operatorId = dryRun ? null : String(process.env.DESIGN_STUDIO_OPERATOR_ID || "").trim();
  if (!dryRun && !operatorId) {
    fail("DESIGN_STUDIO_OPERATOR_ID is required in the server/operator environment for a confirmed mutation.");
  }

  const result = await designStudioBindingService.mutate({
    action: command,
    verseId: options["verse-id"],
    expectedContractHash: options["expected-contract-hash"] || null,
    nextContractHash: options["next-contract-hash"] || null,
    certificationRef: options["certification-ref"] || null,
    releaseRef: options["release-ref"] || null,
    reason: options.reason || null,
    acknowledgeDormantOverrides: options["acknowledge-dormant-overrides"] === true,
    operatorId,
    dryRun,
  });
  writeResult(result);
}

main().catch((error) => {
  if (error?.name === "DesignStudioBindingError" && typeof error.toPublic === "function") {
    process.stderr.write(`${JSON.stringify(error.toPublic())}\n`);
  } else if (error?.code === "invalid_cli_arguments") {
    process.stderr.write(`${JSON.stringify({ code: error.code, message: error.message })}\n`);
  } else {
    process.stderr.write(`${JSON.stringify({ code: "dependency_unavailable", message: "The binding authority is temporarily unavailable." })}\n`);
  }
  process.exitCode = 1;
});
