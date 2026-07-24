// DOCK_FIXTURE_ONLY — Phase 4A-R7 deterministic dock atlas.
// Extends the accepted Channel Hub fixture system. Never import from runtime.

import { deepFreeze, stableUuid } from "./fixtureFactory.js";

const AT = "2026-07-23T18:00:00.000Z";

function activity(count, { removed = false, attachment = false, long = false } = {}) {
  return Array.from({ length: count }, (_, index) => {
    if (removed && index === Math.min(1, count - 1)) {
      return {
        messageId: stableUuid("dock", "removed", index),
        createdAt: new Date(Date.parse(AT) - (count - index) * 1_000).toISOString(),
        state: "removed",
      };
    }
    const row = {
      messageId: stableUuid("dock", "visible", index),
      createdAt: new Date(Date.parse(AT) - (count - index) * 1_000).toISOString(),
      state: "visible",
      safeText: long
        ? `Synthetic long dock message ${index + 1} — ${"bounded wrapping proof ".repeat(14)}`.slice(0, 2_000)
        : `Synthetic recent dock activity ${index + 1}.`,
      author: {
        subaccountId: 7_100 + index,
        displayName: long
          ? `Fixture Member With A Deliberately Long Display Name ${index + 1}`.slice(0, 96)
          : `Fixture Member ${index + 1}`,
      },
    };
    if (attachment && index === count - 1) {
      row.attachments = [{
        id: stableUuid("dock", "attachment", index),
        name: "fixture-field-notes.pdf",
        mediaClass: "document",
        mimeType: "application/pdf",
        sizeBytes: 480_200,
        access: { available: true },
      }];
    }
    return row;
  });
}

function projection({
  count = 6,
  unreadCount = 0,
  presenceCount = 1,
  removed = false,
  attachment = false,
  long = false,
} = {}) {
  return {
    version: 1,
    kind: "dock",
    verseId: 41,
    roomId: 501,
    channelId: 9002,
    generatedAt: AT,
    channel: {
      name: long ? "fixture-questions-with-an-intentionally-long-channel-name" : "fixture-questions",
      kind: "talk",
      topic: long
        ? "A deterministic long topic that proves the secondary surface wraps and truncates without widening the Stage."
        : "Synthetic questions and answers.",
      readPolicy: "members",
      postingState: "enabled",
    },
    unreadCount,
    presence: {
      activeCount: presenceCount,
      ...(presenceCount
        ? {
            members: Array.from(
              { length: Math.min(12, presenceCount) },
              (_, index) => ({
                subaccountId: 7_500 + index,
                displayName: `Here ${index + 1}`,
              }),
            ),
            expiresAt: "2026-07-23T18:01:00.000Z",
          }
        : {}),
    },
    activity: activity(count, { removed, attachment, long }),
  };
}

const NORMAL = projection();
const BUSY = projection({ count: 12, unreadCount: 9, presenceCount: 6 });
const BURST = projection({ count: 16, unreadCount: 31, presenceCount: 12 });
const EMPTY = projection({ count: 0, presenceCount: 0 });

const SPECS = [
  ["R7-DOCK-NORMAL", "normal", "ready", NORMAL, "1440"],
  ["R7-DOCK-BUSY", "busy", "ready", BUSY, "1440"],
  ["R7-DOCK-BURST", "burst", "ready", BURST, "1600"],
  ["R7-DOCK-EMPTY", "empty", "ready", EMPTY, "1440"],
  ["R7-DOCK-UNREAD", "unread", "ready", projection({ unreadCount: 37 }), "1440"],
  ["R7-DOCK-PRIVATE-OUTSIDER", "private_outsider", "unavailable", null, "1440"],
  ["R7-DOCK-POLICY-MEMBER", "policy_member", "ready", NORMAL, "1440"],
  ["R7-DOCK-POLICY-MOD", "policy_mod", "ready", NORMAL, "1440"],
  ["R7-DOCK-POLICY-OWNER", "policy_owner", "ready", NORMAL, "1440"],
  ["R7-DOCK-REMOVED", "removed_restricted", "ready", projection({ removed: true }), "1440"],
  ["R7-DOCK-MEDIA", "media_descriptor", "ready", projection({ attachment: true }), "1440"],
  ["R7-DOCK-STALE", "stale", "stale", NORMAL, "1440"],
  ["R7-DOCK-OFFLINE", "offline", "offline", null, "1440"],
  ["R7-DOCK-429", "rate_limited", "rate_limited", NORMAL, "1440"],
  ["R7-DOCK-503", "dependency_unavailable", "error", null, "1440"],
  ["R7-DOCK-ARCHIVED", "target_archived", "unavailable", null, "1440"],
  ["R7-DOCK-SAME-AS-STAGE", "same_as_primary", "idle", null, "1440"],
  ["R7-DOCK-REPLACEMENT", "replacement_selection", "ready", NORMAL, "1440"],
  ["R7-DOCK-PEOPLE", "dock_plus_people", "ready", NORMAL, "1600"],
  ["R7-DOCK-MATERIAL", "dock_plus_material", "ready", NORMAL, "1600"],
  ["R7-DOCK-REFERENCE", "dock_plus_reference", "ready", NORMAL, "1600"],
  ["R7-DOCK-PENDING-COMPOSER", "pending_composer", "refreshing", NORMAL, "1440"],
  ["R7-DOCK-ATTACHMENT-COMPOSER", "attachment_ready_composer", "ready", NORMAL, "1440"],
  ["R7-DOCK-WIDE-COEXIST", "wide_coexistence", "ready", BUSY, "1600"],
  ["R7-DOCK-CONTEXT-SUSPENDED", "context_suspended_desktop", "suspended", null, "1440"],
  ["R7-DOCK-TABLET-SUSPENDED", "narrow_suspended_tablet", "suspended", null, "1024"],
  ["R7-DOCK-PHONE-ABSENT", "phone_absent", "suspended", null, "390"],
  ["R7-DOCK-RETURN-WIDE", "return_wide_revalidation", "loading", null, "1440"],
  ["R7-DOCK-LONG-CONTENT", "long_names_messages", "ready", projection({ count: 16, long: true }), "1440"],
  ["R7-DOCK-PRESENCE-ZERO", "presence_zero", "ready", projection({ presenceCount: 0 }), "1440"],
  ["R7-DOCK-PRESENCE-ONE", "presence_one", "ready", projection({ presenceCount: 1 }), "1440"],
  ["R7-DOCK-PRESENCE-MANY", "presence_many", "ready", projection({ presenceCount: 12 }), "1440"],
];

export const dockScenes = deepFreeze(SPECS.map(
  ([id, requirement, status, dockProjection, viewport]) => ({
    id,
    title: requirement.replaceAll("_", " "),
    fixtureOnly: true,
    requirement,
    viewport,
    status,
    target: { verseId: 41, roomId: 501, channelId: 9002 },
    projection: dockProjection,
  }),
));

export const dockSceneIds = deepFreeze(dockScenes.map((scene) => scene.id));
export const dockRequiredStates = deepFreeze(dockScenes.map((scene) => scene.requirement));
