#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  SWITCHBOARD_AUTHORITIES,
  SWITCHBOARD_SURFACE_ORDER,
  SYNTHETIC_SWITCHBOARD_CONTRACT_HASH,
  SYNTHETIC_SWITCHBOARD_ORDERED_CONTRACT_HASH,
  rawSyntheticSwitchboardContract,
  rawSyntheticSwitchboardOrderedContract,
} from "../../rora-frontend/src/designStudio/core/fixtures/syntheticSwitchboardContract.mjs";
import {
  sealShapeContract,
} from "../verseArch/shapeContracts/shapeContractSchema.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  process.stdout.write(`  ✓ ${name}\n`);
}

process.stdout.write("Design Studio DS-R4 — display-order schema successor\n");

test("the existing 1.1.0 bytes and hash remain unchanged", () => {
  const sealed = sealShapeContract(rawSyntheticSwitchboardContract(), SWITCHBOARD_AUTHORITIES);
  assert.equal(sealed.identity.contractSchemaVersion, "1.1.0");
  assert.equal(sealed.presentation.surfaceOrder, undefined);
  assert.equal(sealed.identity.contractHash, SYNTHETIC_SWITCHBOARD_CONTRACT_HASH);
});

test("1.2.0 surfaceOrder is normative and hash-bound", () => {
  const sealed = sealShapeContract(
    rawSyntheticSwitchboardOrderedContract(),
    SWITCHBOARD_AUTHORITIES,
  );
  assert.deepEqual(sealed.presentation.surfaceOrder, [...SWITCHBOARD_SURFACE_ORDER]);
  assert.equal(sealed.identity.contractHash, SYNTHETIC_SWITCHBOARD_ORDERED_CONTRACT_HASH);
});

test("unknown and duplicate surface keys fail closed", () => {
  for (const surfaceOrder of [
    ["verse_shell", "unknown_surface"],
    ["verse_shell", "verse_shell"],
  ]) {
    const raw = rawSyntheticSwitchboardOrderedContract();
    raw.presentation.surfaceOrder = surfaceOrder;
    assert.throws(() => sealShapeContract(raw, SWITCHBOARD_AUTHORITIES));
  }
});

test("a partial reviewed order is legal and omitted surfaces remain declared", () => {
  const raw = rawSyntheticSwitchboardOrderedContract();
  raw.presentation.surfaceOrder = ["stage", "verse_shell"];
  const sealed = sealShapeContract(raw, SWITCHBOARD_AUTHORITIES);
  assert.deepEqual(sealed.presentation.surfaceOrder, ["stage", "verse_shell"]);
  assert.equal(sealed.presentation.surfaces.length, 8);
});

test("surfaceOrder is illegal in the unchanged 1.1.0 schema", () => {
  const raw = rawSyntheticSwitchboardContract();
  raw.presentation.surfaceOrder = ["verse_shell"];
  assert.throws(() => sealShapeContract(raw, SWITCHBOARD_AUTHORITIES));
});

process.stdout.write(`\n${passed} passed, 0 failed\n`);
