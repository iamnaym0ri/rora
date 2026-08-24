#!/usr/bin/env node

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  assemblyErrorCopy,
  descriptionCanGenerate,
  generatedRecipeKey,
  rerollSlugCandidate,
} from "../verseGenerateLogic.js";

assert.equal(descriptionCanGenerate("sculpture"), true);
assert.equal(descriptionCanGenerate("詩集棚"), true);
assert.equal(descriptionCanGenerate("?"), false);
assert.equal(descriptionCanGenerate("  a  "), false);

assert.equal(rerollSlugCandidate("the-salt-line", 2), "the-salt-line-2");
assert.equal(rerollSlugCandidate("studio-54", 2), "studio-54-2");
assert.equal(rerollSlugCandidate("a".repeat(40), 2), `${"a".repeat(38)}-2`);
assert.equal(rerollSlugCandidate("a".repeat(40), 26), `${"a".repeat(37)}-26`);
assert.equal(rerollSlugCandidate("verse", 1), null);

assert.equal(generatedRecipeKey({ recipeKey: "channel_hub" }), "channel_hub");
assert.equal(generatedRecipeKey({ recipeId: "gallery_showcase.showcase_wall" }), "showcase_wall");
assert.equal(generatedRecipeKey({ recipeId: "editorial_journal.reader" }), "reader");

assert.equal(assemblyErrorCopy("Generation failed.", "Fallback"), "Assembly failed.");
assert.equal(
  assemblyErrorCopy("Could not generate the generated Verse.", "Fallback"),
  "Could not assemble the assembled Verse.",
);
assert.equal(assemblyErrorCopy("", "Generation is unavailable."), "Assembly is unavailable.");

const generateFlowSource = readFileSync(
  fileURLToPath(new URL("../VerseGenerateFlow.jsx", import.meta.url)),
  "utf8",
);
assert.doesNotMatch(
  generateFlowSource,
  /VerseCreatorFlow|Build one by hand|onHandBuild|handBuild/,
  "the describe-first flow must not expose or mount the legacy manual Creator",
);
assert.match(generateFlowSource, /Create your new Verse!/);
assert.match(generateFlowSource, /<Blocks size=\{17\} \/> Assemble my Verse/);
assert.match(generateFlowSource, /vg-descriptionField[\s\S]*<textarea/);
assert.doesNotMatch(generateFlowSource, /Primary assembly brief/);
assert.doesNotMatch(generateFlowSource, /Generate this Verse|Generation failed|Try a different one/);

const generateFlowStyles = readFileSync(
  fileURLToPath(new URL("../../verse-generate.css", import.meta.url)),
  "utf8",
);
assert.match(
  generateFlowStyles,
  /--vg-focus-border: rgba\(216, 58, 123, 0\.1\)[\s\S]*width: min\(96vw, 1080px\)[\s\S]*@media \(max-width: 760px\) \{[\s\S]*\.vg-desktopMeta \{\s*display: none;/,
);

console.log("verseGenerateLogic: 23 passed, 0 failed");
