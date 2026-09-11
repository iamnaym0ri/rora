#!/usr/bin/env node

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../../../../../..");
const repo = path.resolve(frontend, "..");
const backendAttachments = path.join(repo, "backend-logic/verseArch/channelHub/attachments");
const sendDir = path.resolve(here, "..");
const read = (file) => fs.readFileSync(file, "utf8");
const sources = (dir) => fs.readdirSync(dir).filter((name)=>name.endsWith(".js")).map((name)=>read(path.join(dir,name))).join("\n");
const frontendSend = sources(sendDir);
const backendSource = sources(backendAttachments);
const runtime = read(path.join(frontend,"src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx"));
const stageAdapter = read(path.join(frontend,"src/blocks/features/channel-hub/runtime/stageAdapter.js"));
const composer = read(path.join(frontend,"src/blocks/features/channel-hub/switchboard/SwitchboardComposerFrame.jsx"));
const controller = read(path.join(repo,"backend-logic/verseArch/verseController.js"));
const worker = read(path.join(repo,"backend-logic/verseArch/configCore/backgroundWorkers.js"));
const frozenMigrationPath = path.join(repo,"backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql");
const migration = read(path.join(repo,"backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a2_private_attachment_lifecycle.sql"));

const checks = [
  [crypto.createHash("sha256").update(read(frozenMigrationPath)).digest("hex") === "aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76", "R4A predecessor migration remains byte-frozen"],
  // R4B flips the two dormancy checks below (§16E/§16F): the reliable composer
  // is now mounted and the one-file attach control is real and controller-driven.
  [runtime.includes("useReliableComposer") && !runtime.includes("Private attachment staging is prepared for R4B but is not mounted yet"), "R4B: the reliable composer is mounted; the attachment-dormancy placeholder is removed"],
  [composer.includes("disabled={!canAttach}") && composer.includes("actions.selectFiles") && composer.includes("fileInputRef"), "R4B: composer wires a real one-file attach control (hidden native input) to the controller"],
  [stageAdapter.includes("mapCommittedAttachment") && stageAdapter.includes("access?.available") && !stageAdapter.includes("raw.attachments["), "R4B: the stage projects the sanctioned committed attachment descriptor (UUID id + available access) and no legacy/media URL"],
  [!frontendSend.includes("localStorage") && !frontendSend.includes("sessionStorage"), "File and staging state remain memory-only"],
  [!frontendSend.includes("supabase") && !frontendSend.includes("createClient"), "browser never gains direct storage authority"],
  [(frontendSend.match(/channel-hub\/attachments\/stage/g)||[]).length === 1, "one browser staging endpoint exists"],
  [!backendSource.includes("mediaUpload") && !backendSource.includes("getPublicUrl") && !backendSource.includes("/uploads/"), "private uploader has no public or local permanent fallback"],
  [backendSource.includes("SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET") && backendSource.includes("PRIVATE_STORAGE_NOT_CONFIGURED"), "private bucket provisioning fails closed"],
  [!backendSource.includes("console.log") && !backendSource.includes("console.error"), "attachment production modules use repository logging"],
  [controller.includes("channelHubAttachmentRoutes") && controller.includes("channelHubReliableSendRoutes"), "additive stage/access and reliable-send routes coexist"],
  [worker.includes("CHANNEL_HUB_ATTACHMENT_CLEANUP_ENABLED") === false && backendSource.includes("CHANNEL_HUB_ATTACHMENT_CLEANUP_ENABLED"), "cleanup flag is owned by its worker and defaults off"],
  [migration.includes("FOR UPDATE SKIP LOCKED") && migration.includes("LIMIT p_limit"), "cleanup claiming is bounded and leased"],
  [migration.includes("status='committed'") && migration.includes("committed_message_id"), "commit state is a durable cleanup fence"],
  [migration.includes("DROP FUNCTION IF EXISTS public.apply_channel_hub_message_send") && migration.includes("p_attachment_stage_id uuid DEFAULT NULL"), "obsolete send overload is removed and text callers retain a default"],
  [migration.includes("FORCE ROW LEVEL SECURITY") && migration.includes("REVOKE ALL ON TABLE"), "both lifecycle ledgers are force-RLS and backend-only"],
];

for (const [condition,message] of checks) assert.ok(condition,message);
process.stdout.write(`${checks.length} passed, 0 failed\n`);
