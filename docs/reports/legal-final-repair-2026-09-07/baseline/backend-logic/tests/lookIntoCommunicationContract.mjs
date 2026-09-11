import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  buildCommunicationTargetId,
  LOOK_INTO_MEDIUM,
  resolveLookIntoCommunicationProfile,
} from "../roraArch/contracts/lookIntoCommunicationContract.js";
import { buildLookIntoSummary } from "../roraArch/contracts/lookIntoContract.js";

const channel = resolveLookIntoCommunicationProfile({ recipeKey: "channel_hub" });
assert.equal(channel.medium, LOOK_INTO_MEDIUM.CHANNEL);
assert.equal(channel.participationRule, "viewer_sent_message");

const reader = resolveLookIntoCommunicationProfile({ recipeKey: "reader" });
assert.equal(reader.medium, LOOK_INTO_MEDIUM.WORK_DISCUSSION);
assert.equal(reader.nativeRendererId, "ReaderDiscussion");

const showcase = resolveLookIntoCommunicationProfile({ recipeKey: "showcase_wall" });
assert.equal(showcase.medium, LOOK_INTO_MEDIUM.WORK_DISCUSSION);
assert.equal(showcase.nativeRendererId, "ShowcaseDiscussion");

const unknown = resolveLookIntoCommunicationProfile({ recipeKey: "future_social_recipe" });
assert.equal(unknown.medium, LOOK_INTO_MEDIUM.NONE, "unknown self recipes must not inherit DMs");
assert.equal(unknown.adapterId, null);

const predefined = resolveLookIntoCommunicationProfile({ recipeKey: null, isPredefined: true });
assert.equal(predefined.medium, LOOK_INTO_MEDIUM.DIRECT_MESSAGE);
assert.equal(buildCommunicationTargetId("channel", 9), "channel:9");
assert.equal(buildCommunicationTargetId("bad:kind", 9), null);

const summary = buildLookIntoSummary({
  verseKey: "aesthetic_club",
  verseName: "Reading Room",
  subaccountId: 44,
  verseId: 81,
  slug: "reading-room",
  recipeKey: "reader",
  nativeFontFamily: '"Cormorant Garamond", Georgia, serif',
  communicationModel: reader,
  targets: [{
    targetId: "work:300",
    surfaceKind: LOOK_INTO_MEDIUM.WORK_DISCUSSION,
    workId: "300",
    title: "The Left Hand of Darkness",
    capabilities: { canPreview: true, canReply: true, canSendMedia: false },
  }],
});
assert.deepEqual(summary.navTarget, {
  verseKey: "aesthetic_club",
  surface: "discussion",
  params: { workId: "300" },
});
assert.equal(summary.nativeFontFamily, '"Cormorant Garamond", Georgia, serif');
// Security wiring audit: discovery may identify targets, but native reads and
// writes must remain on the recipe authorities instead of a generic bypass.
const servicePath = fileURLToPath(new URL("../roraArch/services/lookIntoCommunicationService.js", import.meta.url));
const frontendPath = fileURLToPath(new URL("../../rora-frontend/src/main/messages/lib/lookIntoCommunication.js", import.meta.url));
const reliableTransportPath = fileURLToPath(new URL("../../rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js", import.meta.url));
const accessHookPath = fileURLToPath(new URL("../../rora-frontend/src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js", import.meta.url));
const messagesSectionPath = fileURLToPath(new URL("../../rora-frontend/src/main/messages/MessagesSection.jsx", import.meta.url));
const nativeConversationPath = fileURLToPath(new URL("../../rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx", import.meta.url));
const normalizePath = fileURLToPath(new URL("../../rora-frontend/src/main/messages/lib/messageNormalize.js", import.meta.url));
const [
  serviceSource,
  frontendSource,
  reliableTransportSource,
  accessHookSource,
  messagesSectionSource,
  nativeConversationSource,
  normalizeSource,
] = await Promise.all([
  readFile(servicePath, "utf8"),
  readFile(frontendPath, "utf8"),
  readFile(reliableTransportPath, "utf8"),
  readFile(accessHookPath, "utf8"),
  readFile(messagesSectionPath, "utf8"),
  readFile(nativeConversationPath, "utf8"),
  readFile(normalizePath, "utf8"),
]);
for (const required of [
  "evaluateChannelHubReadCandidates",
  "resolveChannelPostingRestriction",
  "filterVerseChatMessages",
  "listReaderDiscussion",
  "listShowcaseDiscussion",
  '.eq("verse_id", String(verseId))',
]) {
  assert.ok(serviceSource.includes(required), `missing native authority boundary: ${required}`);
}
for (const required of [
  '"/verses/chat/messages"',
  "createReliableSendTransport",
  "createHubSendAction",
  "downloadGifAsFile",
  "/discussion",
  "/channels/",
]) {
  assert.ok(frontendSource.includes(required), `missing native route reuse: ${required}`);
}
assert.ok(!frontendSource.includes('client.post("/verses/chat/send"'), "Look Into must not use the legacy Channel Hub media lane");
assert.ok(reliableTransportSource.includes("/channel-hub/attachments/stage"));
assert.ok(reliableTransportSource.includes("/channel-hub/messages/send"));
assert.ok(messagesSectionSource.includes("useAttachmentAccess"));
assert.ok(messagesSectionSource.includes("attachmentAccess={lookIntoAttachmentAccess}"));
assert.ok(accessHookSource.includes("ready: !!key && readyKey === String(key)"));
assert.ok(nativeConversationSource.includes("accessReady && attachmentId"));
assert.ok(frontendSource.includes("export function flattenWorkDiscussion"));
assert.ok(frontendSource.includes('rootId: String(root.id)'));
assert.ok(normalizeSource.includes("target?.threadId || target?.targetId"));
assert.ok(normalizeSource.includes("instanceKey"));
assert.ok(normalizeSource.includes("nativeFontFamily"));
assert.ok(normalizeSource.includes("item.mimeType"), "canonical attachment MIME must survive Look Into normalization");

console.log("look-into communication contract: ok");
