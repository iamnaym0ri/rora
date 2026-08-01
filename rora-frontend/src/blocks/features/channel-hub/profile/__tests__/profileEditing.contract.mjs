#!/usr/bin/env node
// Channel Hub Profile Overlay — editing, draft and save-lifecycle contract.
//
// PURE. Injected transport, no React, no DOM, no network.
//
// The load-bearing claim this file exists to prove:
//   NO save failure, conflict, offline transition, validation block, resource
//   failure, or authority loss may EVER erase the local draft.
//
// It also proves the request ledger for editing (entering edit = 0 requests,
// one authoritative write per confirmed attempt, a retry reuses its key) and
// the dirty/validation semantics.

import assert from "node:assert/strict";

import { createProfileController, PROFILE_STATE } from "../profileController.js";
import { PROFILE_FAILURE } from "../profileTransport.js";
import { EDITABLE_FIELD } from "../profileContract.js";
import {
  EDIT_GROUP,
  previewView,
  summarizeDraft,
  toPatchPayload,
  validateField,
} from "../profileDraft.js";

let pass = 0;
let fail = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    fail += 1;
    failures.push(name);
    console.error(`  ✗ ${name}\n      ${error?.stack || error}`);
  }
}

const SELF_FIELDS = [
  EDITABLE_FIELD.DISPLAY_NAME,
  EDITABLE_FIELD.AVATAR,
  EDITABLE_FIELD.BANNER,
  EDITABLE_FIELD.BIO,
  EDITABLE_FIELD.MUSIC,
  EDITABLE_FIELD.CANVAS,
];

function payload({ revision = 1, editableFields = SELF_FIELDS, bio = "Original bio." } = {}) {
  return {
    kind: "channel_hub.member_profile",
    version: 1,
    verseId: 41,
    subaccountId: 7001,
    identity: { displayName: "Rhea", avatarAvailability: "absent", bannerAvailability: "absent" },
    content: { bio },
    membership: { membershipState: "active" },
    appearance: { appearanceSource: "recipe_default" },
    viewer: {
      relationship: "self",
      editableFields,
      availableActions: [{ id: "profile.edit", label: "Edit profile", severity: "primary" }],
    },
    freshness: { generatedAt: "2026-07-30T00:00:00.000Z", profileRevision: revision },
  };
}

function harness({ saveResponder } = {}) {
  const reads = [];
  const saves = [];
  const transport = {
    async readProfile(args) {
      reads.push(args);
      return { ok: true, payload: payload() };
    },
    async saveProfile(args) {
      saves.push(args);
      return saveResponder ? saveResponder(args, saves.length) : { ok: true, payload: { ok: true, revision: 2, profile: payload({ revision: 2, bio: args.patch["content.bio"] ?? "Original bio." }) } };
    },
  };
  return { reads, saves, controller: createProfileController({ transport }) };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

async function opened(options) {
  const h = harness(options);
  h.controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  return h;
}

console.log("\nprofileDraft — pure draft semantics");

await test("a value equal to the baseline leaves the draft clean", () => {
  const view = { content: { bio: "Original bio." }, identity: {}, appearance: {}, viewer: { editableFields: SELF_FIELDS } };
  const summary = summarizeDraft({ view, draft: { [EDITABLE_FIELD.BIO]: "Original bio." } });
  assert.equal(summary.isDirty, false, "typing and undoing must leave nothing dirty");
  assert.deepEqual(summary.dirtyFields, []);
});

await test("dirty fields map to their inspector groups", () => {
  const view = { content: { bio: "a" }, identity: { displayName: "X" }, appearance: {}, viewer: { editableFields: SELF_FIELDS } };
  const summary = summarizeDraft({
    view,
    draft: { [EDITABLE_FIELD.BIO]: "b", [EDITABLE_FIELD.DISPLAY_NAME]: "Y" },
  });
  assert.equal(summary.dirtyFields.length, 2);
  assert.ok(summary.dirtyGroups.includes(EDIT_GROUP.ABOUT));
  assert.ok(summary.dirtyGroups.includes(EDIT_GROUP.IDENTITY));
});

await test("a field the server no longer grants is never submittable", () => {
  const view = { content: { bio: "a" }, identity: {}, appearance: {}, viewer: { editableFields: [] } };
  const summary = summarizeDraft({ view, draft: { [EDITABLE_FIELD.BIO]: "b" } });
  assert.equal(summary.isDirty, false);
  assert.deepEqual(toPatchPayload({ view, draft: { [EDITABLE_FIELD.BIO]: "b" } }), {});
});

await test("client validation mirrors the server bounds", () => {
  assert.ok(validateField(EDITABLE_FIELD.DISPLAY_NAME, "   "));
  assert.ok(validateField(EDITABLE_FIELD.DISPLAY_NAME, "x".repeat(81)));
  assert.equal(validateField(EDITABLE_FIELD.DISPLAY_NAME, "Rhea"), null);
  assert.ok(validateField(EDITABLE_FIELD.BIO, "x".repeat(401)));
  assert.ok(validateField(EDITABLE_FIELD.MUSIC, { note: "listen at https://x.com" }));
  assert.ok(validateField(EDITABLE_FIELD.MUSIC, { favoriteArtists: ["a", "b", "c", "d", "e", "f"] }));
  assert.equal(validateField(EDITABLE_FIELD.MUSIC, { note: "quiet records", favoriteArtists: ["Grouper"] }), null);
});

await test("the patch normalizes music exactly as the server will", () => {
  const view = { content: { music: null, bio: "" }, identity: {}, appearance: {}, viewer: { editableFields: SELF_FIELDS } };
  const patch = toPatchPayload({
    view,
    draft: {
      [EDITABLE_FIELD.MUSIC]: {
        note: "  Mostly   ambient ",
        favoriteArtists: ["Grouper", " grouper ", "", "Tim  Hecker"],
        favoriteGenres: [],
      },
    },
  });
  assert.deepEqual(patch[EDITABLE_FIELD.MUSIC], {
    note: "Mostly ambient",
    favoriteArtists: ["Grouper", "Tim Hecker"],
  });
});

await test("picture patches keep Resource identity and strip display-only src", () => {
  const view = {
    identity: { displayName: "Rhea", avatarAvailability: "absent", bannerAvailability: "absent" },
    content: {},
    membership: {},
    appearance: { appearanceSource: "recipe_default" },
    viewer: { editableFields: SELF_FIELDS },
  };
  const patch = toPatchPayload({
    view,
    draft: {
      [EDITABLE_FIELD.AVATAR]: {
        availability: "available",
        resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        renditionKey: "avatar.sq",
        src: "/verses/41/resources/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/renditions/avatar.sq",
      },
    },
  });
  assert.deepEqual(patch[EDITABLE_FIELD.AVATAR], {
    availability: "available",
    resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    renditionKey: "avatar.sq",
  });
  assert.ok(!JSON.stringify(patch).includes("src"));
});

await test("the preview renders the draft as another member would see it", () => {
  const view = {
    identity: { displayName: "Rhea", avatarAvailability: "absent", bannerAvailability: "absent" },
    content: { bio: "Old." },
    membership: {},
    appearance: { appearanceSource: "recipe_default" },
    viewer: { editableFields: SELF_FIELDS },
  };
  const preview = previewView({ view, draft: { [EDITABLE_FIELD.BIO]: "New." } });
  assert.equal(preview.content.bio, "New.");
  assert.equal(preview.identity.displayName, "Rhea");
});

console.log("\nprofileController — entering and leaving edit");

await test("entering edit costs ZERO requests", async () => {
  const { controller, reads } = await opened();
  assert.equal(reads.length, 1);
  assert.equal(controller.enterEdit(), true);
  await tick();
  assert.equal(reads.length, 1, "no second 'editable profile' fetch may occur");
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.READY_EDIT_CLEAN);
});

await test("a viewer the server did not grant editing cannot enter edit mode", async () => {
  const h = harness();
  h.controller.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  // Re-open against a projection with no granted fields.
  const readOnly = createProfileController({
    transport: {
      async readProfile() { return { ok: true, payload: payload({ editableFields: [] }) }; },
      async saveProfile() { throw new Error("must not be called"); },
    },
  });
  readOnly.open({ verseId: 41, subaccountId: 7001 });
  await tick();
  assert.equal(readOnly.enterEdit(), false);
  assert.equal(readOnly.getSnapshot().state, PROFILE_STATE.READY_VIEW);
});

await test("dirty tracking flips clean → dirty → clean", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.READY_EDIT_DIRTY);
  assert.equal(controller.getSnapshot().isDirty, true);
  controller.setField(EDITABLE_FIELD.BIO, "Original bio.");
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.READY_EDIT_CLEAN);
  assert.equal(controller.getSnapshot().isDirty, false);
});

await test("an invalid field blocks the save and names itself", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "x".repeat(401));
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.VALIDATING);
  assert.equal(snapshot.canSave, false, "save must be disabled while any error stands");
  assert.ok(snapshot.fieldErrors[EDITABLE_FIELD.BIO]);
});

await test("resetAll drops every override and returns to clean", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "a");
  controller.setField(EDITABLE_FIELD.DISPLAY_NAME, "b");
  controller.resetAll();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.isDirty, false);
  assert.deepEqual(snapshot.dirtyFields, []);
  assert.equal(snapshot.state, PROFILE_STATE.READY_EDIT_CLEAN);
});

await test("resetField drops one override only", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "a");
  controller.setField(EDITABLE_FIELD.DISPLAY_NAME, "b");
  controller.resetField(EDITABLE_FIELD.BIO);
  assert.deepEqual(controller.getSnapshot().dirtyFields, [EDITABLE_FIELD.DISPLAY_NAME]);
});

console.log("\nprofileController — the save ledger");

await test("a confirmed save issues exactly ONE authoritative write", async () => {
  const { controller, saves } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  await controller.save();
  assert.equal(saves.length, 1);
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.SAVE_ACCEPTED);
});

await test("the patch carries only fields that actually changed", async () => {
  const { controller, saves } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  controller.setField(EDITABLE_FIELD.DISPLAY_NAME, "Rhea"); // equals baseline
  await controller.save();
  assert.deepEqual(Object.keys(saves[0].patch), [EDITABLE_FIELD.BIO]);
});

await test("the save carries the loaded revision and a well-formed idempotency key", async () => {
  const { controller, saves } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  await controller.save();
  assert.equal(saves[0].expectedRevision, 1);
  assert.match(saves[0].idempotencyKey, /^[A-Za-z0-9_-]{8,64}$/);
});

await test("a duplicate submit while pending is IGNORED, not queued", async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { controller, saves } = await opened({
    saveResponder: async () => { await gate; return { ok: true, payload: { ok: true, revision: 2, profile: payload({ revision: 2 }) } }; },
  });
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  const first = controller.save();
  await tick();
  await controller.save();
  await controller.save();
  assert.equal(saves.length, 1, "only one write may be in flight");
  release();
  await first;
});

await test("an accepted save clears the draft and refreshes from the response", async () => {
  const { controller, reads } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Saved bio.");
  await controller.save();
  const snapshot = controller.getSnapshot();
  assert.deepEqual(snapshot.dirtyFields, []);
  assert.equal(snapshot.view.content.bio, "Saved bio.");
  assert.equal(reads.length, 1, "an accepted save must NOT trigger a second profile read");
});

await test("a replayed save is reported as already saved", async () => {
  const { controller } = await opened({
    saveResponder: () => ({ ok: true, payload: { ok: true, replayed: true, revision: 1, profile: payload() } }),
  });
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  await controller.save();
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.SAVE_REPLAYED);
});

await test("a retry REUSES the attempt's idempotency key", async () => {
  let attempt = 0;
  const { controller, saves } = await opened({
    saveResponder: () => {
      attempt += 1;
      return attempt === 1
        ? { ok: false, failure: PROFILE_FAILURE.FAILED, status: 500 }
        : { ok: true, payload: { ok: true, revision: 2, profile: payload({ revision: 2 }) } };
    },
  });
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "Changed.");
  await controller.save();
  assert.equal(controller.getSnapshot().state, PROFILE_STATE.SAVE_FAILED);
  await controller.save({ retry: true });
  assert.equal(saves.length, 2);
  assert.equal(saves[0].idempotencyKey, saves[1].idempotencyKey,
    "a retry must reuse its key so a replay returns the same revision");
});

await test("a NEW attempt after an accepted save mints a fresh key", async () => {
  const { controller, saves } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "one");
  await controller.save();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "two");
  await controller.save();
  assert.equal(saves.length, 2);
  assert.notEqual(saves[0].idempotencyKey, saves[1].idempotencyKey);
});

console.log("\nprofileController — NO draft loss on any non-success path");

const DRAFT_PRESERVING = [
  ["a failed save", { ok: false, failure: PROFILE_FAILURE.FAILED, status: 500 }, PROFILE_STATE.SAVE_FAILED],
  ["a revision conflict", { ok: false, failure: PROFILE_FAILURE.CONFLICT, status: 409, currentRevision: 9 }, PROFILE_STATE.SAVE_CONFLICT],
  ["going offline", { ok: false, failure: PROFILE_FAILURE.OFFLINE, status: null }, PROFILE_STATE.OFFLINE_WITH_DRAFT],
  ["losing authority", { ok: false, failure: PROFILE_FAILURE.DENIED, status: 403 }, PROFILE_STATE.AUTHORITY_LOST],
  ["a rejected field", { ok: false, failure: PROFILE_FAILURE.INVALID, status: 400, validation: { field: "content.bio", message: "Too long." } }, PROFILE_STATE.SAVE_FAILED],
];

for (const [label, response, expectedState] of DRAFT_PRESERVING) {
  await test(`${label} PRESERVES the draft verbatim`, async () => {
    const { controller } = await opened({ saveResponder: () => response });
    controller.enterEdit();
    controller.setField(EDITABLE_FIELD.BIO, "Precious unsaved words.");
    controller.setField(EDITABLE_FIELD.DISPLAY_NAME, "Renamed");
    await controller.save();

    const snapshot = controller.getSnapshot();
    assert.equal(snapshot.state, expectedState);
    assert.equal(snapshot.draft[EDITABLE_FIELD.BIO], "Precious unsaved words.",
      "the biography draft must survive");
    assert.equal(snapshot.draft[EDITABLE_FIELD.DISPLAY_NAME], "Renamed",
      "the name draft must survive");
    assert.equal(snapshot.dirtyFields.length, 2);
  });
}

await test("offline and authority-loss both make save impossible while keeping the draft", async () => {
  for (const [failure, state] of [[PROFILE_FAILURE.OFFLINE, PROFILE_STATE.OFFLINE_WITH_DRAFT], [PROFILE_FAILURE.DENIED, PROFILE_STATE.AUTHORITY_LOST]]) {
    const { controller } = await opened({ saveResponder: () => ({ ok: false, failure, status: null }) });
    controller.enterEdit();
    controller.setField(EDITABLE_FIELD.BIO, "kept");
    await controller.save();
    const snapshot = controller.getSnapshot();
    assert.equal(snapshot.state, state);
    assert.equal(snapshot.canSave, false, `${state} must disable save`);
    assert.equal(snapshot.draft[EDITABLE_FIELD.BIO], "kept");
  }
});

await test("keepEditing after a conflict returns to editing with the draft intact", async () => {
  const { controller } = await opened({
    saveResponder: () => ({ ok: false, failure: PROFILE_FAILURE.CONFLICT, status: 409, currentRevision: 9 }),
  });
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "mine");
  await controller.save();
  assert.equal(controller.getSnapshot().conflictRevision, 9);
  controller.keepEditing();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.READY_EDIT_DIRTY);
  assert.equal(snapshot.draft[EDITABLE_FIELD.BIO], "mine");
});

await test("reloading after a conflict takes the newer truth and returns to the editor", async () => {
  const { controller, reads } = await opened({
    saveResponder: () => ({ ok: false, failure: PROFILE_FAILURE.CONFLICT, status: 409, currentRevision: 9 }),
  });
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "mine");
  await controller.save();
  controller.reloadAfterConflict();
  await tick();
  const snapshot = controller.getSnapshot();
  assert.equal(reads.length, 2, "reload refetches exactly once");
  assert.equal(snapshot.isDirty, false, "reload takes the server's version");
  assert.equal(snapshot.state, PROFILE_STATE.READY_EDIT_CLEAN, "and leaves the member in the editor");
});

await test("a reconnect refresh under an open editor keeps the draft", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "still here");
  controller.refresh();
  await tick();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.draft[EDITABLE_FIELD.BIO], "still here");
  assert.equal(snapshot.state, PROFILE_STATE.READY_EDIT_DIRTY, "and does not eject the member");
});

await test("authority lost mid-session makes controls inert but keeps the draft visible", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "copyable");
  controller.markAuthorityLost();
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.state, PROFILE_STATE.AUTHORITY_LOST);
  assert.equal(snapshot.canSave, false);
  assert.equal(snapshot.draft[EDITABLE_FIELD.BIO], "copyable");
});

await test("a save is refused outright once the server stops granting the field", async () => {
  const { controller, saves } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "x");
  // Authority disappears between the edit and the submit.
  controller.markAuthorityLost();
  await controller.save();
  assert.equal(saves.length, 0, "no write may be attempted after authority is lost");
});

console.log("\nprofileController — cross-target discipline with a live draft");

await test("changing target clears the draft (the caller confirms the discard)", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "member one's words");
  controller.open({ verseId: 41, subaccountId: 7002 });
  const snapshot = controller.getSnapshot();
  assert.deepEqual(snapshot.draft, {}, "a previous member's edits may never carry over");
  assert.equal(snapshot.view, null);
});

await test("closing clears the draft entirely", async () => {
  const { controller } = await opened();
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "gone");
  controller.close();
  assert.deepEqual(controller.getSnapshot().draft, {});
});

await test("a late save response for a previous target is discarded", async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { controller, saves } = await opened({
    saveResponder: async () => {
      await gate;
      return { ok: true, payload: { ok: true, revision: 2, profile: payload({ revision: 2, bio: "stale save" }) } };
    },
  });
  controller.enterEdit();
  controller.setField(EDITABLE_FIELD.BIO, "one");
  const pending = controller.save();
  await tick();
  controller.open({ verseId: 41, subaccountId: 7002 });
  await tick();
  release();
  await pending;
  assert.equal(saves.length, 1);
  assert.notEqual(controller.getSnapshot().state, PROFILE_STATE.SAVE_ACCEPTED,
    "a save that outlived its target must not report success against the new one");
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) {
  console.error(`\nFailures:\n  - ${failures.join("\n  - ")}`);
  process.exit(1);
}
