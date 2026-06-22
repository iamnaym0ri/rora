#!/usr/bin/env node
/**
 * Verse Resources R4 — resource reporting frontend contract.
 *
 * Browser-free coverage of the report payload builder shared by the Channel Hub
 * shelf and the Command Panel resource detail. Verifies the moderation target is
 * always the resource (target_type "resource"; resource id in message_id),
 * channel placement rides in `context` (never as the target), `resource_link` is
 * never sent, and the surface tags the report origin.
 *
 * Run: node rora-frontend/src/commands/__tests__/verseResourceReporting.contract.mjs
 */

import {
  buildResourceReportPayload,
  resourceSnapshotDisplayRows,
  resourceSnapshotHasPrivateClaim,
} from "../../api/channelResourceShelf.js";

let passed = 0;
let failed = 0;
const failures = [];
function ok(label, value, detail = "") {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`FAIL ${label}${detail ? ` - ${detail}` : ""}`);
}

const RESOURCE = { id: "res-1", title: "House rules", resourceType: "link", url: "https://x.test" };
const LINK = { id: "lk-9", scopeType: "channel", scopeId: "55" };

// ─── Channel Hub shelf report ────────────────────────────────────────────────
{
  const payload = buildResourceReportPayload({
    resource: RESOURCE,
    link: LINK,
    channelId: 55,
    channelName: "general",
    surface: "channel_resource_shelf",
  });
  ok("target_type is resource", payload.target_type === "resource");
  ok("resource id rides in message_id (object-id carrier)", payload.message_id === "res-1");
  ok("contextLabel names the resource", String(payload.contextLabel).includes("House rules"));
  ok("top-level channel_id carries the placement channel", payload.channel_id === 55);
  ok("context.scope_type is channel", payload.context.scope_type === "channel");
  ok("context.scope_id is the channel id", payload.context.scope_id === "55");
  ok("context.link_id carries the resource link", payload.context.link_id === "lk-9");
  ok("context.channel_slug carries the channel name", payload.context.channel_slug === "general");
  ok("context.surface tags the shelf origin", payload.context.surface === "channel_resource_shelf");
  ok("never sends a resource_link target_type", payload.target_type !== "resource_link");
  ok("payload never mentions resource_link anywhere", !JSON.stringify(payload).includes("resource_link"));
  ok("placement is context, not the target (no target_id override)", payload.message_id === "res-1" && payload.context.scope_id === "55");
}

// ─── Command Panel report (verse scope, no channel) ──────────────────────────
{
  const payload = buildResourceReportPayload({
    resource: { id: "res-2", title: "Deck", resourceType: "pdf" },
    link: { id: "lk-verse" },
    surface: "command_panel_resources",
  });
  ok("command-panel report still targets the resource", payload.target_type === "resource" && payload.message_id === "res-2");
  ok("command-panel report uses verse scope when no channel", payload.context.scope_type === "verse");
  ok("command-panel report omits channel_id", payload.channel_id === undefined);
  ok("command-panel report carries the surface", payload.context.surface === "command_panel_resources");
  ok("command-panel report carries the link id", payload.context.link_id === "lk-verse");
}

// ─── Defensive defaults ──────────────────────────────────────────────────────
{
  const payload = buildResourceReportPayload({ resource: { id: "res-3" } });
  ok("missing channel defaults to verse scope", payload.context.scope_type === "verse");
  ok("missing link omits link_id", payload.context.link_id === undefined);
  ok("default surface is the channel shelf", payload.context.surface === "channel_resource_shelf");
}

// ─── Moderation queue resource snapshot display ─────────────────────────────
{
  const rows = resourceSnapshotDisplayRows({
    kind: "resource",
    resource_id: "res-4",
    title: "Onboarding deck",
    resource_type: "pdf",
    visibility: "members",
    reported_from: {
      surface: "channel_resource_shelf",
      channel_slug: "general",
    },
    storage: {
      original_filename: "deck.pdf",
      mime_type: "application/pdf",
      storage_public_safe: true,
    },
  });
  const byKey = new Map(rows.map((row) => [row.key, row]));
  ok("snapshot rows include resource title", byKey.get("title")?.value === "Onboarding deck");
  ok("snapshot rows include type", byKey.get("type")?.value === "pdf");
  ok("snapshot rows include visibility", byKey.get("visibility")?.value === "members");
  ok("snapshot rows include reported surface", byKey.get("surface")?.value === "channel resource shelf");
  ok("snapshot rows include channel", byKey.get("channel")?.value === "general");
  ok("snapshot rows include public-safe file indicator",
    byKey.get("file-storage")?.value.includes("public-safe storage"));
}

{
  // R6 — a private (signed-access) file snapshot reports the private mode and
  // never a public-safe claim. No URL is ever present in the snapshot.
  const rows = resourceSnapshotDisplayRows({
    kind: "resource",
    resource_id: "res-2",
    title: "Member packet",
    resource_type: "pdf",
    visibility: "members",
    storage: {
      original_filename: "packet.pdf",
      mime_type: "application/pdf",
      storage_access_mode: "private",
      storage_public_safe: false,
    },
  });
  const byKey = new Map(rows.map((row) => [row.key, row]));
  ok("private snapshot row shows private signed-access storage",
    byKey.get("file-storage")?.value.includes("private signed-access storage"));
  ok("private snapshot row never shows public-safe storage",
    !byKey.get("file-storage")?.value.includes("public-safe storage"));
}

ok("public-safe snapshot helper does not flag ordinary resource snapshot",
  resourceSnapshotHasPrivateClaim({
    resource_id: "res-safe",
    title: "Deck",
    storage: { original_filename: "deck.pdf", storage_public_safe: true },
  }) === false);

if (failed) {
  process.stderr.write(`\nVerse Resources R4 reporting frontend contract failed (${failed} failed, ${passed} passed)\n`);
  for (const f of failures) process.stderr.write(`${f}\n`);
  process.exit(1);
}
process.stdout.write(`Verse Resources R4 reporting frontend contract passed (${passed} passed)\n`);
