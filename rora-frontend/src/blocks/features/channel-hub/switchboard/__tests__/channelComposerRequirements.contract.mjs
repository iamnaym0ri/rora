#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  channelComposerRequirement,
  channelComposerRequirementMet,
} from "../channelComposerRequirements.js";

const image = { mediaClass: "image" };
const document = { mediaClass: "document" };

assert.equal(channelComposerRequirement("media").key, "image");
assert.equal(channelComposerRequirement("media").accept.includes("application/pdf"), false);
assert.equal(channelComposerRequirementMet({ kind: "media", draftText: "caption only" }), false);
assert.equal(channelComposerRequirementMet({ kind: "media", attachment: document }), false);
assert.equal(channelComposerRequirementMet({ kind: "media", attachment: image }), true);

for (const kind of ["talk", "announcement", "contribution", "notes"]) {
  assert.equal(channelComposerRequirement(kind).key, "text");
  assert.equal(channelComposerRequirementMet({ kind, attachment: image }), false);
  assert.equal(channelComposerRequirementMet({ kind, draftText: "hello", attachment: image }), true);
}

assert.equal(channelComposerRequirement("legacy-custom-kind").key, "text");
assert.equal(channelComposerRequirementMet({ kind: "legacy-custom-kind", attachment: image }), false);

process.stdout.write("19 passed, 0 failed\n");
