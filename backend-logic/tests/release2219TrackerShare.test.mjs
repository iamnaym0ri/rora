/**
 * Release 2.2.19 (owner items 7 and 8): "sending the aesthetic shows its still forming in dm chat when it says its
 * stable in the actual tracker so also look into that and have them completely in sync".
 *   - the server's trackerCardSnapshot (verseArch/shared/trackerShareCard.js) equals the app's, on one fixture set;
 *   - both share readers take the snapshot the tracker serves (the row, its public projection), the frozen legacy copy
 *     only without a row;
 *   - a person shares only their own persona's tracker; every tracker share says "Sent their current aesthetic status".
 * REAL: trackerShareCard.js, the app's aestheticTrackerDisplay.js, trackerShareSnapshot.js. Run:
 *   npx vitest run tests/release2219TrackerShare.test.mjs
 */
import fs from "node:fs";
import { describe, expect, test } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const server = await import("../verseArch/shared/trackerShareCard.js");
const app = await import("../../rora-frontend/src/verses/aestheticTrackerDisplay.js");
const { servedTrackerSnapshot } = await import("../verseArch/services/trackerShareSnapshot.js");
const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

const formed = {
  revision: 1857, status: "ready", engineRevision: "2026-11-14.lately-post-vote.r5",
  widget: { mayDisplayIdentity: true, headline: "Scene Queen" },
  metrics: { core: { displayed: 82, confidence: 0.6 } },
  theme: { accent: "#ff3fa4" },
  tasteVec: { scene: 0.4 }, latelyTasteVec: { goth: 0.5 },
  layers: {
    core: {
      status: "ready",
      identity: { primaryAestheticId: "scene", label: "scene queen", confidence: 0.62, blend: [{ id: "scene", label: "Scene", share: 0.5 }, { id: "emo", label: "Emo" }, { id: "goth", label: "Goth" }] },
      signals: { evolutionStatus: "stable", driftTargetLabel: null },
      readiness: { reason: null, progress: 1, interactions: { have: 300, need: 150 }, confidence: { have: 0.62, need: 0.34 }, activeHours: { have: 20, need: 8 }, activeDays: { have: 9, need: 3 } },
      stats: { interactionCount: 300, nonZeroTasteKeys: 9 },
      longTerm: { weight: 12, events: 300 },
    },
    relationship: { driftTargetLabel: null },
  },
};
const forming = { status: "forming", layers: { core: { status: "forming", identity: { primaryAestheticId: "boho", label: "Boho", confidence: 0.21 }, signals: { evolutionStatus: "forming" },
  readiness: { reason: "low_confidence", interactions: { have: 2025, need: 150 }, confidence: { have: 0.2179, need: 0.34 } } } } };
const legacy = { status: "forming", identity: { primaryAestheticId: "y2k", label: "Y2K", confidence: 0.1 }, stats: { interactionCount: 40, nonZeroTasteKeys: 5 }, signals: { evolutionStatus: "evolving" } };

describe("the card subset: server equals app", () => {
  test.each([["formed", formed], ["forming", forming], ["an older snapshot (top-level counts, no metrics)", legacy], ["none", null]])("%s", (_name, snapshot) => {
    expect(server.trackerCardSnapshot(snapshot)).toEqual(app.trackerCardSnapshot(snapshot));
  });
  test("it carries no taste vector or long-term state, and renders as the tracker renders", () => {
    const card = server.trackerCardSnapshot(formed);
    expect(JSON.stringify(card)).not.toMatch(/tasteVec|latelyTasteVec|longTerm/);
    expect(app.sharedTrackerDisplay({ trackerCard: card }).label).toBe(app.buildTrackerDisplay(formed).label);
  });
  test("the share words are the app's", () => {
    expect(server.TRACKER_SHARE_MESSAGE).toBe(app.TRACKER_SHARE_MESSAGE);
    expect(server.TRACKER_SHARE_MESSAGE).toBe("Sent their current aesthetic status");
  });
  test("the 2.2.18 fields come from the same snapshot", () => {
    expect(server.trackerShareLegacyFields(formed)).toEqual({ trackerLabel: "scene queen", trackerStatus: "stable", accent: "#ff3fa4" });
    expect(server.trackerShareLegacyFields(null)).toEqual({ trackerLabel: null, trackerStatus: "forming", accent: null });
  });
});

describe("the snapshot a share reads", () => {
  test("the row, through the public projection (revision attached, the long-term sum never)", async () => {
    const row = { revision: 7, payload: { ...formed, layers: { ...formed.layers, core: { ...formed.layers.core, longTerm: { sum: "AAAA", weight: 1 } } } } };
    const snap = await servedTrackerSnapshot({ subaccountId: 9, verseType: "aesthetics", accSettings: { aesthetic_tracker: legacy } }, { readTrackerSnapshot: async () => row });
    expect(snap.revision).toBe(7);
    expect(snap.status).toBe("ready");
    expect(snap.layers.core.longTerm?.sum).toBeUndefined();
  });
  test("the legacy copy only when there is no row", async () => {
    const snap = await servedTrackerSnapshot({ subaccountId: 9, verseType: "aesthetics", accSettings: { aesthetic_tracker: legacy } }, { readTrackerSnapshot: async () => null });
    expect(snap).toBe(legacy);
    expect(await servedTrackerSnapshot({ subaccountId: 9, accSettings: {} }, { readTrackerSnapshot: async () => null })).toBeNull();
  });
});

describe("wiring (source)", () => {
  const share = src("roraArch/services/feedInteractionService.js");
  test("the DM share: own persona only, the served snapshot, the card, the fixed words (body and notification)", () => {
    expect(share).toMatch(/\.select\("id, user_id, versetype, profiledata, acc_settings, deactivated_at"\)/);
    expect(share).toMatch(/Number\(trackerData\.user_id\) !== Number\(userId\)[\s\S]{0,120}share_tracker_unavailable/);
    expect(share).toMatch(/await servedTrackerSnapshot\(\{ subaccountId: trackerData\.id/);
    expect(share).toMatch(/trackerCard: trackerCardSnapshot\(trackerSnapshot\)/);
    expect(share).toMatch(/: normalizedContentType === "tracker"[\s\S]{0,200}\? TRACKER_SHARE_MESSAGE/);
    expect(share).toMatch(/contentPreview: normalizedContentType === "tracker" \? TRACKER_SHARE_MESSAGE/);
    expect(share).not.toMatch(/acc_settings\?\.aesthetic_tracker \|\| trackerData\.acc_settings/);
  });
  test("the public share page reads the served snapshot", () => {
    const model = src("shareArch/shareModel.js");
    expect(model).toMatch(/const snapshot = await servedTrackerSnapshot\(\{ subaccountId: subAcc\.id/);
    expect(model).not.toMatch(/const snapshot = acc\.aesthetic_tracker/);
  });
});
