// PLATFORM-SWEEP release 2.2, CS6-PRESEND-1 (contract cs6-presend): every route, rule and limit the contract
// cites for staging on selection is pinned to the code here, so the contract cannot drift from what the server
// does. Source assertions only (the staging handlers themselves are covered by their own suites).
import fs from "node:fs";
import { describe, expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const contract = JSON.parse(fs.readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/cs6-presend-contract.json", import.meta.url), "utf8"));
const main = read("roraArch/mainController.js");

describe("cs6-presend contract pins", () => {
  test("version, and the surfaces the contract calls existing vs not pre-staged", () => {
    expect(contract.version).toBe("cs6-presend-2026-11-01.3");
    // .3 (PS-FUNC-API-066): rooms and posts are pre-staged by composer-stage-2026-11-01.1; nothing is left unstaged.
    expect(Object.entries(contract.surfaces).filter(([, s]) => s.existing).map(([k]) => k)).toEqual(["main_dm", "look_into", "channel_hub", "showcase_work", "native_verse_room", "posts"]);
    expect(Object.entries(contract.surfaces).filter(([, s]) => !s.existing).map(([k]) => k)).toEqual([]);
  });

  test("Main DM: stage, status and commit routes exist as cited, behind requireAuth", () => {
    expect(main).toMatch(/router\.post\('\/messages\/threads\/:threadId\/uploads\/:operationId\/:slot', requireAuth,/);
    expect(main).toMatch(/router\.post\('\/messages\/threads\/:threadId\/uploads\/:operationId\/:slot\/status', requireAuth,/);
    expect(main).toMatch(/router\.post\('\/messages\/send-staged', requireAuth,/);
    expect(read("roraArch/schemas/sendMessageSchema.js")).toMatch(/sendStagedMessageSchema = sendMessageSchema\.extend\(\{\s*stagedAttachments: messageStagedAttachmentsSchema/);
  });

  test("Main DM stage identity: account + thread + operation + slot, server-computed sha256, 5 slots, no slot reuse, refused after commit or cancel", () => {
    const svc = read("roraArch/services/mainMessageAttachments.js");
    expect(svc).toMatch(/const folder = `main\/messages\/\$\{thread\}\/\$\{actor\}\/staged-v1\/\$\{id\}`;/);
    expect(svc).toMatch(/key: sha\(JSON\.stringify\(\[actor, 'owned', folder, attempt\]\)\)/);
    expect(svc).toMatch(/sha\(file\.buffer\) !== source\.sha256/);
    expect(svc).toMatch(/throw mediaError\('media_upload_key_conflict'\)/);
    expect(svc).toMatch(/failure\(409, 'operation_already_committed'\)/);
    expect(svc).toMatch(/operationTombstoned\(target\)\) throw mediaError\('operation_cancelled'\)/);
    const schema = read("roraArch/schemas/messageAttachmentSchema.js");
    expect(schema).toMatch(/export const MESSAGE_ATTACHMENT_MAX_FILES = 5;/);
    expect(schema).toMatch(/new Set\(items\.map\(item => item\.slot\)\)\.size === items\.length/);
  });

  test("Look Into: stage/status/commit routes exist and the uploadId IS the send operation id", () => {
    expect(main).toMatch(/router\.post\('\/messages\/look-into\/:verseKey\/threads\/:threadId\/uploads\/:uploadId\/:slot', requireAuth,/);
    expect(main).toMatch(/router\.post\('\/messages\/look-into\/:verseKey\/threads\/:threadId\/uploads\/:uploadId\/:slot\/status', requireAuth,/);
    expect(main).toMatch(/router\.post\('\/messages\/look-into\/operations\/:operationId\/send', requireAuth,/);
    expect(read("roraArch/services/stagedLookIntoMessage.js")).toMatch(/lookIntoStageBinding\(\{ \.\.\.operation\.target, userId: operation\.userId \}, operation\.id, item\.slot\)/);
  });

  test("Channel Hub and Showcase keep their own selection-time staging routes", () => {
    expect(read("verseArch/channelHub/attachments/attachmentRoutes.js")).toMatch(/CHANNEL_HUB_ATTACHMENT_STAGE_ROUTE = "\/:id\/channel-hub\/attachments\/stage"/);
    expect(read("verseArch/recipes/showcaseRoutes.js")).toMatch(/"\/:id\/showcase\/media",/);
  });

  test("L1 runs when the stage is stored: the shared staging and the Hub stage both call admitKnownContent", () => {
    expect(read("shared/stagedMediaUpload.js")).toMatch(/const known = await admitKnownContent\(\{/);
    expect(read("verseArch/channelHub/attachments/attachmentService.js")).toMatch(/known = await admitKnownContent\(\{/);
  });

  test("disposal: a stage lives 24 hours, cleaned records go 30 days later; the L2 answer is kept per owner by content", () => {
    const stages = read("scripts/sql/2026-09-10_user_media_staging.sql");
    expect(stages).toMatch(/expires_at timestamptz NOT NULL DEFAULT clock_timestamp\(\)\+interval '24 hours'/);
    expect(stages).toMatch(/DELETE FROM media_upload_stages WHERE status='cleaned' AND expires_at<clock_timestamp\(\)-interval '30 days'/);
    const cache = read("scripts/sql/MEDIA_SAFETY_2026-10-06_11_screening_results.sql");
    expect(cache).toMatch(/PRIMARY KEY \(sha256, capability, provider, model, rendition_version, owner_user_id\)/);
    expect(cache).toMatch(/limits\s*\n?--\s*reuse to 30 days|reuse to 30 days/);
  });

  test("part B (.2): the prescreen is queued from both stage writers, on the two surfaces migration 23 accepts; Showcase starts its own L2 at selection", () => {
    expect(contract.partB_prescreen.state).toMatch(/^BUILT /);
    // Owner decision, 25 Nov 2026 (#2834): DM stages (message_stage) are L1-only and queue no prescreen.
    expect(read("shared/stagedMediaUpload.js")).not.toMatch(/enqueueMediaPrescreen\(/);
    expect(read("verseArch/channelHub/attachments/attachmentService.js")).toMatch(/surface: "channel_hub", stageExpiresAt: stage\.expiresAt/);
    const migration = read("scripts/sql/PLATFORM_SWEEP_2026-11-01_23_media_prescreen.sql");
    expect(migration).toMatch(/CHECK \(surface IN \('message_stage', 'channel_hub'\)\)/);
    expect(migration).toMatch(/CONSTRAINT media_prescreen_jobs_owner_sha_key UNIQUE \(owner_user_id, sha256\)/);
    expect(read("mediaArch/prescreen/enqueuePrescreen.js")).toMatch(/PRESCREEN_SURFACES = Object\.freeze\(new Set\(\["message_stage", "channel_hub"\]\)\)/);
    const resources = read("verseArch/resources/verseResourceService.js");
    expect(read("verseArch/recipes/showcaseRuntimeService.js")).toMatch(/const result = await createProfileImageResource\(/);
    expect(resources).toMatch(/const admission = await admitCreatedResource\(\{ resource: inserted\.resource, loaded, file, storage, db \}\);/);
    expect(resources).toMatch(/moderation_status: storage\?\.storage_object_key && !trustedRepoAsset \? RESOURCE_HELD_STATUS : "clean",/);
  });

  test("rooms and posts are not pre-staged in 2.2: they upload at Send (multipart)", () => {
    const verse = read("verseArch/verseController.js");
    expect(verse).toMatch(/router\.post\("\/chat\/send", requireAuth, rateLimit\("vchat", 60, 60\), uploadChat\.array\("attachments"/);
    expect(main).toMatch(/router\.post\("\/content\/create", requireAuth, rateLimit\("create", 60, 10\), upload\.array\("media"\)/);
  });
});
