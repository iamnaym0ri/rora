#!/usr/bin/env node

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  assemblyErrorCopy,
  descriptionCanGenerate,
  descriptionLooksThin,
  generatedRecipeKey,
  isDescriptionGuidance,
  rerollSlugCandidate,
} from "../verseGenerateLogic.js";

assert.equal(descriptionCanGenerate("sculpture"), true);
assert.equal(descriptionCanGenerate("詩集棚"), true);
assert.equal(descriptionCanGenerate("?"), false);
assert.equal(descriptionCanGenerate("  a  "), false);

// The nudge is advisory. It may suggest, and it may never gate: a short brief
// the assembler would build from must still reach the button.
assert.equal(descriptionLooksThin("a portfolio for my film photography"), true);
assert.equal(descriptionCanGenerate("a portfolio for my film photography"), true);
assert.equal(descriptionLooksThin(""), false);
assert.equal(descriptionLooksThin("   "), false);
assert.equal(
  descriptionLooksThin("A weekly journal where I publish long essays about city architecture for readers"),
  false,
);

// The answers that are a conversation, not a fault. These decide whether a
// reply is shown as calm guidance or as the red failure panel, so the set is
// the actual contract — not the copy that happens to sit on top of it.
assert.equal(isDescriptionGuidance("description_needs_detail"), true);
assert.equal(isDescriptionGuidance("description_out_of_scope"), true);
assert.equal(isDescriptionGuidance("validation_failed"), true);
assert.equal(isDescriptionGuidance("recipe_unresolved"), true);
assert.equal(isDescriptionGuidance("slug_taken"), false);
assert.equal(isDescriptionGuidance("internal_error"), false);
assert.equal(isDescriptionGuidance(undefined), false);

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

// A description answer is judged FIRST, so it can never fall through to a
// branch that calls setError — which is how "tell us a little more" used to
// arrive wearing the red panel reserved for things that actually broke.
assert.match(generateFlowSource, /if \(isDescriptionGuidance\(code\)\) \{/);
assert.match(generateFlowSource, /<div className="vg-guide" role="status">/);

// Nothing may announce construction before the first call could have refused.
// Measured refusals: 3.2s and 5.9s. A "fitting the blocks together" claim
// inside that window is the thing that made a refusal look like a collapsed
// build, so the threshold encodes the observed ceiling, not a guess.
const shapeStageAfter = Number(
  /\{ key: "shape",[^}]*after: (\d+) \}/.exec(generateFlowSource)?.[1],
);
assert.ok(
  Number.isFinite(shapeStageAfter) && shapeStageAfter >= 6000,
  `the construction stage must not start before a refusal can arrive (got ${shapeStageAfter})`,
);

// The recovery probe must NOT be gated on the absence of a response. A gateway
// 502/504 carries one, says nothing about what the server did, and is exactly
// the case where a Verse can exist while the browser is told it failed.
assert.match(generateFlowSource, /\} else if \(err\?\.roraServiceError\?\.mayHaveCompleted\) \{/);
assert.doesNotMatch(generateFlowSource, /!err\?\.response && err\?\.roraServiceError\?\.mayHaveCompleted/);

// Answers that are account gates, not creation failures, must be named rather
// than swept into the generic "could not assemble".
assert.match(generateFlowSource, /code === "legal_acceptance_required"/);
assert.match(generateFlowSource, /code === "rate_limited"/);

// The request carries its own deadline. Inheriting the 12s global default is
// what created a Verse the browser then reported as a failure.
assert.match(generateFlowSource, /timeout: GENERATE_TIMEOUT_MS/);
assert.ok(
  Number(/const GENERATE_TIMEOUT_MS = ([\d_]+);/.exec(generateFlowSource)?.[1].replace(/_/g, "")) >= 60000,
);

const generateFlowStyles = readFileSync(
  fileURLToPath(new URL("../../verse-generate.css", import.meta.url)),
  "utf8",
);
assert.match(
  generateFlowStyles,
  /--vg-focus-border: rgba\(216, 58, 123, 0\.1\)[\s\S]*width: min\(96vw, 1080px\)[\s\S]*@media \(max-width: 760px\) \{[\s\S]*\.vg-desktopMeta \{\s*display: none;/,
);

// The guidance notice must not be styled from the danger palette.
assert.match(generateFlowStyles, /\.vg-guide \{/);
assert.doesNotMatch(
  /\.vg-guide \{[\s\S]*?\}/.exec(generateFlowStyles)?.[0] || "",
  /danger|#ffb1b1/,
);

console.log("verseGenerateLogic: 44 passed, 0 failed");
