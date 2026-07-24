#!/usr/bin/env node

// Phase 4A-R5B — pure presentation-adapter contract. Proves the R5B adapter maps
// the R5A controller pane snapshot into safe, deterministic view models: visible
// text from `.presentation`, typed intent + safe flags from `.data`, restricted
// references as authorless tombstones, unavailable material inert, honest state
// derivation, and no private field (URL / email / avatar / storage) in any row.

import assert from "node:assert/strict";
import {
  derivePeopleView,
  deriveMaterialView,
  deriveReferenceView,
  contextNoticeForStatus,
  CONTEXT_VIEW_STATUS,
} from "../contextPresentationAdapter.js";
import {
  parseChannelHubContextPayload,
  adaptPeopleContextToPresentation,
  adaptMaterialContextToPresentation,
  adaptReferenceContextToPresentation,
} from "../../runtime/context/contextContract.js";
import { CHANNEL_HUB_CONTEXT_SCENES as S } from "../../contracts/fixtures/contextScenes.js";

const NOW = Date.parse(S.generatedAt);
const EXPECTED = { verseId: 41, roomId: 501, channelId: 601 };

function paneFor(paneKey, page = 0, overrides = {}) {
  const raw = (paneKey === "people" ? S.peoplePages : paneKey === "material" ? S.materialPages : S.referencePages)[41][page];
  const data = parseChannelHubContextPayload(paneKey, raw, EXPECTED);
  const presentation = paneKey === "people"
    ? adaptPeopleContextToPresentation(data, NOW)
    : paneKey === "material" ? adaptMaterialContextToPresentation(data) : adaptReferenceContextToPresentation(data);
  return {
    state: "ready", data, presentation, nextCursor: data.nextCursor || null,
    inFlight: false, loadedAt: 1, generatedAt: data.generatedAt, error: null, lastRefreshReason: "open",
    ...overrides,
  };
}

let passed = 0;
const failures = [];
function check(name, fn) {
  try { fn(); passed += 1; } catch (error) { failures.push(`${name}: ${error.message}`); }
}

// ── People ────────────────────────────────────────────────────────────────
check("people ready projects 50 rows + cursor", () => {
  const view = derivePeopleView(paneFor("people"));
  assert.equal(view.status, CONTEXT_VIEW_STATUS.READY);
  assert.equal(view.hasData, true);
  assert.equal(view.members.length, 50);
  assert.equal(view.membershipCount, 100);
  assert.ok(view.nextCursor);
  assert.equal(view.canAppend, true);
});
check("people self marker + profile availability come from .data", () => {
  const view = derivePeopleView(paneFor("people"));
  const self = view.members.find((m) => m.subaccountId === 41_001);
  assert.equal(self.isSelf, true);
  assert.equal(self.profileAvailable, true);
  assert.equal(self.profileIntent.intent, "open_profile");
  assert.equal(self.profileIntent.target.subaccountId, 41_001);
});
check("people active presence is a distinct, recomputed group", () => {
  const view = derivePeopleView(paneFor("people"));
  // page 0 has active members at index 10,20,30,40,50 → 5 present.
  assert.equal(view.activeMembers.length, 5);
  assert.equal(view.activeCount, 5);
});
check("people row carries no private field", () => {
  const view = derivePeopleView(paneFor("people"));
  const blob = JSON.stringify(view.members).toLowerCase();
  for (const banned of ["http", "@", "avatar", "url", "email", "expiresat"]) {
    assert.ok(!blob.includes(banned), `people row leaked "${banned}"`);
  }
});

// ── Material ──────────────────────────────────────────────────────────────
check("material ready projects rows with typed open intent + placement", () => {
  const view = deriveMaterialView(paneFor("material"));
  assert.equal(view.resources.length, 50);
  assert.equal(view.resources[0].placementScope, "verse");
  assert.equal(view.resources[0].openIntent.intent, "open_resource");
  assert.ok(view.resources[0].openIntent.target.resourceId);
});
check("material row carries no url/bucket/storage/access-internals", () => {
  const view = deriveMaterialView(paneFor("material"));
  const blob = JSON.stringify(view.resources).toLowerCase();
  for (const banned of ["http", "bucket", "storage", "signed", "fileaccess", "policy", "token"]) {
    assert.ok(!blob.includes(banned), `material row leaked "${banned}"`);
  }
});

// ── Reference ─────────────────────────────────────────────────────────────
check("reference restricted rows are authorless tombstones", () => {
  const view = deriveReferenceView(paneFor("reference"));
  const restricted = view.references.find((r) => r.id === 1); // offset 0 → restricted
  assert.equal(restricted.state, "restricted");
  assert.equal(restricted.safeExcerpt, null);
  assert.equal(restricted.openIntent, null);
  const available = view.references.find((r) => r.state === "available");
  assert.ok(available.openIntent, "available reference keeps a typed open intent");
  assert.equal(available.openIntent.intent, "open_reference");
});

// ── State derivation ──────────────────────────────────────────────────────
check("permanent denial clears content and is not retriable", () => {
  const view = derivePeopleView({ state: "denied", data: null, presentation: null, error: { status: 403 }, inFlight: false });
  assert.equal(view.denied, true);
  assert.equal(view.hasData, false);
  assert.equal(view.retriable, false);
});
check("400 contract/scope is permanent (no retry loop)", () => {
  const view = deriveMaterialView({ state: "unavailable", data: null, error: { status: 400 }, inFlight: false });
  assert.equal(view.denied, true);
  assert.equal(view.retriable, false);
});
check("429 rate-limit is transient and retriable", () => {
  const view = derivePeopleView(paneFor("people", 0, { state: "stale", error: { status: 429 } }));
  assert.equal(view.rateLimited, true);
  assert.equal(view.retriable, true);
  assert.equal(view.hasData, true);
});
check("503 unavailable is transient/retriable", () => {
  const view = deriveReferenceView({ state: "unavailable", data: null, error: { status: 503 }, inFlight: false });
  assert.equal(view.retriable, true);
  assert.equal(view.denied, false);
});
check("appending keeps rows, disables re-append, marks progress", () => {
  const view = derivePeopleView(paneFor("people", 0, { inFlight: true, lastRefreshReason: "pagination" }));
  assert.equal(view.appending, true);
  assert.equal(view.canAppend, false);
  assert.equal(view.hasData, true);
});
check("initial loading (no data) shows first-load skeleton posture", () => {
  const view = derivePeopleView({ state: "loading", data: null, presentation: null, inFlight: true, error: null });
  assert.equal(view.initialLoading, true);
  assert.equal(view.hasData, false);
});
check("empty is distinct from loading and unavailable", () => {
  const view = deriveMaterialView({ state: "empty", data: { resources: [] }, presentation: { resources: [] }, inFlight: false, error: null });
  assert.equal(view.status, CONTEXT_VIEW_STATUS.EMPTY);
  assert.equal(view.initialLoading, false);
});
check("notice copy leaks no raw status and matches tone", () => {
  assert.equal(contextNoticeForStatus(403).tone, "denied");
  assert.equal(contextNoticeForStatus(429).tone, "retry");
  assert.equal(contextNoticeForStatus(503).tone, "unavailable");
  assert.equal(contextNoticeForStatus(null).tone, "unavailable");
  for (const status of [400, 401, 403, 404, 409, 429, 503, null]) {
    const notice = contextNoticeForStatus(status);
    assert.ok(!/\b(sql|stack|select |from )\b/i.test(`${notice.title} ${notice.body}`));
  }
});

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) { process.stderr.write(`${failures.join("\n")}\n`); process.exit(1); }
