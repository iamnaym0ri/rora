#!/usr/bin/env node

// R4A wrote this gate to prove the reliable-send lane was DORMANT (unmounted,
// excluded from the bundle, composer honestly unavailable). R4B intentionally
// ends that dormancy: it mounts exactly one controller through the Switchboard
// branch and drives the composer from real controller controls. Per the R4B
// brief §16E/§16F the four dormancy checks below are flipped to their mounted
// truth (each marked "R4B:") and the "no timer" check is narrowed to the
// behavior-authority controller so the bounded Retry-After countdown is allowed
// while a poller/auto-retry stays forbidden. All safety invariants are retained.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../../../../../..");
const repo = path.resolve(frontend, "..");
const sendDir = path.resolve(here, "..");
const distAssets = path.join(frontend, "dist/assets");

function read(file) {
  return fs.readFileSync(file, "utf8");
}

const productSendFiles = fs.readdirSync(sendDir)
  .filter((name) => name.endsWith(".js"))
  .map((name) => path.join(sendDir, name));
const sendSource = productSendFiles.map(read).join("\n");
const runtime = read(path.join(frontend, "src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx"));
const runtimeBarrel = read(path.join(frontend, "src/blocks/features/channel-hub/runtime/index.js"));
const composer = read(path.join(frontend, "src/blocks/features/channel-hub/switchboard/SwitchboardComposerFrame.jsx"));
const legacyChat = read(path.join(frontend, "src/blocks/features/chatBlock.jsx"));
const backendController = read(path.join(repo, "backend-logic/verseArch/verseController.js"));
const reliableRoutes = read(path.join(repo, "backend-logic/verseArch/channelHub/send/reliableSendRoutes.js"));
const migration = read(path.join(repo, "backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql"));
const controllerSource = read(path.join(sendDir, "reliableSendController.js"));
const sessionSource = read(path.join(sendDir, "composerSession.js"));
const productionBundle = fs.existsSync(distAssets)
  ? fs.readdirSync(distAssets)
      .filter((name) => name.endsWith(".js"))
      .map((name) => read(path.join(distAssets, name)))
      .join("\n")
  : "";

const checks = [
  [(runtime.match(/useReliableComposer\(/g) || []).length === 1 && runtime.includes("./send/useReliableComposer"), "R4B: SwitchboardRuntime mounts exactly one reliable composer controller"],
  [!runtimeBarrel.includes("./send"), "live runtime barrel does not import/export R4A send (mounting is via the explicit hook, not the barrel)"],
  [productionBundle.length === 0 || productionBundle.includes("channel-hub/messages/send"), "R4B: the reliable-send transport now enters the production bundle through the one Switchboard branch"],
  [!runtime.includes("prepared for R4B but is not mounted yet") && runtime.includes("{ composer, actions: composerActions }"), "R4B: the honest-dormancy placeholder is gone; composer state derives from the mounted controller view model"],
  [composer.includes("disabled={!canSend}") && composer.includes("disabled={!canAttach}") && composer.includes("actions.send") && !composer.includes("axios") && !composer.includes("randomUUID"), "R4B: composer activation derives from real controller controls/actions and never calls a transport or generates identity"],
  [!sendSource.includes("localStorage") && !sendSource.includes("sessionStorage"), "send state is memory-only"],
  [!sendSource.includes("supabase") && !sendSource.includes("createClient"), "browser send adds no direct Supabase/storage access"],
  [!controllerSource.includes("setInterval"), "the reliable-send controller (behavior authority) adds no polling interval; the Phase 6 deadline only cancels a pending request"],
  [/setIntervalImpl\(\s*\(\)\s*=>\s*\{[\s\S]{0,120}refreshTime\(\)[\s\S]{0,40}\}/.test(sessionSource) && !/setIntervalImpl\([\s\S]{0,160}controller\.(send|retry)\(/.test(sessionSource), "R4B: the composer countdown timer only refreshes the Retry-After display; it never auto-sends or auto-retries"],
  [!sendSource.includes("console.log") && !sendSource.includes("console.error"), "production send modules add no console logging"],
  [(sendSource.match(/channel-hub\/messages\/send[`"']/g) || []).length === 1, "one reliable browser transport endpoint exists"],
  [legacyChat.includes('roomFailure.send(') && read(path.join(frontend, "src/platform/roomOperations.js")).includes("http.post('/verses/chat/send'") && legacyChat.includes("const send = async () =>"), "legacy sender remains reachable"],
  [backendController.includes("channelHubReliableSendRoutes") && backendController.includes('router.post("/chat/send"'), "additive reliable and legacy routes coexist"],
  [reliableRoutes.includes("declareRoute") && reliableRoutes.includes('classification: "auth_only"'), "new Verse route is registered auth-only"],
  [migration.includes("apply_channel_hub_message_send") && migration.includes("pg_advisory_xact_lock"), "database wrapper owns atomic duplicate serialization"],
  [migration.includes("ENABLE ROW LEVEL SECURITY") && migration.includes("FORCE ROW LEVEL SECURITY"), "receipt ledger is force-RLS"],
  [migration.includes("REVOKE ALL ON TABLE public.channel_hub_send_receipts FROM PUBLIC"), "receipt table is not a client API"],
];

for (const [condition, message] of checks) assert.ok(condition, message);
process.stdout.write(`${checks.length} passed, 0 failed\n`);
