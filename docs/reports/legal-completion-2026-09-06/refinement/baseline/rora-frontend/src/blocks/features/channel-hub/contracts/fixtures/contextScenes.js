// R5A test-only production-shaped data. Nothing in the live runtime imports
// this file. Every transport page remains within the locked maximum of 50.

const NOW = "2026-07-23T18:00:00.000Z";

function uuid(index) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function peopleMember(verseId, index) {
  const active = index % 10 === 0;
  return {
    subaccountId: verseId * 1_000 + index,
    displayName: `Member ${verseId}-${index}`,
    avatarAvailable: index % 2 === 0,
    role: index === 1 ? "owner" : index % 25 === 0 ? "moderator" : "member",
    membershipState: "active",
    isSelf: index === 1,
    presence: active
      ? { state: "active", expiresAt: "2026-07-23T18:00:45.000Z" }
      : { state: "offline" },
    profileAvailability: "available",
    profileIntent: {
      intent: "open_profile",
      target: { verseId, subaccountId: verseId * 1_000 + index },
    },
  };
}

function peoplePages(verseId) {
  const members = Array.from({ length: 100 }, (_, offset) => peopleMember(verseId, offset + 1));
  return [0, 50].map((start, page) => ({
    version: 1,
    kind: "people",
    verseId,
    generatedAt: NOW,
    presenceWindowSeconds: 60,
    membershipCount: 100,
    activePresence: { count: 10, expiresAt: "2026-07-23T18:00:45.000Z" },
    members: members.slice(start, start + 50),
    nextCursor: page === 0 ? `opaque-people-${verseId}-2` : null,
  }));
}

function materialPages(verseId, roomId, channelId) {
  const resources = Array.from({ length: 100 }, (_, offset) => {
    const resourceId = uuid(verseId * 1_000 + offset + 1);
    const kind = offset % 10 === 0 ? "file" : "link";
    return {
      resourceId,
      kind,
      title: `Resource ${verseId}-${offset + 1}`,
      summary: `A bounded source-grounded summary for resource ${offset + 1}.`,
      ...(kind === "file" ? { mediaType: "application/pdf" } : {}),
      placement: offset < 50 ? { scope: "verse" } : { scope: "channel", channelId },
      visibility: "members",
      access: {
        owner: "resource_core",
        available: true,
        requiresDeliberateOpen: true,
        fileAccess: kind === "file" ? "signed_private" : "not_file",
      },
      openIntent: {
        intent: "open_resource",
        target: { verseId, resourceId },
      },
    };
  });
  return [0, 50].map((start, page) => ({
    version: 1,
    kind: "material",
    verseId,
    roomId,
    channelId,
    generatedAt: NOW,
    resources: resources.slice(start, start + 50),
    nextCursor: page === 0 ? `opaque-material-${verseId}-2` : null,
  }));
}

function referencePages(verseId, roomId, channelId) {
  const references = Array.from({ length: 100 }, (_, offset) => {
    const id = offset + 1;
    const restricted = offset % 17 === 0;
    const messageId = uuid(90_000 + verseId * 100 + offset);
    return {
      id,
      kind: offset % 11 === 0 ? "rule" : offset % 7 === 0 ? "note" : "message",
      state: restricted ? "restricted" : "available",
      label: restricted ? "Restricted pin" : `Reference ${verseId}-${id}`,
      ...(!restricted ? { safeExcerpt: `Bounded pinned excerpt ${id}.` } : {}),
      pinnedAt: NOW,
      openIntent: {
        intent: "open_reference",
        target: {
          verseId,
          roomId,
          channelId,
          referenceId: id,
          ...(!restricted ? { messageId } : {}),
        },
      },
    };
  });
  return [0, 50].map((start, page) => ({
    version: 1,
    kind: "references",
    verseId,
    roomId,
    channelId,
    generatedAt: NOW,
    references: references.slice(start, start + 50),
    nextCursor: page === 0 ? `opaque-reference-${verseId}-2` : null,
  }));
}

const VERSES = Object.freeze([
  Object.freeze({ verseId: 41, roomId: 501, channelId: 601, presentationKey: "switchboard" }),
  Object.freeze({ verseId: 42, roomId: 502, channelId: 602, presentationKey: "switchboard" }),
]);

export const CHANNEL_HUB_CONTEXT_SCENES = Object.freeze({
  generatedAt: NOW,
  verses: VERSES,
  peoplePages: Object.freeze(Object.fromEntries(
    VERSES.map((scope) => [scope.verseId, Object.freeze(peoplePages(scope.verseId))]),
  )),
  materialPages: Object.freeze(Object.fromEntries(
    VERSES.map((scope) => [
      scope.verseId,
      Object.freeze(materialPages(scope.verseId, scope.roomId, scope.channelId)),
    ]),
  )),
  referencePages: Object.freeze(Object.fromEntries(
    VERSES.map((scope) => [
      scope.verseId,
      Object.freeze(referencePages(scope.verseId, scope.roomId, scope.channelId)),
    ]),
  )),
  setup: Object.freeze({
    recipeState: Object.freeze({
      setup_control: Object.freeze({
        status: "available",
        owner: "command_panel",
        intent: Object.freeze({
          type: "OPEN_COMMAND_PANEL",
          payload: Object.freeze({ initialSection: "setup" }),
        }),
      }),
      setup_tasks: Object.freeze([{
        verse_id: 41,
        user_id: 11,
        task_key: "welcome",
        completed_at: NOW,
      }]),
    }),
    manifest: Object.freeze({
      recipe: Object.freeze({
        firstRunTasks: Object.freeze([
          Object.freeze({ key: "welcome", label: "Welcome members", hint: "Already complete." }),
          Object.freeze({ key: "pin-rules", label: "Pin the rules", hint: "Keep expectations easy to find." }),
          Object.freeze({ key: "share-resource", label: "Place a resource", hint: "Use Resource Core." }),
        ]),
      }),
    }),
    resolvedRecipeState: Object.freeze({
      setup_control: Object.freeze({
        status: "available",
        owner: "command_panel",
        intent: Object.freeze({
          type: "OPEN_COMMAND_PANEL",
          payload: Object.freeze({ initialSection: "setup" }),
        }),
      }),
      setup_tasks: Object.freeze([
        "welcome",
        "pin-rules",
        "share-resource",
      ].map((taskKey) => Object.freeze({
        verse_id: 41,
        user_id: 11,
        task_key: taskKey,
        completed_at: NOW,
      }))),
    }),
    memberRecipeState: Object.freeze({ setup_tasks: Object.freeze([]) }),
    unavailableAction: Object.freeze({
      truth: "honestly_unavailable",
      action: null,
      reason: "This action has no verified platform owner.",
    }),
    deferredAction: Object.freeze({
      truth: "deferred",
      action: null,
      reason: "Reserved for a later reviewed phase.",
    }),
  }),
  presentationCases: Object.freeze({
    people: Object.freeze({
      zeroPresence: Object.freeze({
        version: 1,
        verseId: 41,
        membershipCount: 100,
        activeCount: 0,
        members: Object.freeze([]),
      }),
      onePresence: Object.freeze({
        version: 1,
        verseId: 41,
        membershipCount: 100,
        activeCount: 1,
        members: Object.freeze([{
          subaccountId: 41_001,
          displayName: "Member 41-1",
          role: "owner",
          membershipState: "active",
          presenceState: "active",
        }]),
      }),
      profileNarrow: Object.freeze({
        version: 1,
        verseId: 41,
        membershipCount: 1,
        activeCount: 0,
        members: Object.freeze([{
          subaccountId: 41_099,
          displayName: "Member",
          role: "member",
          membershipState: "active",
          presenceState: "offline",
        }]),
      }),
      omittedSourceRows: Object.freeze([
        "inactive_membership",
        "foreign_subaccount",
        "malformed_binding",
        "historical_sender",
      ]),
      deduplicatedPresenceEvidence: Object.freeze({
        sourceRows: Object.freeze([
          Object.freeze({ subaccountId: 41_001, lane: "general", freshness: "current" }),
          Object.freeze({ subaccountId: 41_001, lane: "project", freshness: "current" }),
          Object.freeze({ subaccountId: 41_002, lane: "general", freshness: "stale" }),
        ]),
        projectedActiveSubaccountIds: Object.freeze([41_001]),
        activeCount: 1,
      }),
    }),
    material: Object.freeze({
      empty: Object.freeze({ version: 1, verseId: 41, roomId: 501, channelId: 601, resources: Object.freeze([]) }),
      omittedSourceRows: Object.freeze(["archived", "removed", "foreign_verse", "channel_mismatch"]),
    }),
    reference: Object.freeze({
      empty: Object.freeze({ version: 1, verseId: 41, roomId: 501, channelId: 601, references: Object.freeze([]) }),
      omittedSourceRows: Object.freeze(["foreign_verse", "foreign_channel", "foreign_message"]),
    }),
  }),
  paneStates: Object.freeze(Object.fromEntries(
    ["people", "material", "reference"].map((pane) => [pane, Object.freeze({
      loading: Object.freeze({ state: "loading", data: null, error: null }),
      empty: Object.freeze({ state: "empty", data: null, error: null }),
      stale: Object.freeze({ state: "stale", data: "same_scope_prior", error: Object.freeze({ status: 503 }) }),
      denied: Object.freeze({ state: "denied", data: null, error: Object.freeze({ status: 403 }) }),
      unavailable: Object.freeze({ state: "unavailable", data: null, error: Object.freeze({ status: 503 }) }),
    })]),
  )),
  unsupportedAccessApproval: null,
});
