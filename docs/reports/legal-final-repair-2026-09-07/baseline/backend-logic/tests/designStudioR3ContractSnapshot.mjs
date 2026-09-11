#!/usr/bin/env node

// Variant Layer — Design Studio DS-R3 — browser-safe logical boundary.
//
// DS-R3 needs the DS-R1 parser, resolver and contrast authority to run inside a
// browser without duplicating them and without importing a backend production
// module. The implementation therefore moved verbatim to
// `designStudio/core/logic/`, and `backend-logic` re-exports it.
//
// This suite is the parity proof for that move:
//   1. the neutral graph is genuinely browser-safe (no Node builtin, no Buffer);
//   2. the Node hashing path and the browser snapshot path produce byte-identical
//      contracts, so the recorded snapshot hashes can never silently drift;
//   3. the snapshot path is a hash shortcut only — every structural rule still
//      fails closed.

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseShapeContract,
  parseSealedShapeContractSnapshot,
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";
import { computeShapeContractHash } from "../verseArch/shapeContracts/shapeContractHash.js";
import {
  canonicalizeShapeValue,
} from "../verseArch/shapeContracts/shapeContractCanonicalize.js";
import { PresentationFoundationError } from "../verseArch/shapeContracts/shapeContractErrors.js";
import {
  SWITCHBOARD_AUTHORITIES,
  SYNTHETIC_SWITCHBOARD_CONTRACT_HASH,
  makeSyntheticSwitchboardContractSnapshot,
  rawSyntheticSwitchboardContract,
} from "../../rora-frontend/src/designStudio/core/fixtures/syntheticSwitchboardContract.mjs";
import {
  RESOURCE_AUTHORITIES,
  SYNTHETIC_RESOURCE_CONTRACT_HASH,
  makeSyntheticResourceContractSnapshot,
  rawSyntheticResourceContract,
} from "../../rora-frontend/src/designStudio/core/fixtures/syntheticResourceContract.mjs";
import {
  MINIMAL_AUTHORITIES,
  SYNTHETIC_MINIMAL_CONTRACT_HASH,
  makeSyntheticMinimalStudioContractSnapshot,
  rawSyntheticMinimalStudioContract,
} from "../../rora-frontend/src/designStudio/core/fixtures/syntheticMinimalContract.mjs";

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    failures.push(name);
    process.stderr.write(`  ✗ ${name}\n      ${error?.stack || error}\n`);
  }
}

function throwsFoundation(fn) {
  assert.throws(fn, (error) => error instanceof PresentationFoundationError);
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const logicRoot = resolve(repoRoot, "backend-logic/verseArch/designStudio/core/logic");

function walk(root) {
  if (!existsSync(root)) return [];
  if (statSync(root).isFile()) return [root];
  return readdirSync(root, { withFileTypes: true })
    .flatMap((entry) => walk(resolve(root, entry.name)))
    .sort();
}

process.stdout.write("Design Studio DS-R3 — browser-safe boundary and contract snapshots\n");

test("neutral logic graph exists and uses no Node builtin, Buffer, or crypto", () => {
  const files = walk(logicRoot).filter((path) => extname(path) === ".mjs");
  assert.ok(files.length >= 14, `expected the extracted logic modules, saw ${files.length}`);
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    // `utf8.mjs` documents why Buffer is gone; nothing may reference it in code.
    const code = source.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(code, /\bBuffer\b/, path);
    assert.doesNotMatch(code, /from\s+["']node:/, path);
    assert.doesNotMatch(code, /\bcreateHash\b|\brequire\s*\(/, path);
    assert.doesNotMatch(code, /\bprocess\.|\b__dirname\b|\bglobalThis\.Buffer\b/, path);
  }
});

test("neutral logic graph imports nothing outside designStudio/core", () => {
  for (const path of walk(logicRoot).filter((entry) => extname(entry) === ".mjs")) {
    const source = readFileSync(path, "utf8");
    for (const [, specifier] of source.matchAll(/from\s+["']([^"']+)["']/g)) {
      assert.ok(specifier.startsWith("./") || specifier.startsWith("../"), `${path}: ${specifier}`);
      assert.doesNotMatch(specifier, /\.\.\/\.\.\//, `${path}: ${specifier}`);
    }
  }
});

test("TextEncoder ordering matches Buffer ordering for canonical sorts", async () => {
  const { compareUtf8Bytes } = await import("../verseArch/designStudio/core/logic/utf8.mjs");
  const samples = ["", "a", "ab", "b", "A", "é", "€", "🙂", "z", "", "", "ss", "ß"];
  for (const left of samples) {
    for (const right of samples) {
      assert.equal(
        compareUtf8Bytes(left, right),
        Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8")),
        `${JSON.stringify(left)} vs ${JSON.stringify(right)}`,
      );
    }
  }
});

test("recorded switchboard snapshot hash equals the Node-sealed hash", () => {
  const sealed = sealShapeContract(rawSyntheticSwitchboardContract(), SWITCHBOARD_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, SYNTHETIC_SWITCHBOARD_CONTRACT_HASH);
  assert.equal(computeShapeContractHash({
    ...sealed,
    identity: { ...sealed.identity, contractHash: undefined },
  }), SYNTHETIC_SWITCHBOARD_CONTRACT_HASH);
});

test("recorded minimal snapshot hash equals the Node-sealed hash", () => {
  const sealed = sealShapeContract(rawSyntheticMinimalStudioContract(), MINIMAL_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, SYNTHETIC_MINIMAL_CONTRACT_HASH);
});

test("recorded Resource-proof snapshot hash equals the Node-sealed hash", () => {
  const sealed = sealShapeContract(rawSyntheticResourceContract(), RESOURCE_AUTHORITIES);
  assert.equal(sealed.identity.contractHash, SYNTHETIC_RESOURCE_CONTRACT_HASH);
  const snapshot = makeSyntheticResourceContractSnapshot();
  const image = snapshot.presentation.surfaces[0].properties
    .find((entry) => entry.propertyKey === "noteBackdropImage");
  assert.equal(image.controlKey, "resource.image.v1");
  assert.equal(image.baseRequired, false);
});

test("browser snapshot and Node seal produce byte-identical contracts", () => {
  for (const [snapshot, sealed] of [
    [
      makeSyntheticSwitchboardContractSnapshot(),
      sealShapeContract(rawSyntheticSwitchboardContract(), SWITCHBOARD_AUTHORITIES),
    ],
    [
      makeSyntheticMinimalStudioContractSnapshot(),
      sealShapeContract(rawSyntheticMinimalStudioContract(), MINIMAL_AUTHORITIES),
    ],
    [
      makeSyntheticResourceContractSnapshot(),
      sealShapeContract(rawSyntheticResourceContract(), RESOURCE_AUTHORITIES),
    ],
  ]) {
    assert.equal(canonicalizeShapeValue(snapshot), canonicalizeShapeValue(sealed));
    assert.ok(Object.isFrozen(snapshot));
  }
});

test("Node parseShapeContract accepts the browser snapshot unchanged", () => {
  const snapshot = makeSyntheticSwitchboardContractSnapshot();
  const reparsed = parseShapeContract(
    JSON.parse(JSON.stringify(snapshot)),
    SWITCHBOARD_AUTHORITIES,
  );
  assert.equal(canonicalizeShapeValue(reparsed), canonicalizeShapeValue(snapshot));
});

test("snapshot path still fails closed on an unknown contract field", () => {
  const raw = rawSyntheticSwitchboardContract();
  throwsFoundation(() => parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_SWITCHBOARD_CONTRACT_HASH },
    unexpectedRegion: { anything: true },
  }, SWITCHBOARD_AUTHORITIES));
});

test("snapshot path still fails closed on a foreign control key", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.surfaces[0].properties[0].controlKey = "attacker.control.v1";
  throwsFoundation(() => parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_SWITCHBOARD_CONTRACT_HASH },
  }, SWITCHBOARD_AUTHORITIES));
});

test("snapshot path still fails closed on an undeclared scope", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.surfaces[6].properties[0].allowedScopes = [{ kind: "entity", entityKind: "channel" }];
  throwsFoundation(() => parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_SWITCHBOARD_CONTRACT_HASH },
  }, SWITCHBOARD_AUTHORITIES));
});

test("snapshot path rejects a malformed or missing stored hash", () => {
  const raw = rawSyntheticSwitchboardContract();
  throwsFoundation(() => parseSealedShapeContractSnapshot(raw, SWITCHBOARD_AUTHORITIES));
  throwsFoundation(() => parseSealedShapeContractSnapshot({
    ...raw,
    identity: { ...raw.identity, contractHash: "sha256:not-a-digest" },
  }, SWITCHBOARD_AUTHORITIES));
});

test("Node parse still rejects a contract whose stored hash does not match", () => {
  const raw = rawSyntheticSwitchboardContract();
  throwsFoundation(() => parseShapeContract({
    ...raw,
    identity: { ...raw.identity, contractHash: SYNTHETIC_MINIMAL_CONTRACT_HASH },
  }, SWITCHBOARD_AUTHORITIES));
});

test("minimal proof contract stays a genuinely minimal single-scope recipe", () => {
  const contract = makeSyntheticMinimalStudioContractSnapshot();
  assert.equal(contract.presentation.surfaces.length, 1);
  assert.equal(contract.presentation.surfaces[0].properties.length, 4);
  assert.equal(contract.presentation.profileSurface, null);
  assert.equal(contract.presentation.namedPresets, undefined);
  const scopes = new Set(contract.presentation.surfaces[0].properties
    .flatMap((property) => property.allowedScopes.map((scope) => scope.kind)));
  assert.deepEqual([...scopes], ["verse"]);
  assert.equal(contract.metadata.testOnly, true);
  assert.equal(contract.metadata.freezeState.canonicalEligible, false);
});

test("switchboard proof contract still carries 29 properties and 10 frozen presets", () => {
  const contract = makeSyntheticSwitchboardContractSnapshot();
  const properties = contract.presentation.surfaces
    .reduce((total, surface) => total + surface.properties.length, 0);
  assert.equal(contract.presentation.surfaces.length, 8);
  assert.equal(properties, 29);
  assert.equal(contract.presentation.namedPresets.length, 10);
  assert.ok(contract.presentation.namedPresets.every((preset) => preset.status === "frozen"));
  assert.equal(contract.identity.status, "draft");
  assert.equal(contract.metadata.testOnly, true);
});

process.stdout.write(`\n${passed} passed, ${failed} failed\n`);
if (failed) {
  process.stderr.write(`Failures: ${failures.join(", ")}\n`);
  process.exitCode = 1;
}
