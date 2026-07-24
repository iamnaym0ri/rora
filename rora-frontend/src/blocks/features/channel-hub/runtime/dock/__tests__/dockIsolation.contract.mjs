#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../../../../../..");
const read = (relative) => fs.readFileSync(path.join(frontend, relative), "utf8");

const controller = read("src/blocks/features/channel-hub/runtime/dock/liveDockController.js");
const hook = read("src/blocks/features/channel-hub/runtime/dock/useLiveDock.js");
const runtime = read("src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx");
const shell = read("src/blocks/features/channel-hub/switchboard/SwitchboardShell.jsx");
const dock = read("src/blocks/features/channel-hub/switchboard/SwitchboardLiveDock.jsx");

for (const [label, source] of [["controller", controller], ["hook", hook]]) {
  assert.doesNotMatch(source, /setInterval|setTimeout|requestAnimationFrame/);
  assert.doesNotMatch(source, /addEventListener|ResizeObserver|IntersectionObserver|WebSocket|EventSource/);
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|history\.|location\./);
  assert.doesNotMatch(source, /mark[_A-Za-z]*read|heartbeat|presence.*(join|write|upsert)/i);
  assert.doesNotMatch(source, /composer|sendMessage|attachment.*upload/i);
  assert.ok(source.length > 0, `${label} source loaded`);
}

assert.equal((runtime.match(/useLiveDock\(/g) || []).length, 1);
assert.match(runtime, /wallGeneratedAt:\s*wall\?\.generatedAt/);
assert.match(runtime, /wallLifecycle/);
assert.equal((shell.match(/new ResizeObserver/g) || []).length, 1);
assert.match(shell, /--sbw-dock-capable/);
assert.doesNotMatch(dock, /textarea|contentEditable|type=["']file["']/);
assert.doesNotMatch(dock, /onOpenAttachment|onSend|onReact|onDelete|onEdit/);
assert.match(dock, /<aside/);
assert.match(dock, /aria-labelledby/);
assert.match(dock, /Open in Stage/);
assert.match(dock, /Viewing here keeps unread intact/);

const distAssets = path.join(frontend, "dist/assets");
assert.ok(fs.existsSync(distAssets), "production dist must exist; run npm run build first");
const bundle = fs.readdirSync(distAssets)
  .filter((entry) => entry.endsWith(".js"))
  .map((entry) => fs.readFileSync(path.join(distAssets, entry), "utf8"))
  .join("\n");
assert.ok(bundle.includes("/channel-hub/dock"), "R7 production bundle mounts the dock endpoint edge");
for (const marker of ["DOCK_FIXTURE_ONLY", "dockScenes", "R7DockHarness"]) {
  assert.equal(bundle.includes(marker), false, `production bundle excludes ${marker}`);
}

process.stdout.write("Channel Hub R7 dock isolation contract passed (shared scheduler; no duplicate runtime owner).\n");
