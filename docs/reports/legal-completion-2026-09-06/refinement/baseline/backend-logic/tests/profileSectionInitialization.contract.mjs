import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const profileSource = await readFile(
  new URL("../../rora-frontend/src/main/sections/ProfileSection.jsx", import.meta.url),
  "utf8",
);

const displayNameDeclaration = profileSource.indexOf("const profileDisplayName =");
const blockCallback = profileSource.indexOf("const blockProfileUser =");
const reportCallback = profileSource.indexOf("const reportProfileUser =");

assert.ok(displayNameDeclaration >= 0, "ProfileSection must declare profileDisplayName");
assert.ok(blockCallback >= 0, "ProfileSection must define its block callback");
assert.ok(reportCallback >= 0, "ProfileSection must define its report callback");
assert.ok(
  displayNameDeclaration < blockCallback && displayNameDeclaration < reportCallback,
  "profileDisplayName must initialize before Profile action hooks evaluate it",
);

console.log("Profile section initialization contract — passed");
