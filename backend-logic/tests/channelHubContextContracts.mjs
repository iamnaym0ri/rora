import assert from "node:assert/strict";
import test from "node:test";
import {
  CHAT_AUTHORITY_CODES,
  ChannelHubChatAuthorityError,
} from "../verseArch/services/channelHubChatAuthority.js";
import {
  decodeChannelHubContextCursor,
  encodeChannelHubContextCursor,
} from "../verseArch/channelHub/context/contextCursor.js";
import {
  CHANNEL_HUB_CONTEXT_ERROR_CODES,
  ChannelHubContextError,
} from "../verseArch/channelHub/context/contextErrors.js";
import {
  channelHubPeopleContextSchema,
  parseChannelHubContextProjection,
} from "../verseArch/channelHub/context/contextSchemas.js";
import { makeChannelHubContextService } from "../verseArch/channelHub/context/contextService.js";
import {
  makeChannelHubContextController,
  parseChannelHubContextRequest,
} from "../verseArch/channelHub/context/contextController.js";
import { buildChannelHubSetupControl } from "../verseArch/channelHub/context/setupControl.js";
import contextRoutes, {
  CHANNEL_HUB_MATERIAL_CONTEXT_ROUTE,
  CHANNEL_HUB_PEOPLE_CONTEXT_ROUTE,
  CHANNEL_HUB_REFERENCE_CONTEXT_ROUTE,
} from "../verseArch/channelHub/context/contextRoutes.js";
import { getDeclaration } from "../verseArch/configCore/routeCapabilityRegistry.js";

const NOW = new Date("2026-07-23T18:00:00.000Z");
const VERSE_ID = 41;
const OTHER_VERSE_ID = 42;
const ROOM_ID = 501;
const CHANNEL_ID = 601;
const ACTOR_USER_ID = 11;

function uuid(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function counted(rows) {
  return { rows, count: rows.length };
}

function makeProductionShape() {
  const memberships = Array.from({ length: 200 }, (_, offset) => {
    const verseId = offset < 100 ? VERSE_ID : OTHER_VERSE_ID;
    const local = (offset % 100) + 1;
    return {
      id: offset + 1,
      verse_id: verseId,
      user_id: local === 1 ? ACTOR_USER_ID : 1_000 + offset,
      subaccount_id: 10_000 + offset,
      role: local === 1 ? "member" : local === 2 ? "mod" : "member",
      status: local > 96 ? "inactive" : "active",
    };
  });
  const subaccounts = memberships.map((membership) => ({
    id: membership.subaccount_id,
    verse_id: membership.verse_id,
    user_id: membership.user_id,
    profiledata: {
      displayName: `Member ${membership.id}`,
      pfp: membership.id % 2 ? `https://cdn.invalid/${membership.id}.png` : "",
      email: `private-${membership.id}@invalid.test`,
      provider_id: `provider-${membership.id}`,
    },
  }));
  subaccounts[0].profiledata.pfp = {
    resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    renditionKey: "avatar.sq",
  };
  const links = Array.from({ length: 100 }, (_, offset) => ({
    id: uuid(10_000 + offset),
    verse_id: VERSE_ID,
    resource_id: uuid(20_000 + offset),
    scope_type: offset < 50 ? "verse" : "channel",
    scope_id: offset < 50 ? null : String(CHANNEL_ID),
    access_restriction: offset === 55 ? "owner_only" : null,
  }));
  const resources = links.map((link, offset) => ({
    id: link.resource_id,
    verse_id: VERSE_ID,
    resource_type: offset === 50 ? "file" : offset === 51 ? "image" : "link",
    title: `Resource ${offset + 1}`,
    description: `Safe resource summary ${offset + 1}`,
    url: `https://private.invalid/${offset + 1}`,
    storage_bucket: "private-bucket",
    storage_object_key: `private/${offset + 1}`,
    storage_public_url: `https://storage.invalid/${offset + 1}`,
    storage_access_mode: offset === 50 ? "private" : "public",
    mime_type: offset === 50 ? "application/pdf" : null,
    visibility: offset === 55 ? "owner_only" : "members",
    status: offset === 56 ? "archived" : "active",
    moderation_status: offset === 57 ? "removed" : "clean",
  }));
  const pins = Array.from({ length: 100 }, (_, offset) => ({
    id: offset + 1,
    verse_id: VERSE_ID,
    channel_id: CHANNEL_ID,
    message_id: offset === 1 || offset === 2 ? null : uuid(30_000 + offset),
    kind: offset === 1 ? "note" : offset === 2 ? "rule" : "message",
    title: offset === 2 ? "Read this first" : null,
    body: offset === 1 ? "A pinned editorial note." : offset === 2 ? "A pinned rule." : null,
    pinned_at: new Date(NOW.getTime() - offset * 1_000).toISOString(),
  }));
  const messages = pins.flatMap((pin, offset) => (
    pin.kind === "message" && offset !== 3
      ? [{
          id: pin.message_id,
          room_id: offset === 4 ? 999 : ROOM_ID,
          channel_id: CHANNEL_ID,
          content: `Pinned message ${offset + 1}`,
          created_at: pin.pinned_at,
        }]
      : []
  ));
  return { memberships, subaccounts, links, resources, pins, messages };
}

const fixture = makeProductionShape();

function runtimeProjection(publicFields = ["displayName", "pfp", "metadata.identifier"]) {
  return {
    projection: {
      manifest: {
        recipe: { key: "channel_hub" },
        runtime: { channelHubAccount: { publicFields } },
      },
    },
  };
}

function makeHarness({
  actorMembership = fixture.memberships[0],
  publicFields,
  roomPrivate = false,
  presenceOverflow = false,
  authorizeError = null,
} = {}) {
  const calls = [];
  const activeMemberships = fixture.memberships.filter(
    (row) => row.verse_id === VERSE_ID && row.status === "active",
  );
  const model = {
    async getVerse(input) {
      calls.push(["getVerse", input]);
      return {
        verse_id: VERSE_ID,
        owner_user_id: 99,
        template_key: "channel_hub",
        status: "active",
        is_predefined: false,
        visibility: "private",
      };
    },
    async getActiveMembership(input) {
      calls.push(["getActiveMembership", input]);
      return actorMembership;
    },
    async listActiveRooms(input) {
      calls.push(["listActiveRooms", input]);
      return counted([{
        id: ROOM_ID,
        verse_id: VERSE_ID,
        is_private: roomPrivate,
        status: "active",
      }]);
    },
    async listActiveChannels(input) {
      calls.push(["listActiveChannels", input]);
      return counted([{
        id: CHANNEL_ID,
        room_id: ROOM_ID,
        verse_id: VERSE_ID,
        slug: "general",
        read_policy: "members",
        write_policy: "members",
        posting_mode: "chat",
        status: "active",
      }]);
    },
    async listPrivateRoomMemberships(input) {
      calls.push(["listPrivateRoomMemberships", input]);
      return counted(roomPrivate ? [{ room_id: ROOM_ID, user_id: ACTOR_USER_ID, status: "active" }] : []);
    },
    async countActiveMemberships(input) {
      calls.push(["countActiveMemberships", input]);
      return activeMemberships.length;
    },
    async listActiveMembershipPage({ afterId, limit, ...input }) {
      calls.push(["listActiveMembershipPage", { afterId, limit, ...input }]);
      return activeMemberships.filter((row) => afterId == null || row.id > afterId).slice(0, limit + 1);
    },
    async listActivePresence(input) {
      calls.push(["listActivePresence", input]);
      if (presenceOverflow) return { rows: [], count: 1_001 };
      return counted([
        {
          channel_key: input.channelKeys[0],
          subaccount_id: activeMemberships[0].subaccount_id,
          last_seen_at: new Date(NOW.getTime() - 10_000).toISOString(),
        },
        {
          channel_key: input.channelKeys[0],
          subaccount_id: activeMemberships[0].subaccount_id,
          last_seen_at: new Date(NOW.getTime() - 5_000).toISOString(),
        },
        {
          channel_key: input.channelKeys[0],
          subaccount_id: activeMemberships[1].subaccount_id,
          last_seen_at: new Date(NOW.getTime() - 90_000).toISOString(),
        },
        {
          channel_key: input.channelKeys[0],
          subaccount_id: fixture.memberships[100].subaccount_id,
          last_seen_at: new Date(NOW.getTime() - 5_000).toISOString(),
        },
      ]);
    },
    async listSubaccounts({ subaccountIds, ...input }) {
      calls.push(["listSubaccounts", { subaccountIds, ...input }]);
      return counted(fixture.subaccounts.filter(
        (row) => row.verse_id === VERSE_ID && subaccountIds.includes(row.id),
      ));
    },
    async listActiveMembershipsBySubaccount({ subaccountIds, ...input }) {
      calls.push(["listActiveMembershipsBySubaccount", { subaccountIds, ...input }]);
      return counted(activeMemberships.filter((row) => subaccountIds.includes(row.subaccount_id)));
    },
    async listMaterialLinks({ scopeType, ...input }) {
      calls.push(["listMaterialLinks", { scopeType, ...input }]);
      return counted(fixture.links.filter((row) => row.scope_type === scopeType));
    },
    async listChannelPins(input) {
      calls.push(["listChannelPins", input]);
      return counted(fixture.pins);
    },
    async listPinnedMessages({ messageIds, ...input }) {
      calls.push(["listPinnedMessages", { messageIds, ...input }]);
      return counted(fixture.messages.filter((row) => messageIds.includes(row.id)));
    },
    async listModerationStates({ messageIds }) {
      calls.push(["listModerationStates", { messageIds }]);
      return counted(messageIds.includes(uuid(30_005))
        ? [{
            subject_id: uuid(30_005),
            visibility_state: "hidden",
            decision_state: "removed",
          }]
        : []);
    },
  };
  const resources = {
    async listResourcesForVerse(input) {
      calls.push(["listResourcesForVerse", input]);
      return fixture.resources.filter((row) => (
        input.resourceIds.includes(row.id)
        && input.statuses.includes(row.status)
        && input.allowedVisibilities.includes(row.visibility)
        && row.moderation_status === "clean"
      ));
    },
  };
  const service = makeChannelHubContextService({
    model,
    resources,
    getRuntimeProjection: async (verseId) => {
      calls.push(["getRuntimeProjection", { verseId }]);
      return runtimeProjection(publicFields);
    },
    authorizeChannel: async (input) => {
      calls.push(["authorizeChannel", input]);
      if (authorizeError) throw authorizeError;
      return {
        verse: { verse_id: VERSE_ID },
        room: { id: ROOM_ID, verse_id: VERSE_ID },
        channel: { id: CHANNEL_ID, room_id: ROOM_ID, verse_id: VERSE_ID },
        membership: actorMembership,
        role: "member",
      };
    },
    now: () => new Date(NOW),
  });
  return { service, calls };
}

test("production-shaped fixture carries two Verses and bounded stress volumes", () => {
  assert.equal(new Set(fixture.memberships.map((row) => row.verse_id)).size, 2);
  assert.equal(fixture.memberships.length, 200);
  assert.equal(fixture.subaccounts.length, 200);
  assert.equal(fixture.links.length, 100);
  assert.equal(fixture.pins.length, 100);
});

test("People is bounded, paginated, deduplicated, Verse-bound, and private-field free", async () => {
  const { service, calls } = makeHarness();
  const output = await service.getPeople({
    verseId: VERSE_ID,
    actorUserId: ACTOR_USER_ID,
    limit: 40,
  });
  assert.equal(output.kind, "people");
  assert.equal(output.membershipCount, 96);
  assert.equal(output.members.length, 40);
  assert.equal(output.activePresence.count, 1);
  assert.equal(output.members[0].presence.state, "active");
  assert.equal(output.members[0].avatarAvailable, true);
  assert.match(output.members[0].avatar.src, /^\/verses\/41\/resources\//);
  assert.equal(output.members[2].avatar.rendition, "avatar.sq");
  assert.equal(output.members[2].avatar.src, "https://cdn.invalid/3.png");
  assert.equal(output.members[0].presence.expiresAt, "2026-07-23T18:00:55.000Z");
  assert.equal(output.members[1].presence.state, "offline");
  assert.ok(output.nextCursor);
  assert.doesNotMatch(JSON.stringify(output), /email|provider_id|private-1@|storage_bucket|storage_object/);
  assert.deepEqual(
    [...new Set(calls.map(([name]) => name))].sort(),
    [
      "countActiveMemberships",
      "getActiveMembership",
      "getRuntimeProjection",
      "getVerse",
      "listActiveChannels",
      "listActiveMembershipPage",
      "listActiveMembershipsBySubaccount",
      "listActivePresence",
      "listActiveRooms",
      "listPrivateRoomMemberships",
      "listSubaccounts",
    ].sort(),
  );
  assert.equal(calls.length, 12);

  const cursor = decodeChannelHubContextCursor(output.nextCursor, {
    kind: "people",
    verseId: VERSE_ID,
    scope: "verse",
  });
  const second = await service.getPeople({
    verseId: VERSE_ID,
    actorUserId: ACTOR_USER_ID,
    cursor,
    limit: 40,
  });
  assert.equal(second.members[0].subaccountId, output.members.at(-1).subaccountId + 1);
});

test("People fails closed for non-members, unknown profile policy, and capacity overflow", async () => {
  const nonmember = makeHarness({ actorMembership: null }).service;
  await assert.rejects(
    nonmember.getPeople({ verseId: VERSE_ID, actorUserId: 404, limit: 40 }),
    (error) => error instanceof ChannelHubContextError
      && error.code === CHANNEL_HUB_CONTEXT_ERROR_CODES.ACCESS_DENIED,
  );
  const unknownPolicy = makeHarness({ publicFields: null }).service;
  await assert.rejects(
    unknownPolicy.getPeople({ verseId: VERSE_ID, actorUserId: ACTOR_USER_ID, limit: 40 }),
    (error) => error.code === CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
  );
  const overflow = makeHarness({ presenceOverflow: true }).service;
  await assert.rejects(
    overflow.getPeople({ verseId: VERSE_ID, actorUserId: ACTOR_USER_ID, limit: 40 }),
    (error) => error.code === CHANNEL_HUB_CONTEXT_ERROR_CODES.CAPACITY_EXCEEDED,
  );
});

test("Material uses Resource Core visibility and returns capability descriptors, never URLs", async () => {
  const { service, calls } = makeHarness();
  const output = await service.getMaterial({
    verseId: VERSE_ID,
    actorUserId: ACTOR_USER_ID,
    roomId: ROOM_ID,
    channelId: CHANNEL_ID,
    limit: 20,
  });
  assert.equal(output.kind, "material");
  assert.equal(output.resources.length, 17);
  assert.equal(output.resources[0].access.owner, "resource_core");
  assert.equal(output.resources[0].access.fileAccess, "signed_private");
  assert.equal(output.resources[0].access.requiresDeliberateOpen, true);
  assert.ok(output.nextCursor);
  assert.doesNotMatch(
    JSON.stringify(output),
    /storage_bucket|storage_object|storage_public|private[.]invalid|signedUrl|https:/,
  );
  assert.equal(calls.filter(([name]) => name === "listMaterialLinks").length, 2);
  assert.equal(calls.filter(([name]) => name === "listResourcesForVerse").length, 1);
  assert.equal(calls.filter(([name]) => name === "authorizeChannel").length, 1);
  assert.equal(calls.filter(([name]) => name === "getRuntimeProjection").length, 1);
});

test("Reference is exact-scope, authorless, bounded, and tombstones unavailable messages", async () => {
  const { service, calls } = makeHarness();
  const output = await service.getReferences({
    verseId: VERSE_ID,
    actorUserId: ACTOR_USER_ID,
    roomId: ROOM_ID,
    channelId: CHANNEL_ID,
    limit: 10,
  });
  assert.equal(output.references.length, 10);
  assert.equal(output.references[1].kind, "note");
  assert.equal(output.references[2].kind, "rule");
  assert.equal(output.references[3].state, "restricted");
  assert.equal(output.references[4].state, "restricted");
  assert.equal(output.references[5].state, "restricted");
  assert.equal(output.references[3].safeExcerpt, undefined);
  assert.doesNotMatch(JSON.stringify(output), /author|user_id|subaccount/i);
  assert.equal(calls.filter(([name]) => name === "listChannelPins").length, 1);
  assert.equal(calls.filter(([name]) => name === "listPinnedMessages").length, 1);
  assert.equal(calls.filter(([name]) => name === "listModerationStates").length, 1);
});

test("direct channel denial is preserved as a calm context error", async () => {
  const denied = new ChannelHubChatAuthorityError(
    CHAT_AUTHORITY_CODES.ACCESS_DENIED,
    403,
    "sensitive authority detail",
  );
  const { service } = makeHarness({ authorizeError: denied });
  await assert.rejects(
    service.getReferences({
      verseId: VERSE_ID,
      actorUserId: ACTOR_USER_ID,
      roomId: ROOM_ID,
      channelId: CHANNEL_ID,
      limit: 10,
    }),
    (error) => error.code === CHANNEL_HUB_CONTEXT_ERROR_CODES.ACCESS_DENIED
      && error.message === "Context access denied",
  );
});

test("strict schemas and cursor/request parsers reject drift and scope confusion", () => {
  const cursor = encodeChannelHubContextCursor({
    kind: "people",
    verseId: VERSE_ID,
    scope: "verse",
    anchor: "40",
  });
  assert.throws(
    () => decodeChannelHubContextCursor(cursor, {
      kind: "people",
      verseId: OTHER_VERSE_ID,
      scope: "verse",
    }),
    (error) => error.code === CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_CURSOR,
  );
  assert.throws(() => parseChannelHubContextProjection({ kind: "unknown" }), TypeError);
  assert.equal(channelHubPeopleContextSchema.safeParse({
    version: 1,
    kind: "people",
    verseId: VERSE_ID,
    generatedAt: NOW.toISOString(),
    presenceWindowSeconds: 60,
    membershipCount: 1,
    activePresence: { count: 0 },
    members: [],
    nextCursor: null,
    email: "must-not-pass@example.test",
  }).success, false);
  const parsed = parseChannelHubContextRequest({
    params: { id: String(VERSE_ID) },
    query: { limit: "40", cursor },
    user: { id: ACTOR_USER_ID },
    headers: {},
  }, "people");
  assert.equal(parsed.cursor.anchor, "40");
  assert.throws(() => parseChannelHubContextRequest({
    params: { id: String(VERSE_ID) },
    query: { limit: "40", unexpected: "true" },
    user: { id: ACTOR_USER_ID },
  }, "people"));
});

test("setup authority is server-described only for an owner", () => {
  assert.equal(buildChannelHubSetupControl({ isOwner: false }), null);
  assert.equal(buildChannelHubSetupControl({ isOwner: "owner" }), null);
  assert.deepEqual(buildChannelHubSetupControl({ isOwner: true }), {
    status: "available",
    owner: "command_panel",
    intent: {
      type: "OPEN_COMMAND_PANEL",
      payload: { initialSection: "setup" },
    },
  });
});

test("controller emits a calm error envelope and never logs raw service detail", async () => {
  const logs = [];
  const log = {
    info(fields, message) { logs.push(["info", fields, message]); },
    warn(fields, message) { logs.push(["warn", fields, message]); },
  };
  const controller = makeChannelHubContextController({
    service: {
      async getPeople() {
        throw new Error("database detail that must not escape");
      },
    },
    log,
  });
  const headers = new Map();
  let status = 200;
  let body = null;
  const res = {
    locals: {},
    set(name, value) { headers.set(name, value); return this; },
    status(value) { status = value; return this; },
    json(value) { body = value; return this; },
  };
  await controller.people({
    params: { id: String(VERSE_ID) },
    query: { limit: "40" },
    user: { id: ACTOR_USER_ID },
    headers: {},
  }, res);
  assert.equal(headers.get("Cache-Control"), "private, no-store");
  assert.equal(status, 503);
  assert.equal(body.error, "Context is temporarily unavailable");
  assert.equal(body.code, CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE);
  assert.match(body.traceId, /^tr_/);
  assert.doesNotMatch(JSON.stringify({ body, logs }), /database detail/);
});

test("all three context routes are GET-only, authenticated, rate-limited, and auth_only", async () => {
  for (const path of [
    CHANNEL_HUB_PEOPLE_CONTEXT_ROUTE,
    CHANNEL_HUB_MATERIAL_CONTEXT_ROUTE,
    CHANNEL_HUB_REFERENCE_CONTEXT_ROUTE,
  ]) {
    const layer = contextRoutes.stack.find((entry) => entry.route?.path === path);
    assert.ok(layer, path);
    assert.equal(layer.route.methods.get, true);
    assert.equal(layer.route.methods.post, undefined);
    assert.equal(layer.route.stack.length, 3);
    assert.equal(getDeclaration("GET", path)?.classification, "auth_only");
    const auth = layer.route.stack[0].handle;
    const res = {
      statusCode: 200,
      body: null,
      status(value) { this.statusCode = value; return this; },
      json(value) { this.body = value; return this; },
    };
    let nextCalled = false;
    await auth({ session: null, user: null }, res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  }
});
