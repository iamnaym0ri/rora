#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../../../../..");
const repo = path.resolve(frontend, "..");
const runtimeDir = path.resolve(here, "..");

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function walk(dir, predicate = () => true) {
  const output = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) output.push(...walk(target, predicate));
    else if (predicate(target)) output.push(target);
  }
  return output;
}

const verseSource = read(path.join(frontend, "src/Verse.jsx"));
const verseNavSource = read(path.join(frontend, "src/verseNav.jsx"));
const selectorSource = read(path.join(runtimeDir, "presentationSelection.js"));
const transportSource = read(path.join(runtimeDir, "wallSummaryTransport.js"));
const productionRuntimeFiles = walk(runtimeDir, (file) =>
  /\.(?:js|jsx)$/.test(file)
  && !file.includes(`${path.sep}__tests__${path.sep}`)
  && !file.includes(`${path.sep}__harness__${path.sep}`));
const productionRuntimeSource = productionRuntimeFiles.map(read).join("\n");

assert.equal(
  (verseSource.match(/selectChannelHubPresentation\s*\(\s*\{/g) || []).length,
  1,
  "Verse must have exactly one presentation decision call",
);
assert.match(selectorSource, /presentationKey === CHANNEL_HUB_PUBLIC_PRESENTATION\.SWITCHBOARD_V2/);
assert.match(selectorSource, /family: CHANNEL_HUB_PRESENTATION_FAMILY\.UNAVAILABLE/);
assert.match(selectorSource, /family: CHANNEL_HUB_PRESENTATION_FAMILY\.EXISTING/);
assert.equal(
  (transportSource.match(/channel-hub\/wall-summary/g) || []).length,
  1,
  "one aggregate wall route must be owned by the transport adapter",
);
assert.doesNotMatch(productionRuntimeSource, /from\s+["'][^"']*(?:__harness__|fixtures)[^"']*["']/i);
assert.doesNotMatch(productionRuntimeSource, /(?:createClient|from\s+["']@supabase\/supabase-js)/i);
assert.doesNotMatch(productionRuntimeSource, /axios\.(?:get|post|put|patch|delete)\([^\n]*(?:active|presence|summary-card)/i);
assert.match(verseSource, /<SwitchboardRuntime payload=\{payload\}/);
assert.match(verseSource, /<ChannelHubPresentationUnavailable/);
assert.match(verseSource, /<ChatHubLayout/);
assert.match(verseSource, /<SelfVerseCommandLauncher \/>/);
assert.match(verseNavSource, /recipeStateRequestRef\.current \+= 1/);
assert.match(verseNavSource, /recipeStateVerseId === resolvedVerseId \? recipeState : null/);
assert.match(verseNavSource, /resolvedVerseId \? "loading" : "idle"/);
assert.ok(
  verseSource.indexOf("CHANNEL_HUB_PRESENTATION_FAMILY.UNAVAILABLE")
    < verseSource.indexOf("function renderLayout()"),
  "eligible authority failure must return before the protected legacy layout branch",
);

const backendSelector = read(path.join(repo, "backend-logic/verseArch/channelHub/presentationSelection.js"));
assert.ok(selectorSource.includes("channel_hub_switchboard_v2"));
assert.ok(backendSelector.includes("channel_hub_switchboard_v2"));
assert.equal(selectorSource.includes("channel_hub_legacy"), false);
assert.equal(backendSelector.includes("channel_hub_legacy"), false);

const dist = path.join(frontend, "dist");
assert.ok(fs.existsSync(dist), "production dist must exist; run npm run build first");
const distFiles = walk(dist, (file) => /\.(?:js|html|css)$/.test(file));
const distSource = distFiles.map(read).join("\n");
assert.match(distSource, /channel_hub_switchboard_v2/, "Switchboard must intentionally enter production dist");
assert.match(distSource, /data-channel-hub-presentation/, "the one production branch marker must enter dist");
assert.match(distSource, /No historical interface has been loaded/);
assert.equal(distSource.includes("channel_hub_legacy"), false);
assert.equal(distSource.includes("CHANNEL_HUB_SWITCHBOARD_ENABLED"), false);
for (const forbidden of [
  "fixture-workshop",
  "switchboard-harness-root",
  "r3b-integration-root",
  "__R3B_SET_PRESENTATION__",
  "SB-CORE-",
]) {
  assert.equal(distSource.includes(forbidden), false, `${forbidden} must stay outside production dist`);
}
assert.equal(fs.existsSync(path.join(dist, "switchboard-harness.html")), false);
assert.equal(fs.existsSync(path.join(dist, "switchboard-integration-harness.html")), false);

process.stdout.write(
  `Switchboard runtime isolation contract passed (${productionRuntimeFiles.length} runtime modules, ${distFiles.length} dist assets).\n`,
);
