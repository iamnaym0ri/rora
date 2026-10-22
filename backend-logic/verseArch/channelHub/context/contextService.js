import { configProvider } from "../../configCore/configProvider.js";
import { getRolloutFlags } from "../../configCore/rolloutFlags.js";
import * as verseModel from "../../verseModel.js";
import {
  ChannelHubChatAuthorityError,
  CHAT_AUTHORITY_CODES,
  createChannelHubChatAuthority,
  evaluateChannelHubReadCandidates,
  normalizeChannelHubRole,
  selectVerseBoundSubaccountIds,
} from "../../services/channelHubChatAuthority.js";
import { canonicalChatChannelKey } from "../../services/channelHubChatLane.js";
import * as resourceModel from "../../resources/verseResourceModel.js";
import {
  applyResourceVisibilityFilter,
  canViewResource,
  computeEffectiveAccess,
  normalizeContext as normalizeResourceContext,
} from "../../resources/verseResourcePermissions.js";
import { channelHubContextModel } from "./contextModel.js";
import { CHANNEL_HUB_CONTEXT_LIMITS } from "./contextLimits.js";
import {
  CHANNEL_HUB_CONTEXT_ERROR_CODES,
  ChannelHubContextError,
  contextError,
} from "./contextErrors.js";
import { encodeChannelHubContextCursor } from "./contextCursor.js";
import {
  CHANNEL_HUB_CONTEXT_VERSION,
  channelHubMaterialContextSchema,
  channelHubPeopleContextSchema,
  channelHubReferenceContextSchema,
} from "./contextSchemas.js";
import {
  PROFILE_MEDIA_RENDITIONS,
  hasMappableStoredProfileMedia,
  toRosterMediaDescriptor,
} from "../profile/profileMedia.js";

const resolveChatAuthority = createChannelHubChatAuthority({ model: verseModel });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function capacityError() {
  return contextError(
    CHANNEL_HUB_CONTEXT_ERROR_CODES.CAPACITY_EXCEEDED,
    503,
    "Context is temporarily unavailable",
  );
}

function assertCompleteBatch(result, max) {
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  const count = Number(result?.count);
  if (!Number.isSafeInteger(count) || count < 0 || count > max || rows.length !== count) {
    throw capacityError();
  }
  return rows;
}

function isoTimestamp(value) {
  const millis = Date.parse(String(value || ""));
  return Number.isFinite(millis) ? new Date(millis).toISOString() : null;
}

function boundedText(value, max) {
  const text = String(value ?? "").trim();
  return text ? text.slice(0, max) : "";
}

function profileData(row) {
  return row?.profiledata && typeof row.profiledata === "object" && !Array.isArray(row.profiledata)
    ? row.profiledata
    : {};
}

function runtimeManifest(runtime) {
  return runtime?.projection?.manifest || null;
}

async function requireChannelHubRuntime({ verseId, getRuntimeProjection }) {
  let runtime;
  try {
    runtime = await getRuntimeProjection(verseId);
  } catch {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
      503,
      "Context is temporarily unavailable",
    );
  }
  const manifest = runtimeManifest(runtime);
  if (String(manifest?.recipe?.key || "").trim().toLowerCase() !== "channel_hub") {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.RECIPE_REQUIRED,
      409,
      "Channel Hub recipe required",
    );
  }
  return { runtime, manifest };
}

function mapChatAuthorityError(error) {
  if (!(error instanceof ChannelHubChatAuthorityError)) return null;
  if (error.code === CHAT_AUTHORITY_CODES.TARGET_UNAVAILABLE) {
    return contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.TARGET_UNAVAILABLE,
      404,
      "Context target unavailable",
    );
  }
  if (error.code === CHAT_AUTHORITY_CODES.ACCESS_DENIED) {
    return contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.ACCESS_DENIED,
      403,
      "Context access denied",
    );
  }
  if (error.code === CHAT_AUTHORITY_CODES.INVALID_COORDINATE) {
    return contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_REQUEST,
      400,
      "Invalid context request",
    );
  }
  return contextError(
    CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
    503,
    "Context is temporarily unavailable",
  );
}

function assertActiveVerse(verse, verseId) {
  if (
    !verse
    || Number(verse.verse_id) !== Number(verseId)
    || String(verse.status || "").toLowerCase() !== "active"
  ) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.TARGET_UNAVAILABLE,
      404,
      "Context target unavailable",
    );
  }
  if (verse.is_predefined === true || verse.owner_user_id == null) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.RECIPE_REQUIRED,
      409,
      "Channel Hub recipe required",
    );
  }
}

function memberRole({ membership, verse, actorUserId = null }) {
  return normalizeChannelHubRole({
    membershipRole: membership?.role,
    isOwner: Number(verse?.owner_user_id) === Number(actorUserId ?? membership?.user_id),
  });
}

function publicProfilePolicy(manifest) {
  const policy = manifest?.runtime?.channelHubAccount;
  if (!policy || !Array.isArray(policy.publicFields)) {
    throw contextError(
      CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
      503,
      "Context is temporarily unavailable",
    );
  }
  return new Set(policy.publicFields);
}

function materialAnchor(link) {
  const scope = String(link?.scope_type) === "channel" ? "0" : "1";
  return `${scope}:${String(link?.id || "").toLowerCase()}`;
}

function referenceAnchor(pin) {
  const raw = String(pin?.id || "").toLowerCase();
  if (/^\d+$/.test(raw)) return `n:${raw.padStart(24, "0")}`;
  return `u:${raw}`;
}

function pageAfter(rows, anchor, keyFor, limit) {
  const ordered = [...rows].sort((left, right) => keyFor(left).localeCompare(keyFor(right)));
  const after = anchor == null
    ? ordered
    : ordered.filter((row) => keyFor(row) > anchor);
  return {
    page: after.slice(0, limit),
    hasMore: after.length > limit,
  };
}

function resourceKind(value) {
  const kind = String(value || "").toLowerCase();
  return new Set(["link", "text", "file", "image", "pdf"]).has(kind) ? kind : null;
}

function visibilityValue(value) {
  const visibility = String(value || "").toLowerCase();
  return new Set(["public", "members", "owner_only"]).has(visibility)
    ? visibility
    : "members";
}

function pinId(value) {
  const number = Number(value);
  if (Number.isSafeInteger(number) && number > 0) return number;
  const string = String(value || "").toLowerCase();
  return UUID_RE.test(string) ? string : null;
}

export function makeChannelHubContextService({
  model = channelHubContextModel,
  resources = resourceModel,
  getRuntimeProjection = (verseId) => configProvider.getVerseRuntimeProjection(
    verseId,
    { flags: getRolloutFlags() },
  ),
  authorizeChannel = resolveChatAuthority,
  now = () => new Date(),
} = {}) {
  async function getPeople({ verseId, actorUserId, cursor = null, limit }) {
    try {
      const generated = now();
      const generatedAt = generated.toISOString();
      const nowMillis = generated.getTime();

      const verse = await model.getVerse({ verseId });
      assertActiveVerse(verse, verseId);
      const [{ manifest }, actorMembership] = await Promise.all([
        requireChannelHubRuntime({ verseId, getRuntimeProjection }),
        model.getActiveMembership({ verseId, userId: actorUserId }),
      ]);
      const actorRole = memberRole({ membership: actorMembership, verse, actorUserId });
      if (
        !actorMembership
        || Number(actorMembership.verse_id) !== verseId
        || Number(actorMembership.user_id) !== actorUserId
        || !actorRole
      ) {
        throw contextError(
          CHANNEL_HUB_CONTEXT_ERROR_CODES.ACCESS_DENIED,
          403,
          "Context access denied",
        );
      }
      const publicFields = publicProfilePolicy(manifest);

      const [roomResult, channelResult] = await Promise.all([
        model.listActiveRooms({ verseId }),
        model.listActiveChannels({ verseId }),
      ]);
      const rooms = assertCompleteBatch(roomResult, CHANNEL_HUB_CONTEXT_LIMITS.MAX_ROOMS);
      const channels = assertCompleteBatch(channelResult, CHANNEL_HUB_CONTEXT_LIMITS.MAX_CHANNELS);
      const privateRoomIds = rooms.filter((room) => room.is_private === true).map((room) => Number(room.id));
      const privateRows = assertCompleteBatch(
        await model.listPrivateRoomMemberships({ userId: actorUserId, roomIds: privateRoomIds }),
        CHANNEL_HUB_CONTEXT_LIMITS.MAX_ROOMS,
      );
      const authority = evaluateChannelHubReadCandidates({
        verse,
        verseId,
        actorUserId,
        membership: actorMembership,
        rooms,
        channels,
        privateRoomMemberIds: privateRows.map((row) => Number(row.room_id)),
        // VERSE-B6 C6-CH-GRANT: the member's owner grants, when readable.
        grantedChannelIds: typeof model.listActiveChannelGrants === "function"
          ? await model.listActiveChannelGrants({ verseId, userId: actorUserId })
          : [],
      });
      const readableLanes = authority.readable.map(({ room, channel }) => canonicalChatChannelKey({
        verseId,
        room,
        channel,
      }));

      const afterId = cursor == null ? null : Number(cursor.anchor);
      if (afterId != null && (!Number.isSafeInteger(afterId) || afterId <= 0)) {
        throw contextError(
          CHANNEL_HUB_CONTEXT_ERROR_CODES.INVALID_CURSOR,
          400,
          "Invalid context cursor",
        );
      }
      const cutoffMillis = nowMillis - CHANNEL_HUB_CONTEXT_LIMITS.PRESENCE_WINDOW_SECONDS * 1000;
      const cutoff = new Date(cutoffMillis).toISOString();
      const [membershipCount, membershipRows, presenceResult] = await Promise.all([
        model.countActiveMemberships({ verseId }),
        model.listActiveMembershipPage({ verseId, afterId, limit }),
        model.listActivePresence({
          verseType: String(verse.template_key),
          channelKeys: readableLanes,
          cutoff,
        }),
      ]);
      if (!Number.isSafeInteger(membershipCount) || membershipCount < 0 || membershipCount > 1_000_000) {
        throw capacityError();
      }
      if (!Array.isArray(membershipRows) || membershipRows.length > limit + 1) throw capacityError();
      const presenceRows = assertCompleteBatch(
        presenceResult,
        CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN,
      ).filter((row) => {
        const seen = Date.parse(String(row?.last_seen_at || ""));
        return Number.isFinite(seen) && seen >= cutoffMillis;
      });

      const pageRows = membershipRows.slice(0, limit);
      const hasMore = membershipRows.length > limit;
      const pageSubaccountIds = [...new Set(pageRows
        .map((row) => Number(row?.subaccount_id))
        .filter((id) => Number.isSafeInteger(id) && id > 0))];
      const presenceSubaccountIds = [...new Set(presenceRows
        .map((row) => Number(row?.subaccount_id))
        .filter((id) => Number.isSafeInteger(id) && id > 0))];
      const [pageSubResult, presenceMembershipResult, presenceSubResult] = await Promise.all([
        model.listSubaccounts({ verseId, subaccountIds: pageSubaccountIds, limit: limit + 1 }),
        model.listActiveMembershipsBySubaccount({ verseId, subaccountIds: presenceSubaccountIds }),
        model.listSubaccounts({
          verseId,
          subaccountIds: presenceSubaccountIds,
          limit: CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN,
        }),
      ]);
      const pageSubaccounts = assertCompleteBatch(pageSubResult, limit + 1);
      const presenceMemberships = assertCompleteBatch(
        presenceMembershipResult,
        CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN,
      );
      const presenceSubaccounts = assertCompleteBatch(
        presenceSubResult,
        CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN,
      );
      const presenceValidIds = new Set(selectVerseBoundSubaccountIds({
        verseId,
        memberships: presenceMemberships.filter((membership) => (
          memberRole({ membership, verse }) != null
        )),
        subaccounts: presenceSubaccounts,
      }).map(Number));
      const latestPresence = new Map();
      for (const row of presenceRows) {
        const subaccountId = Number(row?.subaccount_id);
        const lastSeenAt = isoTimestamp(row?.last_seen_at);
        if (!presenceValidIds.has(subaccountId) || !lastSeenAt) continue;
        const current = latestPresence.get(subaccountId);
        if (!current || current < lastSeenAt) latestPresence.set(subaccountId, lastSeenAt);
      }

      const pageSubaccountById = new Map(pageSubaccounts.map((row) => [Number(row.id), row]));
      const members = pageRows.flatMap((membership) => {
        if (
          Number(membership?.verse_id) !== verseId
          || String(membership?.status || "").toLowerCase() !== "active"
        ) return [];
        const subaccount = pageSubaccountById.get(Number(membership.subaccount_id));
        if (
          !subaccount
          || Number(subaccount.verse_id) !== verseId
          || Number(subaccount.user_id) !== Number(membership.user_id)
        ) return [];
        const role = memberRole({ membership, verse });
        if (!role) return [];
        const profile = profileData(subaccount);
        const displayName = publicFields.has("displayName")
          ? boundedText(profile.displayName || profile.display_name || profile.username, 96)
          : "";
        const lastSeenAt = latestPresence.get(Number(subaccount.id)) || null;
        const expiresAt = lastSeenAt
          ? new Date(Date.parse(lastSeenAt) + CHANNEL_HUB_CONTEXT_LIMITS.PRESENCE_WINDOW_SECONDS * 1000).toISOString()
          : null;
        // One privacy gate, then one PURE mapping over the subaccount row this
        // page already loaded. Neither costs a Resource query — a page of 50
        // members issues exactly the queries it issued before this field
        // existed. Historical inherited pictures pass the same bounded account
        // URL policy as the individual profile projection.
        const avatarVisible = publicFields.has("pfp");
        const avatar = avatarVisible
          ? toRosterMediaDescriptor(profile.pfp, {
            verseId,
            rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
          })
          : null;
        return [{
          subaccountId: Number(subaccount.id),
          ...(displayName ? { displayName } : {}),
          avatarAvailable: avatarVisible && hasMappableStoredProfileMedia(profile.pfp, {
            rendition: PROFILE_MEDIA_RENDITIONS.AVATAR,
          }),
          ...(avatar ? { avatar } : {}),
          role: role === "mod" ? "moderator" : role,
          membershipState: "active",
          isSelf: Number(membership.user_id) === actorUserId,
          presence: lastSeenAt
            ? { state: "active", expiresAt }
            : { state: "offline" },
          profileAvailability: displayName ? "available" : "narrow",
          profileIntent: {
            intent: "open_profile",
            target: { verseId, subaccountId: Number(subaccount.id) },
          },
        }];
      });

      const activeExpiries = [...latestPresence.values()]
        .map((lastSeenAt) => Date.parse(lastSeenAt) + CHANNEL_HUB_CONTEXT_LIMITS.PRESENCE_WINDOW_SECONDS * 1000)
        .filter((millis) => Number.isFinite(millis) && millis > nowMillis);
      const output = {
        version: CHANNEL_HUB_CONTEXT_VERSION,
        kind: "people",
        verseId,
        generatedAt,
        presenceWindowSeconds: CHANNEL_HUB_CONTEXT_LIMITS.PRESENCE_WINDOW_SECONDS,
        membershipCount,
        activePresence: {
          count: latestPresence.size,
          ...(activeExpiries.length
            ? { expiresAt: new Date(Math.min(...activeExpiries)).toISOString() }
            : {}),
        },
        members,
        nextCursor: hasMore && pageRows.length
          ? encodeChannelHubContextCursor({
              kind: "people",
              verseId,
              scope: "verse",
              anchor: String(pageRows.at(-1).id),
            })
          : null,
      };
      return channelHubPeopleContextSchema.parse(output);
    } catch (error) {
      if (error instanceof ChannelHubContextError) throw error;
      throw contextError(
        CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
        503,
        "Context is temporarily unavailable",
      );
    }
  }

  async function getMaterial({ verseId, actorUserId, roomId, channelId, cursor = null, limit }) {
    try {
      await requireChannelHubRuntime({ verseId, getRuntimeProjection });
      let authority;
      try {
        authority = await authorizeChannel({
          requestVerseId: verseId,
          actorUserId,
          roomId,
          channelId,
          action: "read",
          requireChannel: true,
        });
      } catch (error) {
        throw mapChatAuthorityError(error) || error;
      }
      const resourceContext = normalizeResourceContext({
        membership: authority.membership,
        role: authority.role,
        userId: actorUserId,
        verseAccessAllows: true,
      });
      const readSpec = applyResourceVisibilityFilter(resourceContext, {});
      const [verseLinksResult, channelLinksResult] = await Promise.all([
        model.listMaterialLinks({ verseId, scopeType: "verse", scopeId: null }),
        model.listMaterialLinks({ verseId, scopeType: "channel", scopeId: String(channelId) }),
      ]);
      const links = [
        ...assertCompleteBatch(
          verseLinksResult,
          CHANNEL_HUB_CONTEXT_LIMITS.MAX_PLACEMENT_SCAN_PER_SCOPE,
        ),
        ...assertCompleteBatch(
          channelLinksResult,
          CHANNEL_HUB_CONTEXT_LIMITS.MAX_PLACEMENT_SCAN_PER_SCOPE,
        ),
      ].filter((link) => (
        Number(link?.verse_id) === verseId
        && (
          (link.scope_type === "verse" && link.scope_id == null)
          || (link.scope_type === "channel" && String(link.scope_id) === String(channelId))
        )
        && UUID_RE.test(String(link?.resource_id || ""))
      ));
      const { page, hasMore } = pageAfter(links, cursor?.anchor ?? null, materialAnchor, limit);
      const resourceIds = [...new Set(page.map((link) => String(link.resource_id)))];
      const resourceRows = await resources.listResourcesForVerse({
        verseId,
        statuses: readSpec.statuses,
        allowedVisibilities: readSpec.allowedVisibilities,
        includeRemoved: false,
        resourceIds: resourceIds.length
          ? resourceIds
          : ["00000000-0000-0000-0000-000000000000"],
        limit: limit + 1,
      });
      if (!Array.isArray(resourceRows) || resourceRows.length > limit + 1) throw capacityError();
      const resourceById = new Map(resourceRows.map((resource) => [String(resource.id), resource]));
      const outputResources = page.flatMap((link) => {
        const resource = resourceById.get(String(link.resource_id));
        const kind = resourceKind(resource?.resource_type);
        if (
          !resource
          || !kind
          || Number(resource.verse_id) !== verseId
          || String(resource.status || "").toLowerCase() !== "active"
          || String(resource.moderation_status || "clean").toLowerCase() !== "clean"
          || !canViewResource(resourceContext, resource, link)
        ) return [];
        const effective = computeEffectiveAccess(resourceContext, resource, link);
        const title = boundedText(resource.title, 200) || "Untitled resource";
        const summary = boundedText(resource.description, 500);
        const fileBacked = new Set(["file", "image", "pdf"]).has(kind);
        const privateFile = fileBacked
          && String(resource.storage_access_mode || "public").toLowerCase() === "private";
        return [{
          resourceId: String(resource.id).toLowerCase(),
          kind,
          title,
          ...(summary ? { summary } : {}),
          ...(resource.mime_type ? { mediaType: boundedText(resource.mime_type, 128) } : {}),
          placement: link.scope_type === "channel"
            ? { scope: "channel", channelId }
            : { scope: "verse" },
          visibility: visibilityValue(effective.effectiveVisibility),
          access: {
            owner: "resource_core",
            available: true,
            requiresDeliberateOpen: true,
            fileAccess: fileBacked
              ? (privateFile ? "signed_private" : "public")
              : "not_file",
          },
          openIntent: {
            intent: "open_resource",
            target: { verseId, resourceId: String(resource.id).toLowerCase() },
          },
        }];
      });
      const output = {
        version: CHANNEL_HUB_CONTEXT_VERSION,
        kind: "material",
        verseId,
        roomId,
        channelId,
        generatedAt: now().toISOString(),
        resources: outputResources,
        nextCursor: hasMore && page.length
          ? encodeChannelHubContextCursor({
              kind: "material",
              verseId,
              scope: `${roomId}:${channelId}`,
              anchor: materialAnchor(page.at(-1)),
            })
          : null,
      };
      return channelHubMaterialContextSchema.parse(output);
    } catch (error) {
      if (error instanceof ChannelHubContextError) throw error;
      throw contextError(
        CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
        503,
        "Context is temporarily unavailable",
      );
    }
  }

  async function getReferences({ verseId, actorUserId, roomId, channelId, cursor = null, limit }) {
    try {
      await requireChannelHubRuntime({ verseId, getRuntimeProjection });
      try {
        await authorizeChannel({
          requestVerseId: verseId,
          actorUserId,
          roomId,
          channelId,
          action: "read",
          requireChannel: true,
        });
      } catch (error) {
        throw mapChatAuthorityError(error) || error;
      }
      const pins = assertCompleteBatch(
        await model.listChannelPins({ verseId, channelId }),
        CHANNEL_HUB_CONTEXT_LIMITS.MAX_REFERENCE_SCAN,
      ).filter((pin) => (
        Number(pin?.verse_id) === verseId
        && Number(pin?.channel_id) === channelId
        && pinId(pin?.id) != null
        && new Set(["message", "note", "rule"]).has(String(pin?.kind || "").toLowerCase())
        && isoTimestamp(pin?.pinned_at)
      ));
      const { page, hasMore } = pageAfter(pins, cursor?.anchor ?? null, referenceAnchor, limit);
      const messageIds = [...new Set(page
        .map((pin) => String(pin?.message_id || "").toLowerCase())
        .filter((id) => UUID_RE.test(id)))];
      const [messageResult, moderationResult] = await Promise.all([
        model.listPinnedMessages({ roomId, channelId, messageIds }),
        model.listModerationStates({ messageIds }),
      ]);
      const messages = assertCompleteBatch(messageResult, CHANNEL_HUB_CONTEXT_LIMITS.MAX_PAGE_SIZE);
      const moderation = assertCompleteBatch(
        moderationResult,
        CHANNEL_HUB_CONTEXT_LIMITS.MAX_PAGE_SIZE,
      );
      const messageById = new Map(messages.filter((message) => (
        Number(message?.room_id) === roomId
        && Number(message?.channel_id) === channelId
        && UUID_RE.test(String(message?.id || ""))
      )).map((message) => [String(message.id).toLowerCase(), message]));
      const moderationById = new Map(moderation.map((row) => [String(row.subject_id).toLowerCase(), row]));

      const references = page.map((pin) => {
        const id = pinId(pin.id);
        const kind = String(pin.kind).toLowerCase();
        const messageId = UUID_RE.test(String(pin.message_id || ""))
          ? String(pin.message_id).toLowerCase()
          : null;
        const message = messageId ? messageById.get(messageId) : null;
        const moderationState = messageId ? moderationById.get(messageId) : null;
        const restricted = kind === "message" && messageId && (
          !message
          || String(moderationState?.visibility_state || "visible").toLowerCase() !== "visible"
          || String(moderationState?.decision_state || "").toLowerCase() === "pending_review"
        );
        const title = boundedText(pin.title, 200);
        const excerpt = restricted
          ? ""
          : boundedText(
              kind === "message" && message
                ? message.content
                : pin.body,
              500,
            );
        const label = title || (
          kind === "rule" ? "Pinned rule"
            : kind === "note" ? "Pinned note"
              : "Pinned message"
        );
        return {
          id,
          kind,
          state: restricted ? "restricted" : "available",
          label,
          ...(excerpt ? { safeExcerpt: excerpt } : {}),
          pinnedAt: isoTimestamp(pin.pinned_at),
          openIntent: {
            intent: "open_reference",
            target: {
              verseId,
              roomId,
              channelId,
              referenceId: id,
              ...(!restricted && messageId && message ? { messageId } : {}),
            },
          },
        };
      });
      const output = {
        version: CHANNEL_HUB_CONTEXT_VERSION,
        kind: "references",
        verseId,
        roomId,
        channelId,
        generatedAt: now().toISOString(),
        references,
        nextCursor: hasMore && page.length
          ? encodeChannelHubContextCursor({
              kind: "references",
              verseId,
              scope: `${roomId}:${channelId}`,
              anchor: referenceAnchor(page.at(-1)),
            })
          : null,
      };
      return channelHubReferenceContextSchema.parse(output);
    } catch (error) {
      if (error instanceof ChannelHubContextError) throw error;
      throw contextError(
        CHANNEL_HUB_CONTEXT_ERROR_CODES.UNAVAILABLE,
        503,
        "Context is temporarily unavailable",
      );
    }
  }

  return Object.freeze({ getPeople, getMaterial, getReferences });
}

export const channelHubContextService = makeChannelHubContextService();

export const __test = Object.freeze({
  assertCompleteBatch,
  materialAnchor,
  referenceAnchor,
});
