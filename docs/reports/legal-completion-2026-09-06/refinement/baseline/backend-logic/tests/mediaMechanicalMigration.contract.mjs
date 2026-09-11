// RORA MEDIA GATEWAY — MECHANICAL PAYLOAD MIGRATION CONTRACT
// ============================================================================
// Pure response/persistence contract proof for the broad mechanical pass.
// No database, Storage, or network access. The frozen media-gateway contract
// remains covered by mediaGateway.contract.mjs; this file proves that the
// payload families assigned to this migration actually consume that contract.

import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");

process.env.SUPABASE_URL = "https://storage.example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
process.env.SUPABASE_MEDIA_BUCKET = "rora-media";
process.env.RORA_TRUSTED_STORAGE_ORIGINS = "https://legacy-storage.example.invalid";
process.env.RORA_MEDIA_REFERENCE_SECRET = "media-mechanical-contract-secret";
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.invalid";

const projection = await import("../mediaArch/mediaProjection.js");
const verse = await import("../verseArch/verseService.js");
const messaging = await import("../roraArch/services/messagingService.js");
const lookInto = await import("../roraArch/services/lookIntoService.js");
const saved = await import("../roraArch/services/savedContentService.js");

globalThis.window = { location: { origin: "https://api.rora.invalid" } };
const attachmentSave = await import("../../rora-frontend/src/components/threadActions/attachmentSave.js");

const STORAGE = "https://storage.example.invalid";
const KEY = "users/17/media/key-wins.jpg";
const STORED = `${STORAGE}/storage/v1/object/public/rora-media/${KEY}`;
const STALE = "https://retired-storage.example.invalid/storage/v1/object/public/rora-media/stale.jpg";
const GIPHY = "https://media.giphy.com/media/abc/giphy.gif";
const LOCAL = "https://api.rora.invalid/uploads/chat/local-image.png";

let passed = 0;
const failures = [];

function check(label, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${label} — ${error?.message || error}`);
  }
}

async function checkAsync(label, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${label} — ${error?.message || error}`);
  }
}

function source(relative) {
  return readFileSync(resolve(REPO, relative), "utf8");
}

function assertGatewayUrl(value, label = "media URL") {
  assert.match(String(value), /^https:\/\/api\.rora\.invalid\/media\/v1\/o\//, label);
  assert.equal(String(value).includes("storage.example.invalid"), false, label);
  assert.equal(String(value).includes("/storage/v1/object/"), false, label);
}

function assertNoStorageLeak(payload) {
  const wire = JSON.stringify(payload);
  assert.equal(wire.includes("storage.example.invalid"), false, wire);
  assert.equal(wire.includes("retired-storage.example.invalid"), false, wire);
  assert.equal(wire.includes("/storage/v1/object/"), false, wire);
}

check("§1 Verse posts project from durable identity before stale URLs", () => {
  const projected = verse.projectVersePostForResponse({
    id: 41,
    media: [{ url: STALE, storagePath: KEY, kind: "image" }],
  });
  assertGatewayUrl(projected.media[0].url);
  assertNoStorageLeak(projected);
});

check("§2 board covers project from their object key and hide the internal projection alias", () => {
  const projected = verse.projectVerseBoardForResponse({
    id: 8,
    displayImageUrl: STALE,
    coverStoragePath: "boards/8/cover.png",
  });
  assertGatewayUrl(projected.displayImageUrl);
  assert.equal("coverStoragePath" in projected, false);
  assertNoStorageLeak(projected);
});

check("§3 Main attachments project key-first in both top-level and metadata shapes", () => {
  const attachment = { url: STALE, storageProvider: "supabase", storageObjectKey: KEY };
  const projected = messaging.projectMainMessageForResponse({
    id: 3,
    attachments: [attachment],
    meta: { attachments: [attachment] },
  });
  assertGatewayUrl(projected.attachments[0].url);
  assertGatewayUrl(projected.meta.attachments[0].url);
  assertNoStorageLeak(projected);
});

check("§4 Verse DM and chat messages prefer their durable snake-case identity", () => {
  const projected = verse.projectVerseMessageForResponse({
    id: 9,
    media_url: STALE,
    media_storage_provider: "supabase",
    media_storage_bucket: "rora-media",
    media_storage_object_key: KEY,
  });
  assertGatewayUrl(projected.media_url);
  assertNoStorageLeak(projected);
});

check("§5 Look Into messages project the message-level durable identity into attachments", () => {
  const projected = lookInto.projectLookIntoMessageForResponse({
    id: 10,
    thread_id: 2,
    sender_subaccount_id: 5,
    content: "hello",
    media_url: STALE,
    media_type: "image",
    media_storage_provider: "supabase",
    media_storage_bucket: "rora-media",
    media_storage_object_key: KEY,
    created_at: "2026-08-30T00:00:00.000Z",
    sender: { profiledata: {} },
  });
  assertGatewayUrl(projected.attachments[0].url);
  assertNoStorageLeak(projected);
});

check("§6 saved-content snapshots recurse through nested key-backed media", () => {
  const projected = saved.projectSavedMediaSnapshot({
    hero: { url: STALE, storageBucket: "rora-media", storageObjectKey: KEY },
    gallery: [{ url: STORED }],
  });
  assertGatewayUrl(projected.hero.url);
  assertGatewayUrl(projected.gallery[0].url);
  assertNoStorageLeak(projected);
});

check("§7 provider and local-fallback media remain byte-for-byte URL compatible", () => {
  const provider = messaging.projectMainAttachmentForResponse({
    url: GIPHY,
    type: "gif",
    storageProvider: "giphy",
    storageObjectKey: "not-a-rora-object.gif",
  });
  const local = verse.projectVerseMessageForResponse({
    mediaUrl: LOCAL,
    storageProvider: "local",
    storageObjectKey: "uploads/chat/local-image.png",
  });
  assert.equal(provider.url, GIPHY);
  assert.equal(local.mediaUrl, LOCAL);
});

check("§8 projected media canonicalizes back to the durable stored URL on write", () => {
  const outward = projection.projectMediaUrl(STORED);
  assertGatewayUrl(outward);
  assert.equal(projection.canonicalizeMediaUrl(outward), STORED);
  assert.deepEqual(
    projection.canonicalizeMediaDeep({ media: [{ url: outward }, { url: GIPHY }] }),
    { media: [{ url: STORED }, { url: GIPHY }] },
  );
});

check("§8a repeated object references stay projected in every response position", () => {
  const shared = { pfp: STORED };
  const projected = projection.projectMediaDeep({
    joined: [{ profile: shared }],
    subaccounts: [{ profile: shared }],
  });

  assertGatewayUrl(projected.joined[0].profile.pfp);
  assertGatewayUrl(projected.subaccounts[0].profile.pfp);
  assert.equal(projected.joined[0].profile, projected.subaccounts[0].profile);
  assertNoStorageLeak(projected);

  const canonical = projection.canonicalizeMediaDeep({
    joined: [{ profile: projected.joined[0].profile }],
    subaccounts: [{ profile: projected.joined[0].profile }],
  });
  assert.equal(canonical.joined[0].profile.pfp, STORED);
  assert.equal(canonical.subaccounts[0].profile.pfp, STORED);
  assert.equal(canonical.joined[0].profile, canonical.subaccounts[0].profile);
});

check("§9 every assigned API family has an explicit response projection seam", () => {
  const seams = [
    ["backend-logic/verseArch/verseService.js", /posts:\s*visiblePosts\.map\(projectVersePostForResponse\)/],
    ["backend-logic/verseArch/verseService.js", /boards:\s*boardsWithVisibleItems\.map\(projectVerseBoardForResponse\)/],
    ["backend-logic/verseArch/verseService.js", /messages:\s*filtered\.map\(projectVerseMessageForResponse\)/],
    ["backend-logic/verseArch/verseService.js", /messages:\s*filteredChat\.map\(projectVerseMessageForResponse\)/],
    ["backend-logic/roraArch/services/messagingService.js", /messages:\s*filtered\.map\(projectMainMessageForResponse\)/],
    ["backend-logic/roraArch/services/lookIntoService.js", /projectLookIntoMessageForResponse/],
    ["backend-logic/roraArch/services/inboxService.js", /events:\s*projectMediaDeep\(result\.events\)/],
    ["backend-logic/roraArch/services/socialService.js", /notification:\s*projectMediaDeep/],
    ["backend-logic/roraArch/services/savedContentService.js", /mediaSnapshot:\s*projectSavedMediaSnapshot/],
    ["backend-logic/roraArch/services/friendActivityService.js", /return projectMediaDeep\(\{ recentActivity/],
    ["backend-logic/shareArch/shareService.js", /return projectMediaDeep\([\s\S]*assertShareTargetNotContained/],
    ["backend-logic/roraArch/mainController.js", /json\(projectMediaDeep\(\{ user: req\.session\.user \}\)\)/],
    ["backend-logic/roraArch/mainController.js", /json\(projectMediaDeep\(data\)\)/],
    ["backend-logic/roraArch/services/contentDeliveryService.js", /json\(projectMediaDeep\(\{[\s\S]*packets: filteredPackets/],
    ["backend-logic/roraArch/services/friendsCornerService.js", /json\(projectMediaDeep\(\{ friends \}\)\)/],
    ["backend-logic/roraArch/services/overviewService.js", /json\(projectMediaDeep\(\{[\s\S]*buildPollPayload/],
    ["backend-logic/roraArch/services/subaccountContentService.js", /json\(projectMediaDeep\(\{[\s\S]*profileData: sa\.profiledata/],
    ["backend-logic/roraArch/services/verseHubService.js", /json\(projectMediaDeep\(\{[\s\S]*message: "Verse hub fetched"/],
    ["backend-logic/verseArch/verseService.js", /json\(projectMediaDeep\(\{[\s\S]*targetSubAccId: target\.id/],
  ];
  for (const [file, pattern] of seams) {
    assert.match(source(file), pattern, file);
  }
});

check("§10 browser-originated media is canonicalized at shared persistence boundaries", () => {
  const boundaries = [
    ["backend-logic/verseArch/verseService.js", /out\.push\(canonicalizeMediaDeep\(m\)\)/],
    ["backend-logic/verseArch/verseService.js", /canonicalizeMediaUrl\(String\(rawMediaUrl/],
    ["backend-logic/roraArch/services/messagingService.js", /const baseMeta = canonicalizeMediaDeep/],
    ["backend-logic/roraArch/services/savedContentService.js", /media_snapshot:\s*canonicalizeMediaDeep/],
    ["backend-logic/roraArch/models/inboxModel.js", /nav_target:\s*canonicalizeMediaDeep/],
    ["backend-logic/roraArch/services/socialService.js", /const senderPfp = canonicalizeMediaUrl/],
  ];
  for (const [file, pattern] of boundaries) {
    assert.match(source(file), pattern, file);
  }

  for (const file of [
    "rora-frontend/src/blocks/features/discoveryLoopBlock.jsx",
    "rora-frontend/src/blocks/features/collectionAtlasBlock.jsx",
    "rora-frontend/src/blocks/features/discovery-loop/DiscoveryLoopComposer.jsx",
    "rora-frontend/src/blocks/features/collection-atlas/AtlasComposer.jsx",
  ]) {
    assert.match(source(file), /\/verses\/aesthetic\/posts\/update/, file);
  }
});

check("§11 the download fallback opts into attachment disposition only for Rora media", () => {
  assert.equal(
    attachmentSave.publicMediaDownloadUrl("https://api.rora.invalid/media/v1/o/a.b?v=7"),
    "https://api.rora.invalid/media/v1/o/a.b?v=7&dl=1",
  );
  assert.equal(attachmentSave.publicMediaDownloadUrl(GIPHY), GIPHY);
  assert.equal(
    attachmentSave.publicMediaDownloadUrl("https://evil.example/media/v1/o/a.b"),
    "https://evil.example/media/v1/o/a.b",
  );
});

check("§12 share projection happens after the existing containment decision", () => {
  const shareSource = source("backend-logic/shareArch/shareService.js");
  assert.match(
    shareSource,
    /return projectMediaDeep\(\s*await assertShareTargetNotContained\(await resolveShareTarget/,
  );
});

await checkAsync("§13 serialized HTTP payloads contain no Storage host or object path", async () => {
  const payload = {
    posts: [verse.projectVersePostForResponse({ media: [{ url: STORED }] })],
    boards: [verse.projectVerseBoardForResponse({ displayImageUrl: STALE, coverStoragePath: KEY })],
    messages: [messaging.projectMainMessageForResponse({
      attachments: [{ url: STALE, storageBucket: "rora-media", storageObjectKey: KEY }],
    })],
    provider: messaging.projectMainAttachmentForResponse({ url: GIPHY, storageProvider: "giphy" }),
  };
  const server = http.createServer((_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(payload));
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/assigned-media`);
    assert.equal(response.status, 200);
    const wire = await response.text();
    assert.equal(wire.includes("storage.example.invalid"), false, wire);
    assert.equal(wire.includes("retired-storage.example.invalid"), false, wire);
    assert.equal(wire.includes("/storage/v1/object/"), false, wire);
    assert.equal(wire.includes(GIPHY), true, "provider URL survives the API wire unchanged");
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

if (failures.length) {
  console.error(`media mechanical contract: ${failures.length} failure(s), ${passed} passed`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`media mechanical contract: ${passed} passed`);
}
