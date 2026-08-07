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
  // `avatar` is no longer a banned token — the row now legitimately carries a
  // safe avatar descriptor, and the assertion below proves its exact shape
  // rather than asserting the word is missing. Every ban that names an actual
  // private value is unchanged. This shared no-avatar fixture should not grow
  // an unrelated URL; inherited HTTPS coverage lives in the explicit case
  // below where its descriptor shape is asserted exactly.
  for (const banned of ["http", "@", "url", "email", "expiresat"]) {
    assert.ok(!blob.includes(banned), `people row leaked "${banned}"`);
  }
});
// Avatar coverage builds its own pane rather than adding descriptors to the
// shared browser fixture — see the note in contextSystems.contract.mjs.
const GATE_ID = "00000000-0000-4000-8000-00000000a001";
function paneWithAvatar(avatar) {
  const pane = paneFor("people");
  const row = pane.data.members[0];
  row.avatarAvailable = true;
  if (avatar === null) delete row.avatar;
  else row.avatar = avatar;
  return { pane, subaccountId: row.subaccountId };
}
const safeAvatar = () => ({
  resourceId: GATE_ID,
  renditionKey: "avatar.sq",
  src: `/verses/41/resources/${GATE_ID}/renditions/avatar.sq`,
  focalPoint: { x: 0.5, y: 0.25 },
});
const safeHistoricalAvatar = () => ({
  mediaRef: "abcd1234abcd1234",
  rendition: "avatar.sq",
  src: "https://media.example.invalid/avatar.png",
});
const memberIn = (pane, subaccountId) =>
  derivePeopleView(pane).members.find((member) => member.subaccountId === subaccountId);

check("people avatar is the safe gate descriptor and nothing more", () => {
  const { pane, subaccountId } = paneWithAvatar(safeAvatar());
  const member = memberIn(pane, subaccountId);
  assert.deepEqual(
    Object.keys(member.avatar).sort(),
    ["focalPoint", "renditionKey", "resourceId", "src"],
    "avatar descriptor carries an unexpected key",
  );
  assert.match(
    member.avatar.src,
    /^\/verses\/\d+\/resources\/[0-9a-f-]{36}\/renditions\/avatar\.sq$/,
  );
});
check("an inherited HTTPS avatar remains visible through its bounded descriptor", () => {
  const { pane, subaccountId } = paneWithAvatar(safeHistoricalAvatar());
  const member = memberIn(pane, subaccountId);
  assert.deepEqual(Object.keys(member.avatar).sort(), ["mediaRef", "rendition", "src"]);
  assert.equal(member.avatar.src, "https://media.example.invalid/avatar.png");
});
check("an extra key upstream is rebuilt away, not forwarded", () => {
  const { pane, subaccountId } = paneWithAvatar({ ...safeAvatar(), storagePath: "bucket/secret.png" });
  const member = memberIn(pane, subaccountId);
  assert.equal(member.avatar.storagePath, undefined);
  assert.doesNotMatch(JSON.stringify(member), /storagePath|bucket/i);
});
check("availability WITHOUT a descriptor never yields a picture", () => {
  // The historical-media member: the server says they have an avatar and the
  // roster still refuses to name a location for it.
  const { pane, subaccountId } = paneWithAvatar(null);
  assert.equal(memberIn(pane, subaccountId).avatar, null);
});
check("a descriptor WITHOUT the availability flag is dropped", () => {
  const { pane, subaccountId } = paneWithAvatar(safeAvatar());
  pane.data.members[0].avatarAvailable = false;
  assert.equal(memberIn(pane, subaccountId).avatar, null);
});
check("a spoofed avatar source is dropped, not rendered", () => {
  for (const hostile of [
    "https://evil.example/steal.png",
    "//evil.example/steal.png",
    "data:image/svg+xml;base64,AAAA",
    "javascript:alert(1)",
    "/verses/41/resources/../../secret",
    "",
  ]) {
    const { pane, subaccountId } = paneWithAvatar({ ...safeAvatar(), src: hostile });
    assert.equal(memberIn(pane, subaccountId).avatar, null, `hostile source survived: ${hostile}`);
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
