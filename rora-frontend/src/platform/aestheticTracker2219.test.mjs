// Release 2.2.19 (owner items 4, 7 and 8): the researched colours, the shared tracker card, one chip per aesthetic.
import { test } from "node:test";
import assert from "node:assert/strict";
import { AESTHETIC_THEMES, canonicalAestheticKey, themeForAesthetic } from "../verses/aestheticThemeMap.js";
import {
  TRACKER_SHARE_MESSAGE,
  buildTrackerDisplay,
  sharedTrackerDisplay,
  tasteChipKey,
  trackerActivityCopy,
  trackerCardSnapshot,
} from "../verses/aestheticTrackerDisplay.js";

const lin = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const contrastOnBlack = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return (L + 0.05) / 0.05;
};

function formedSnapshot(id, label, evolution = "stable") {
  return {
    revision: 12,
    status: "ready",
    widget: { mayDisplayIdentity: true },
    metrics: { core: { displayed: 81 } },
    theme: { accent: "#123456" },
    stats: { interactionCount: 640 },
    tasteVec: [0.1, 0.2],
    layers: {
      core: { status: "ready", identity: { primaryAestheticId: id, label, confidence: 0.6 }, signals: { evolutionStatus: evolution }, stats: { interactionCount: 640, nonZeroTasteKeys: 4 } },
      lately: { status: "ready", identity: { primaryAestheticId: "goth", label: "trad goth" } },
    },
  };
}

test("every aesthetic is researched and its accent reads on pure black (WCAG 4.5:1)", () => {
  const keys = Object.keys(AESTHETIC_THEMES);
  assert.equal(keys.length, 100);
  for (const key of keys) {
    const theme = AESTHETIC_THEMES[key];
    assert.ok(contrastOnBlack(theme.accent) >= 4.5, `${key} ${theme.accent}`);
    assert.ok(theme.motif && Array.isArray(theme.stickers) && theme.stickers.length, `${key} decoration`);
    if (theme.textGradient) for (const stop of theme.gradient) assert.ok(contrastOnBlack(stop) >= 4.5, `${key} gradient ${stop}`);
  }
});

test("scene is neon pink with its pink, lime and blue gradient (no longer teal); gradients are the exception", () => {
  assert.equal(themeForAesthetic("scene").accent, "#ff2bd6");
  assert.notEqual(themeForAesthetic("scene queen").accent, "#39e0c8");
  assert.deepEqual(themeForAesthetic("Scene Queen").gradient, ["#ff2bd6", "#9dff00", "#00b7ff"]);
  assert.equal(themeForAesthetic("trad goth").motif, "bats");
  assert.ok(themeForAesthetic("goth").stickers.includes("bat"));
  assert.equal(themeForAesthetic("y2k mcbling").motif, "chrome");
  const withGradient = Object.values(AESTHETIC_THEMES).filter((theme) => theme.gradient).length;
  assert.ok(withGradient > 0 && withGradient < 30, `${withGradient} gradients`);
});

test("an id and its label are one taste chip, read as the label", () => {
  assert.deepEqual(tasteChipKey("softgirl"), { key: "softgirl", label: "Soft Girl" });
  assert.deepEqual(tasteChipKey("Soft Girl"), tasteChipKey("softgirl"));
  assert.equal(canonicalAestheticKey("trad goth"), "goth");
  assert.equal(tasteChipKey("Moonlit Something").key, "x:moonlitsomething");
});

test("the shared card says exactly what the tracker says for the same snapshot", () => {
  const snapshot = formedSnapshot("scene", "scene queen");
  const tracker = buildTrackerDisplay(snapshot);
  const shared = buildTrackerDisplay(trackerCardSnapshot(snapshot));
  for (const field of ["state", "headline", "eyebrow", "label", "accent", "evolution", "aestheticKey"]) {
    assert.deepEqual(shared[field], tracker[field], field);
  }
  assert.equal(tracker.headline, "Scene Queen");
  assert.equal(tracker.state, "formed");
});

test("the card subset keeps only what the card shows (no taste vectors)", () => {
  const card = trackerCardSnapshot(formedSnapshot("goth", "trad goth"));
  assert.equal(card.v, 1);
  assert.equal(card.tasteVec, undefined);
  assert.equal(card.stats, undefined);
  assert.equal(card.layers.lately, undefined);
  assert.equal(card.layers.core.identity.primaryAestheticId, "goth");
});

test("a 2.2.19 share renders its card; an older share falls back to the label its sender saw", () => {
  const sent = { contentType: "tracker", trackerCard: trackerCardSnapshot(formedSnapshot("goth", "trad goth", "evolving")) };
  const fromCard = sharedTrackerDisplay(sent);
  assert.equal(fromCard.state, "formed");
  assert.equal(fromCard.headline, "Trad Goth");
  assert.equal(fromCard.evolution, "evolving");
  // The pre-2.2.19 server read a stale copy and stored no label; the sender's app wrote it into the message.
  const legacy = sharedTrackerDisplay({ contentType: "tracker", trackerLabel: null, trackerStatus: "forming" }, "Someone's aesthetic is scene queen");
  assert.equal(legacy.state, "formed");
  assert.equal(legacy.headline, "Scene Queen");
  assert.equal(legacy.aestheticKey, "scene");
  const nothing = sharedTrackerDisplay({ contentType: "tracker" }, "Shared an aesthetic tracker with you.");
  assert.equal(nothing.state, "forming");
});

test("a tracker share is sent as the owner asked", () => {
  assert.equal(TRACKER_SHARE_MESSAGE, "Sent their current aesthetic status");
});

test("tracker notifications take the aesthetic's researched colour", () => {
  const copy = trackerActivityCopy({ activity_type: "aesthetic_tracker_update", payload: { eventType: "core_formed", aestheticId: "scene" } });
  assert.equal(copy.accent, "#ff2bd6");
});

test("a forming core shows the same progress in the shared card as in the tracker, older snapshots included", () => {
  const legacy = {
    status: "forming",
    stats: { interactionCount: 2, nonZeroTasteKeys: 2 },
    layers: { core: { status: "forming", identity: { primaryAestheticId: "softgirl", label: "soft girl", confidence: 0.75 }, signals: { evolutionStatus: "forming" } } },
  };
  const tracker = buildTrackerDisplay(legacy);
  const shared = buildTrackerDisplay(trackerCardSnapshot(legacy));
  assert.equal(tracker.state, "forming");
  assert.equal(shared.readiness.fraction, tracker.readiness.fraction);
  assert.ok(tracker.readiness.fraction > 0);
  assert.equal(shared.headline, tracker.headline);
});
