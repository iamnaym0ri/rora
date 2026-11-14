/**
 * Release 2.2.17 (owner item 14): an Aesthetic-inbox item on a real tracker change, and never on every interaction.
 * REAL: trackerUpdateNotice / sendTrackerUpdateNotice, and verseService's wiring (read from source). EMULATED: the
 * activity store (getActivityByDedupeKey / upsertActivity with the live rollup's semantics).
 *
 * Run: npx vitest run tests/trackerUpdateNotice.test.mjs
 */
import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { sendTrackerUpdateNotice, trackerUpdateDedupeKey, trackerUpdateNotice } from "../verseArch/services/trackerUpdateNotice.js";

const snap = ({ core = "forming", coreId = "dark_academia", label = "Dark Academia", evolution = "stable", lately = null, latelyId = null, drift = null, status } = {}) => ({
  status: status || (core === "ready" ? "ready" : "forming"),
  layers: {
    core: { status: core, identity: { primaryAestheticId: coreId, label }, signals: { evolutionStatus: evolution } },
    lately: lately ? { status: lately, identity: { primaryAestheticId: latelyId, label: latelyId } } : { status: "forming", identity: {} },
    relationship: { driftTargetLabel: drift },
  },
});

describe("which change is news", () => {
  test("core formed", () => {
    expect(trackerUpdateNotice({ previous: snap(), next: snap({ core: "ready" }) })).toMatchObject({
      eventType: "core_formed", aestheticId: "dark_academia", aestheticLabel: "Dark Academia", headline: "Your core aesthetic is now Dark Academia" });
    // A first snapshot that is already ready counts as formed; one still forming is not news.
    expect(trackerUpdateNotice({ previous: null, next: snap({ core: "ready" }) }).eventType).toBe("core_formed");
    expect(trackerUpdateNotice({ previous: null, next: snap() })).toBeNull();
  });
  test("core changed: only between two ready cores (a leader moving while forming is not news)", () => {
    expect(trackerUpdateNotice({ previous: snap({ core: "ready", coreId: "grunge", label: "Grunge" }), next: snap({ core: "ready" }) })).toMatchObject({
      eventType: "core_changed", previousAestheticId: "grunge", previousAestheticLabel: "Grunge", subline: "It moved on from Grunge." });
    expect(trackerUpdateNotice({ previous: snap({ coreId: "grunge" }), next: snap() })).toBeNull();
  });
  test("core evolving, with the drift target", () => {
    expect(trackerUpdateNotice({ previous: snap({ core: "ready" }), next: snap({ core: "ready", evolution: "evolving", drift: "Cottagecore" }) })).toMatchObject({
      eventType: "core_evolving", driftTargetLabel: "Cottagecore", headline: "Your core is evolving toward Cottagecore" });
    expect(trackerUpdateNotice({ previous: snap({ core: "ready", evolution: "evolving" }), next: snap({ core: "ready", evolution: "evolving" }) })).toBeNull();
  });
  test("lately shift (ready core, ready lately, a new aesthetic that isn't the core's)", () => {
    expect(trackerUpdateNotice({ previous: snap({ core: "ready", lately: "ready", latelyId: "y2k" }), next: snap({ core: "ready", lately: "ready", latelyId: "goth" }) })).toMatchObject({
      eventType: "lately_shift", aestheticId: "goth", previousAestheticId: "y2k" });
    expect(trackerUpdateNotice({ previous: snap({ core: "ready", lately: "ready", latelyId: "y2k" }), next: snap({ core: "ready", lately: "ready", latelyId: "dark_academia" }) })).toBeNull();
  });
  test("nothing on an unchanged refresh, a paused tracker, or a core that is not ready", () => {
    expect(trackerUpdateNotice({ previous: snap({ core: "ready" }), next: snap({ core: "ready" }) })).toBeNull();
    expect(trackerUpdateNotice({ previous: snap(), next: snap({ core: "ready", status: "paused" }) })).toBeNull();
    expect(trackerUpdateNotice({ previous: snap({ core: "ready" }), next: snap() })).toBeNull();
  });
  test("text is plain and bounded (the client's 140 / 180)", () => {
    const long = "x".repeat(300);
    const n = trackerUpdateNotice({ previous: snap({ core: "ready", coreId: "a", label: long }), next: snap({ core: "ready", coreId: "b", label: long }) });
    expect(n.headline.length).toBeLessThanOrEqual(140);
    expect(n.subline.length).toBeLessThanOrEqual(180);
  });
});

function store() {
  const rows = new Map(); const writes = [];
  return {
    rows, writes,
    async getActivityByDedupeKey({ verseType, recipientSubAccId, dedupeKey }) { return rows.get(`${verseType}|${recipientSubAccId}|${dedupeKey}`) || null; },
    async upsertActivity(args) { writes.push(args); rows.set(`${args.verseType}|${args.recipientSubAccId}|${args.dedupeKey}`, { ...args, is_read: false }); return args; },
  };
}
describe("sending", () => {
  const NOW = Date.parse("2026-11-13T12:00:00Z");
  test("the item has the client's shape, no actor, and is unread", async () => {
    const model = store();
    expect(await sendTrackerUpdateNotice({ model, subAccId: 77, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), revision: 6, now: NOW })).toBe("sent");
    expect(model.writes).toHaveLength(1);
    expect(model.writes[0]).toMatchObject({ verseType: "aesthetics", recipientSubAccId: 77, actorSubAccId: null,
      activityType: "aesthetic_tracker_update", objectType: "aesthetic_tracker", objectId: "77",
      payload: { kind: "aesthetic_tracker", eventType: "core_formed", aestheticId: "dark_academia", aestheticLabel: "Dark Academia", revision: 6 } });
    expect(model.writes[0].payload.intent).toBeUndefined();
  });
  test("one per persona, event and aesthetic per day: a flap (ready → forming → ready) the same day sends once", async () => {
    const model = store();
    await sendTrackerUpdateNotice({ model, subAccId: 77, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), revision: 6, now: NOW });
    expect(await sendTrackerUpdateNotice({ model, subAccId: 77, verseType: "aesthetics", previous: snap({ core: "ready" }), next: snap(), revision: 7, now: NOW + 60_000 })).toBe("none");
    expect(await sendTrackerUpdateNotice({ model, subAccId: 77, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), revision: 8, now: NOW + 120_000 })).toBe("duplicate");
    expect(model.writes).toHaveLength(1);
    // The next day it is news again; another persona is independent.
    expect(await sendTrackerUpdateNotice({ model, subAccId: 77, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), revision: 9, now: NOW + 86_400_000 })).toBe("sent");
    expect(await sendTrackerUpdateNotice({ model, subAccId: 78, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), revision: 1, now: NOW })).toBe("sent");
  });
  test("lately shifts: at most one per persona per day whatever the aesthetic", () => {
    const n1 = { eventType: "lately_shift", aestheticId: "goth" }, n2 = { eventType: "lately_shift", aestheticId: "y2k" };
    expect(trackerUpdateDedupeKey({ verseType: "aesthetics", subAccId: 5, notice: n1, now: NOW })).toBe(trackerUpdateDedupeKey({ verseType: "aesthetics", subAccId: 5, notice: n2, now: NOW }));
  });
  test("a failing store never fails the tracker", async () => {
    const model = { getActivityByDedupeKey: async () => { throw new Error("db down"); }, upsertActivity: async () => { throw new Error("db down"); } };
    const logged = [];
    expect(await sendTrackerUpdateNotice({ model, subAccId: 77, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), now: NOW, log: (e) => logged.push(e) })).toBe("failed");
    expect(logged).toEqual(["tracker_notice_failed"]);
    expect(await sendTrackerUpdateNotice({ model: {}, subAccId: 77, verseType: "aesthetics", previous: snap(), next: snap({ core: "ready" }), now: NOW })).toBe("failed");
  });
});

describe("wiring in verseService (read from source)", () => {
  const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
  test("sent only after a successful compare-and-swap write, with the replaced snapshot, never when paused", () => {
    const write = src.indexOf("snapshot.revision = written.out_revision;");
    const send = src.indexOf("await sendTrackerUpdateNotice({");
    const superseded = src.indexOf('return { subAcc: resolvedSubAcc, snapshot: winner, source: "superseded" };');
    expect(write).toBeGreaterThan(0);
    expect(send).toBeGreaterThan(write);
    expect(superseded).toBeLessThan(write);
    // 2.2.18a: nor on the first compute on the long-term core (a change of definition, not of taste).
    // 2.2.19: nor on the first compute under a new engine definition (r5 reads Lately from the posts' own labels).
    expect(src.slice(write, send)).toContain("if (!trackingControls.paused && !definitionChange && !engineRevisionChange)");
    expect(src.slice(send, send + 400)).toContain("previous: existingSnapshot, next: snapshot");
  });
  test("the engine's widget event is kept for the notice before the service replaces the widget", () => {
    expect(src.indexOf("engineWidget = snapshot.widget || null;")).toBeLessThan(src.indexOf("snapshot.widget = {\n        // Rendered as-is."));
  });
});
