/* eslint-disable react-refresh/only-export-components -- browser-only test harness exports imperative mounts. */
import { createElement } from "react";
import { createRoot } from "react-dom/client";

import axios from "../../../../axios.jsx";
import { VerseContext } from "../../../../verseContext.js";
import AestheticTrackerCard from "../../aestheticTrackerCard.jsx";
import AestheticTrackerOverlay from "../aestheticTrackerOverlay.jsx";

function createSnapshot(label = "Warm Minimal") {
  return {
    status: "ready",
    theme: {
      bg: "#151217",
      border: "#755f78",
      accent: "#d58b91",
    },
    layers: {
      core: {
        status: "ready",
        identity: {
          label,
          primaryAestheticId: "warm_minimal",
          confidence: 0.78,
          blend: [
            { id: "warm_minimal", label, share: 0.72 },
            { id: "soft_vintage", label: "Soft Vintage", share: 0.28 },
          ],
        },
        stats: { interactionCount: 42 },
        signals: { evolutionStatus: "stable", distinctiveness: 0.63 },
      },
      lately: {
        status: "ready",
        identity: {
          label: "Soft Vintage",
          primaryAestheticId: "soft_vintage",
          confidence: 0.67,
          blend: [{ id: "soft_vintage", label: "Soft Vintage", share: 1 }],
        },
        stats: { interactionCount: 18 },
        signals: { evolutionStatus: "evolving" },
      },
      relationship: {
        state: "aligned",
        alignment: 0.72,
      },
    },
    stats: { interactionCount: 42 },
    timelines: {
      core: [
        {
          dayKey: "2026-08-20",
          at: "2026-08-20T10:00:00.000Z",
          status: "ready",
          label,
          confidence: 0.74,
          primaryAestheticId: "warm_minimal",
        },
      ],
      lately: [
        {
          dayKey: "2026-08-26",
          at: "2026-08-26T10:00:00.000Z",
          status: "ready",
          label: "Soft Vintage",
          confidence: 0.67,
          interactionCount: 18,
          primaryAestheticId: "soft_vintage",
        },
      ],
    },
  };
}

function createTracker(label = "Warm Minimal") {
  const snapshot = createSnapshot(label);
  return {
    snapshot,
    summary: {
      status: "ready",
      layers: snapshot.layers,
      quickSignal: {
        confidence: 0.78,
        latelyConfidence: 0.67,
        distinctiveness: 0.63,
        evolutionStatus: "stable",
        relationshipState: "aligned",
      },
      widget: {
        headline: `Core: ${label}`,
        subline: "Your saved tracker snapshot.",
        eventType: "core_update",
        priority: "core",
      },
    },
    details: {
      sectionAvailability: {
        yourAesthetic: { available: true },
        evolution: {
          available: false,
          lockedReason: "Timeline unlocks once your core aesthetic is ready.",
        },
        people: { available: true },
        recommendations: { available: true },
      },
      sections: {
        yourAesthetic: {
          core: {
            confidence: 0.78,
            distinctiveness: 0.63,
            stabilityStatus: "stable",
            insightCards: [
              "Your warm palette has stayed consistent.",
              "Soft vintage details are becoming more important.",
            ],
            representativeImages: [],
          },
          lately: {
            confidence: 0.67,
            evolutionStatus: "evolving",
            insight: "Recent saves are leaning toward softer vintage details.",
            recentPosts: [],
          },
        },
        evolution: {
          coreTimeline: snapshot.timelines.core,
          latelyTimeline: snapshot.timelines.lately,
        },
        people: {
          core: { matches: [] },
          lately: { matches: [] },
        },
        recommendations: {
          core: { boards: [], boardGroups: [], posts: [], creators: [] },
          lately: { boards: [], boardGroups: [], posts: [], creators: [] },
        },
      },
    },
  };
}

function responseFor(entry = {}) {
  if (entry.kind === "error") throw new Error("Tracker fixture failure");
  if (entry.kind === "empty") return { data: { tracker: null, stale: false } };
  return {
    data: {
      tracker: createTracker(entry.label || "Warm Minimal"),
      stale: Boolean(entry.stale),
    },
  };
}

function installTrackerTransport(initialResponses = []) {
  const originalGet = axios.get;
  const queue = initialResponses.map((entry) => ({ ...entry }));
  const intents = [];

  axios.get = async () => {
    const entry = queue.length ? queue.shift() : { kind: "success" };
    if (entry.delay) {
      await new Promise((resolve) => window.setTimeout(resolve, entry.delay));
    }
    return responseFor(entry);
  };

  const controller = {
    enqueue(entry) {
      queue.push({ ...entry });
    },
    recordIntent(intent) {
      intents.push(intent);
    },
    intents,
    restore() {
      axios.get = originalGet;
    },
  };
  window.__aestheticTrackerHarness = controller;
  return controller;
}

function contextValue({ cached = false } = {}) {
  return {
    emitIntent: (intent) => window.__aestheticTrackerHarness?.recordIntent(intent),
    userSubAccount: {
      id: 42,
      versetype: "aesthetics",
      profiledata: { name: "Ada", username: "ada" },
      acc_settings: cached ? { aesthetic_tracker: createSnapshot() } : {},
    },
    verseSettings: { tracker: { autoRefresh: false } },
    verseName: "aesthetics",
    verseId: 501,
    isAestheticTablet: false,
  };
}

function TrackerOverlayHarness() {
  return createElement(
    "div",
    { role: "dialog", "aria-modal": "true", className: "tracker-test-dialog" },
    createElement(
      "div",
      { className: "v-overlay-panel", tabIndex: -1 },
      createElement(AestheticTrackerOverlay, { verseType: "aesthetics" })
    )
  );
}

export function mountAestheticTrackerOverlayHarness(element, options = {}) {
  const controller = installTrackerTransport(options.responses || []);
  const root = createRoot(element);
  root.render(
    createElement(
      VerseContext.Provider,
      { value: contextValue({ cached: Boolean(options.cached) }) },
      createElement(TrackerOverlayHarness)
    )
  );
  return () => {
    root.unmount();
    controller.restore();
    delete window.__aestheticTrackerHarness;
  };
}

export function mountAestheticTrackerCardHarness(element, options = {}) {
  const controller = installTrackerTransport(options.responses || []);
  const root = createRoot(element);
  root.render(
    createElement(
      VerseContext.Provider,
      { value: contextValue({ cached: Boolean(options.cached) }) },
      createElement(AestheticTrackerCard, { variant: options.variant || "profile" })
    )
  );
  return () => {
    root.unmount();
    controller.restore();
    delete window.__aestheticTrackerHarness;
  };
}
