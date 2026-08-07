import assert from "node:assert/strict";
import test from "node:test";
import { validateHubActionIntent } from "../../../contracts/adapterContracts.js";
import { CHANNEL_HUB_CONTEXT_SCENES } from "../../../contracts/fixtures/contextScenes.js";
import {
  adaptMaterialContextToPresentation,
  adaptPeopleContextToPresentation,
  parseMaterialContextPayload,
  parsePeopleContextPayload,
  parseReferenceContextPayload,
} from "../contextContract.js";
import {
  CONTEXT_REFRESH_REASON,
  CONTEXT_STATE,
  createChannelHubContextController,
} from "../contextController.js";
import {
  CHANNEL_HUB_ACCESS_APPROVAL_CONTROL,
  adaptSetupControl,
  mapContextIntentToOwner,
} from "../contextControlAdapter.js";

const scopeA = {
  ...CHANNEL_HUB_CONTEXT_SCENES.verses[0],
  actorUserId: 11,
};
const scopeB = {
  ...CHANNEL_HUB_CONTEXT_SCENES.verses[1],
  actorUserId: 12,
};

function copy(value) {
  return structuredClone(value);
}

function fixtureTransport(calls) {
  return async ({ pane, verseId, cursor, ...input }) => {
    calls.push({ pane, verseId, cursor, ...input });
    const pages = pane === "people"
      ? CHANNEL_HUB_CONTEXT_SCENES.peoplePages[verseId]
      : pane === "material"
        ? CHANNEL_HUB_CONTEXT_SCENES.materialPages[verseId]
        : CHANNEL_HUB_CONTEXT_SCENES.referencePages[verseId];
    return copy(cursor == null ? pages[0] : pages[1]);
  };
}

test("test-only scenes hold two Verses and 200/100/100 production-shaped rows", () => {
  assert.equal(CHANNEL_HUB_CONTEXT_SCENES.verses.length, 2);
  const people = Object.values(CHANNEL_HUB_CONTEXT_SCENES.peoplePages)
    .flatMap((pages) => pages.flatMap((page) => page.members));
  assert.equal(people.length, 200);
  assert.equal(CHANNEL_HUB_CONTEXT_SCENES.materialPages[41].flatMap((page) => page.resources).length, 100);
  assert.equal(CHANNEL_HUB_CONTEXT_SCENES.referencePages[41].flatMap((page) => page.references).length, 100);
  assert.deepEqual(
    CHANNEL_HUB_CONTEXT_SCENES.presentationCases.people.deduplicatedPresenceEvidence
      .projectedActiveSubaccountIds,
    [41_001],
  );
  assert.ok(new Set(
    CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0].members.map((member) => member.role),
  ).has("moderator"));
  assert.ok(CHANNEL_HUB_CONTEXT_SCENES.materialPages[41][0].resources.some(
    (resource) => resource.access.fileAccess === "signed_private",
  ));
  assert.ok(CHANNEL_HUB_CONTEXT_SCENES.referencePages[41][0].references.some(
    (reference) => reference.state === "restricted",
  ));
  for (const pane of ["people", "material", "reference"]) {
    assert.deepEqual(
      Object.keys(CHANNEL_HUB_CONTEXT_SCENES.paneStates[pane]).sort(),
      ["denied", "empty", "loading", "stale", "unavailable"].sort(),
    );
  }
});

test("strict projection parsers copy bounded safe data and enforce exact scope", () => {
  const people = parsePeopleContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0],
    scopeA,
  );
  const material = parseMaterialContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.materialPages[41][0],
    scopeA,
  );
  const reference = parseReferenceContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.referencePages[41][0],
    scopeA,
  );
  assert.equal(people.members.length, 50);
  assert.equal(material.resources.length, 50);
  assert.equal(reference.references.length, 50);
  assert.notEqual(people, CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0]);
  assert.doesNotMatch(JSON.stringify(material), /signedUrl|storage_bucket|storage_object|https:/);
  assert.doesNotMatch(JSON.stringify(reference), /author|user_id|subaccount/i);

  const privatePeople = copy(CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0]);
  privatePeople.members[0].email = "private@example.test";
  assert.throws(() => parsePeopleContextPayload(privatePeople, scopeA), /locked frontend contract/);

  const directFile = copy(CHANNEL_HUB_CONTEXT_SCENES.materialPages[41][0]);
  directFile.resources[0].access.signedUrl = "https://private.invalid/file";
  assert.throws(() => parseMaterialContextPayload(directFile, scopeA), /locked frontend contract/);

  const leakedTombstone = copy(CHANNEL_HUB_CONTEXT_SCENES.referencePages[41][0]);
  leakedTombstone.references[0].safeExcerpt = "must not leak";
  assert.throws(() => parseReferenceContextPayload(leakedTombstone, scopeA), /locked frontend contract/);

  assert.throws(
    () => parsePeopleContextPayload(CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0], scopeB),
    /locked frontend contract/,
  );
});

// Avatar descriptors are added HERE rather than to CHANNEL_HUB_CONTEXT_SCENES.
// That fixture is the shared browser-harness page too, and a harness has no
// server to answer the rendition gate — every gate path would 404, every tile
// would take its fallback path, and the R6B remount stress proof would count
// the resulting state updates as render-commit growth that production never
// incurs. The contract is a pure-function boundary, so its fixture belongs to
// its own test.
function peoplePageWithAvatars() {
  const page = copy(CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0]);
  page.members.forEach((member, index) => {
    if (index % 2 !== 0) return;
    member.avatarAvailable = true;
    if (index % 4 === 0) {
      const id = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
      member.avatar = {
        resourceId: id,
        renditionKey: "avatar.sq",
        src: `/verses/41/resources/${id}/renditions/avatar.sq`,
        ...(index % 8 === 0 ? { focalPoint: { x: 0.5, y: 0.25 } } : {}),
      };
      return;
    }
    member.avatar = {
      mediaRef: String(index + 1).padStart(16, "a").slice(-16),
      rendition: "avatar.sq",
      src: `https://media.example.invalid/avatar-${index + 1}.png`,
    };
  });
  return page;
}

test("People avatars admit the authenticated gate and bounded inherited HTTPS media", () => {
  const people = parsePeopleContextPayload(peoplePageWithAvatars(), scopeA);

  // New managed media stays on the authenticated gate. Historical inherited
  // media carries only its one-way mediaRef and a safe HTTPS source.
  const withPicture = people.members.filter((member) => member.avatar);
  assert.ok(withPicture.length > 0, "fixture lost its Resource-backed avatars");
  const managed = withPicture.filter((member) => member.avatar.resourceId);
  const historical = withPicture.filter((member) => member.avatar.mediaRef);
  assert.ok(managed.length > 0 && historical.length > 0);
  for (const member of managed) {
    assert.match(
      member.avatar.src,
      /^\/verses\/41\/resources\/[0-9a-f-]{36}\/renditions\/avatar\.sq$/,
    );
    assert.equal(member.avatar.renditionKey, "avatar.sq");
  }
  for (const member of historical) {
    assert.match(member.avatar.src, /^https:\/\/media\.example\.invalid\//);
    assert.match(member.avatar.mediaRef, /^[0-9a-f]{16}$/);
    assert.equal(member.avatar.rendition, "avatar.sq");
  }

  const missingDescriptor = peoplePageWithAvatars();
  delete missingDescriptor.members[0].avatar;
  assert.equal(parsePeopleContextPayload(missingDescriptor, scopeA).members[0].avatar, undefined);

  // Every hostile source shape is rejected outright rather than sanitised into
  // something renderable — including a traversal that starts inside the gate.
  for (const hostile of [
    "https://evil.example/steal.png",
    "http://evil.example/steal.png",
    "//evil.example/steal.png",
    "data:image/svg+xml;base64,AAAA",
    "javascript:alert(1)",
    "/verses/41/resources/../../../secret/renditions/avatar.sq",
    "/verses/41/resources/00000000-0000-4000-8000-000000000001/renditions/../../secret",
  ]) {
    const spoofed = peoplePageWithAvatars();
    spoofed.members[0].avatar.src = hostile;
    assert.throws(
      () => parsePeopleContextPayload(spoofed, scopeA),
      /locked frontend contract/,
      `hostile avatar source accepted: ${hostile}`,
    );
  }

  const unsafeHistorical = peoplePageWithAvatars();
  unsafeHistorical.members[2].avatar.src = "http://media.example.invalid/insecure.png";
  assert.throws(() => parsePeopleContextPayload(unsafeHistorical, scopeA), /locked frontend contract/);

  // A descriptor that smuggles an extra key loses the whole page rather than
  // the key, so nothing can ride along unnoticed.
  const smuggled = peoplePageWithAvatars();
  smuggled.members[0].avatar.storagePath = "verse-media/41/secret.png";
  assert.throws(() => parsePeopleContextPayload(smuggled, scopeA), /locked frontend contract/);

  // A picture the server did not mark available is dropped: the flag and the
  // descriptor cannot disagree in favour of showing more.
  const contradiction = peoplePageWithAvatars();
  contradiction.members[0].avatarAvailable = false;
  assert.equal(parsePeopleContextPayload(contradiction, scopeA).members[0].avatar, undefined);

  // A non-sanctioned rendition key is not a picture this surface may request.
  const wrongRendition = peoplePageWithAvatars();
  wrongRendition.members[0].avatar.renditionKey = "banner.wide";
  assert.throws(() => parsePeopleContextPayload(wrongRendition, scopeA), /locked frontend contract/);
});

test("People presence expires defensively without changing membership truth", () => {
  const people = parsePeopleContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0],
    scopeA,
  );
  const before = adaptPeopleContextToPresentation(people, Date.parse("2026-07-23T18:00:30.000Z"));
  const after = adaptPeopleContextToPresentation(people, Date.parse("2026-07-23T18:00:46.000Z"));
  assert.equal(before.activeCount, 5);
  assert.equal(after.activeCount, 0);
  assert.equal(after.members.length, 50);
  assert.ok(after.members.every((member) => member.membershipState === "active"));
});

test("controller is lazy, coalesces per pane, paginates opaquely, and strips capability metadata", async () => {
  const calls = [];
  let nowMs = Date.parse("2026-07-23T18:00:01.000Z");
  const controller = createChannelHubContextController({
    transport: fixtureTransport(calls),
    now: () => nowMs,
  });
  controller.bind(scopeA);
  controller.start();
  assert.equal(calls.length, 0);

  const first = controller.open("people");
  const coalesced = controller.open("people");
  assert.equal(await first, await coalesced);
  assert.equal(calls.length, 1);
  assert.equal(controller.getSnapshot().panes.people.state, CONTEXT_STATE.READY);

  await controller.open("people");
  assert.equal(calls.length, 1);
  await controller.append("people");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].cursor, "opaque-people-41-2");
  assert.equal(controller.getSnapshot().panes.people.data.members.length, 100);

  await controller.open("material");
  assert.equal(calls.length, 3);
  const materialPresentation = controller.getSnapshot().panes.material.presentation;
  assert.deepEqual(materialPresentation, adaptMaterialContextToPresentation(
    parseMaterialContextPayload(CHANNEL_HUB_CONTEXT_SCENES.materialPages[41][0], scopeA),
  ));
  assert.doesNotMatch(JSON.stringify(materialPresentation), /access|visibility|signed_private/);

  nowMs += 31_000;
  const refreshA = controller.refresh("material", CONTEXT_REFRESH_REASON.MANUAL);
  const refreshB = controller.refresh("material", CONTEXT_REFRESH_REASON.MANUAL);
  assert.equal(await refreshA, await refreshB);
  assert.equal(calls.filter((entry) => entry.pane === "material").length, 2);
  controller.stop();
});

test("controller publishes one loading and one settled snapshot per fresh open", async () => {
  const calls = [];
  const controller = createChannelHubContextController({ transport: fixtureTransport(calls) });
  controller.bind(scopeA);
  controller.start();
  const snapshots = [];
  const unsubscribe = controller.subscribe((snapshot) => {
    snapshots.push({
      activePane: snapshot.activePane,
      state: snapshot.panes.people.state,
      inFlight: snapshot.panes.people.inFlight,
    });
  });
  snapshots.length = 0;

  await controller.open("people");
  assert.deepEqual(snapshots, [
    { activePane: "people", state: CONTEXT_STATE.LOADING, inFlight: true },
    { activePane: "people", state: CONTEXT_STATE.READY, inFlight: false },
  ]);

  await controller.open("people");
  assert.equal(snapshots.length, 3);
  assert.deepEqual(snapshots[2], {
    activePane: "people",
    state: CONTEXT_STATE.READY,
    inFlight: false,
  });
  assert.equal(calls.length, 1);
  unsubscribe();
  controller.stop();
});

test("scope change aborts old work and stale completion cannot repopulate the new account", async () => {
  let resolveOld;
  const transport = ({ verseId }) => new Promise((resolve) => {
    if (verseId === 41) resolveOld = resolve;
    else resolve(copy(CHANNEL_HUB_CONTEXT_SCENES.peoplePages[42][0]));
  });
  const controller = createChannelHubContextController({ transport });
  controller.bind(scopeA);
  controller.start();
  const old = controller.open("people");
  controller.bind(scopeB);
  resolveOld(copy(CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0]));
  await old;
  assert.equal(controller.getSnapshot().scope.verseId, 42);
  assert.equal(controller.getSnapshot().panes.people.data, null);
  await controller.open("people");
  assert.equal(controller.getSnapshot().panes.people.data.verseId, 42);
  controller.stop();
});

test("offline/reconnect refreshes loaded stale panes only and never opens the lazy Reference pane", async () => {
  const calls = [];
  let nowMs = Date.parse("2026-07-23T18:00:01.000Z");
  const controller = createChannelHubContextController({
    transport: fixtureTransport(calls),
    now: () => nowMs,
  });
  controller.bind(scopeA);
  controller.start();
  await controller.open("people");
  await controller.open("material");

  // A quick reconnect restores the fresh cached presentation without another
  // request. Reference remains unopened/lazy.
  await controller.setOnline(false);
  assert.equal(controller.getSnapshot().panes.people.state, CONTEXT_STATE.OFFLINE);
  await controller.setOnline(true);
  assert.equal(controller.getSnapshot().panes.people.state, CONTEXT_STATE.READY);
  assert.equal(controller.getSnapshot().panes.material.state, CONTEXT_STATE.READY);
  assert.equal(calls.filter((entry) => entry.pane === "people").length, 1);
  assert.equal(calls.filter((entry) => entry.pane === "material").length, 1);
  assert.equal(calls.filter((entry) => entry.pane === "reference").length, 0);

  // Once the loaded caches are stale, one reconnect refreshes each exactly
  // once. The never-opened Reference pane still makes zero requests.
  nowMs += 31_000;
  await controller.setOnline(false);
  await controller.setOnline(true);
  assert.equal(calls.filter((entry) => entry.pane === "people").length, 2);
  assert.equal(calls.filter((entry) => entry.pane === "material").length, 2);
  assert.equal(calls.filter((entry) => entry.pane === "reference").length, 0);
  controller.stop();
});

test("server setup truth yields unresolved tasks through the one Command owner", () => {
  const setup = adaptSetupControl({
    verseId: 41,
    recipeState: CHANNEL_HUB_CONTEXT_SCENES.setup.recipeState,
    manifest: CHANNEL_HUB_CONTEXT_SCENES.setup.manifest,
  });
  assert.equal(setup.visible, true);
  assert.deepEqual(setup.unresolvedTasks.map((task) => task.key), ["pin-rules", "share-resource"]);
  assert.equal(setup.action.intent, "open_command");
  assert.equal(setup.action.dispatch.type, "OPEN_COMMAND_PANEL");
  assert.equal(setup.action.dispatch.payload.initialSection, "setup");

  const member = adaptSetupControl({
    verseId: 41,
    recipeState: { setup_tasks: [] },
    manifest: CHANNEL_HUB_CONTEXT_SCENES.setup.manifest,
  });
  assert.equal(member.visible, false);
  assert.equal(member.truth, "permission_hidden");
  assert.equal(member.action, null);

  const resolved = adaptSetupControl({
    verseId: 41,
    recipeState: CHANNEL_HUB_CONTEXT_SCENES.setup.resolvedRecipeState,
    manifest: CHANNEL_HUB_CONTEXT_SCENES.setup.manifest,
  });
  assert.equal(resolved.visible, false);
  assert.equal(resolved.complete, true);
  assert.deepEqual(resolved.unresolvedTasks, []);
  assert.equal(CHANNEL_HUB_CONTEXT_SCENES.setup.unavailableAction.action, null);
  assert.equal(CHANNEL_HUB_CONTEXT_SCENES.setup.deferredAction.action, null);
});

test("typed context intents map to existing owners and no access-approval control exists", () => {
  const people = parsePeopleContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.peoplePages[41][0],
    scopeA,
  );
  const profile = mapContextIntentToOwner({
    intent: people.members[0].profileIntent,
    people,
  });
  assert.equal(profile.owner, "verse_intent");
  assert.equal(profile.dispatch.type, "OPEN_CHANNEL_HUB_ACCOUNT");
  assert.equal(profile.dispatch.payload.member.subaccount_id, people.members[0].subaccountId);

  const material = parseMaterialContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.materialPages[41][0],
    scopeA,
  );
  const resource = mapContextIntentToOwner({ intent: material.resources[0].openIntent });
  assert.deepEqual(resource, {
    owner: "resource_core",
    operation: "deliberate_open",
    target: {
      verseId: 41,
      resourceId: material.resources[0].resourceId,
    },
  });
  assert.equal(validateHubActionIntent(material.resources[0].openIntent).ok, true);

  const reference = parseReferenceContextPayload(
    CHANNEL_HUB_CONTEXT_SCENES.referencePages[41][0],
    scopeA,
  );
  const pin = mapContextIntentToOwner({ intent: reference.references[1].openIntent });
  assert.equal(pin.dispatch.type, "OPEN_PINNED_PANEL");
  assert.equal(CHANNEL_HUB_ACCESS_APPROVAL_CONTROL, null);
  assert.equal(CHANNEL_HUB_CONTEXT_SCENES.unsupportedAccessApproval, null);
});
