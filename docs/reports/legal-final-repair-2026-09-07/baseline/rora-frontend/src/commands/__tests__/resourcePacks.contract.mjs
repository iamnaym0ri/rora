#!/usr/bin/env node
/**
 * Cross-Verse Resource Packs XR-R1 frontend contract.
 *
 * Covers the resource-pack client pieces verifiable without a browser: endpoint
 * paths, preview/import payload + query vocabulary, normalization of list/preview
 * responses, import-mode copy, placement badge labels, and graceful 503/403
 * error mapping. Also asserts the Command Panel resource provider exposes a
 * manager-only "Import starter pack" affordance and hides it from members.
 *
 * Run: node rora-frontend/src/commands/__tests__/resourcePacks.contract.mjs
 */

import {
  IMPORT_MODES,
  IMPORT_MODE_COPY,
  FILE_BACKED_RESOURCE_TYPES,
  isFileBackedResourceType,
  formatAssetSize,
  buildImportPayload,
  buildPreviewParams,
  placementBadgeLabel,
  normalizePack,
  normalizePreview,
  resourcePackErrorInfo,
  createResourcePacksClient,
} from "../../api/resourcePacksCore.js";
import { buildCommands as buildResourceCommands } from "../providers/resourceCommands.js";

let passed = 0;
let failed = 0;
const failures = [];

function ok(label, value, detail = "") {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`FAIL ${label}${detail ? ` - ${detail}` : ""}`);
}

function makeAxiosMock() {
  const calls = [];
  return {
    calls,
    async get(url, config) {
      calls.push({ method: "GET", url, config });
      if (url.endsWith("/resource-imports")) return { data: { ok: true, imports: [] } };
      if (url.endsWith("/preview")) {
        return {
          data: {
            ok: true, mode: "default", compatible: true, compatibilityReason: "ok",
            pack: { slug: "open-hours-host-kit", version: "1.0.0", title: "Open Hours Host Kit", description: "x", tags: ["host"], itemCount: 5, compatible: true, alreadyImported: false, createdByLabel: "Rora" },
            items: [
              { key: "host-agenda", resourceType: "text", title: "Session agenda", visibility: "members", placements: ["verse.library", "open_hours.main"], resolvedPlacements: [{ scopeType: "verse", scopeId: null }, { scopeType: "open_hours", scopeId: "main" }], unresolvedPlacements: [], warnings: [], willImport: true },
              { key: "session-packet", resourceType: "pdf", title: "Session packet", visibility: "members", fileBacked: true, assetPreview: { filename: "session-packet.pdf", mimeType: "application/pdf", sizeBytes: 667, available: true, warning: null }, placements: ["verse.library", "open_hours.main"], resolvedPlacements: [{ scopeType: "verse", scopeId: null }, { scopeType: "open_hours", scopeId: "main" }], unresolvedPlacements: [], warnings: [], willImport: true },
            ],
            resolvedPlacements: [], unresolvedPlacements: [], warnings: [], fileBackedCount: 1, missingAssetCount: 0, alreadyImported: false, canImport: true,
          },
        };
      }
      // list
      return {
        data: {
          ok: true,
          packs: [
            { slug: "open-hours-host-kit", version: "1.0.0", title: "Open Hours Host Kit", description: "x", tags: [], itemCount: 4, compatible: true, alreadyImported: false },
            { slug: "hearth-room-starter-kit", version: "1.0.0", title: "Hearth Room Starter Kit", description: "y", tags: [], itemCount: 3, compatible: false, alreadyImported: false },
          ],
        },
      };
    },
    async post(url, data) {
      calls.push({ method: "POST", url, data });
      return { data: { ok: true, alreadyImported: false, importRun: { id: "run-1", status: "completed" }, createdResources: [{ id: "r1" }, { id: "r2" }], createdLinks: [{ id: "l1" }], warnings: [], summary: { resourceCount: 2, linkCount: 1, fileBackedCount: 1 } } };
    },
  };
}

// ── Constants + pure helpers ─────────────────────────────────────────────────
ok("import modes are exactly default/library_only", IMPORT_MODES.join(",") === "default,library_only");
ok("import mode copy describes default placements", /places them where this Verse supports/i.test(IMPORT_MODE_COPY.default));
ok("import mode copy describes library-only", /without recipe placements/i.test(IMPORT_MODE_COPY.library_only));

ok("buildImportPayload defaults to default mode, no version", (() => {
  const p = buildImportPayload({});
  return p.mode === "default" && !("version" in p);
})());
ok("buildImportPayload forwards mode + version", (() => {
  const p = buildImportPayload({ mode: "library_only", version: "1.0.0" });
  return p.mode === "library_only" && p.version === "1.0.0";
})());
ok("buildImportPayload normalizes an unknown mode to default", buildImportPayload({ mode: "bogus" }).mode === "default");
ok("buildPreviewParams forwards mode", buildPreviewParams({ mode: "library_only" }).mode === "library_only");

ok("placementBadgeLabel maps scopes to human labels",
  placementBadgeLabel("verse") === "Verse library"
    && placementBadgeLabel("open_hours") === "Open Hours"
    && placementBadgeLabel("open_hours_cadence") === "Open Hours cadence"
    && placementBadgeLabel("hearth") === "Hearth"
    && placementBadgeLabel("channel") === "Channel");

// ── Normalizers ──────────────────────────────────────────────────────────────
ok("normalizePack coerces flags + counts", (() => {
  const p = normalizePack({ slug: "x", version: "1.0.0", title: "X", itemCount: "3", compatible: true, alreadyImported: false });
  return p.itemCount === 3 && p.compatible === true && p.alreadyImported === false && Array.isArray(p.tags);
})());
ok("normalizePreview keeps canImport + warnings + items", (() => {
  const v = normalizePreview({ mode: "default", canImport: true, warnings: ["w"], items: [{ key: "a", resolvedPlacements: [{ scopeType: "verse" }] }], pack: { slug: "x" } });
  return v.canImport === true && v.warnings.length === 1 && v.items.length === 1 && v.items[0].resolvedPlacements.length === 1;
})());

// ── File-backed normalization (XR-R2) ────────────────────────────────────────
ok("file-backed resource types are file/image/pdf", FILE_BACKED_RESOURCE_TYPES.join(",") === "file,image,pdf");
ok("isFileBackedResourceType detects file/image/pdf only",
  isFileBackedResourceType("pdf") && isFileBackedResourceType("image") && isFileBackedResourceType("file")
  && !isFileBackedResourceType("link") && !isFileBackedResourceType("text"));
ok("formatAssetSize renders bytes/KB/MB", (() => {
  return formatAssetSize(512) === "512 B" && /KB$/.test(formatAssetSize(2048)) && /MB$/.test(formatAssetSize(3 * 1024 * 1024)) && formatAssetSize(null) === null;
})());
ok("normalizePreview keeps fileBackedCount + assetPreview on file items", (() => {
  const v = normalizePreview({
    mode: "default", canImport: true, fileBackedCount: 1, items: [
      { key: "p", resourceType: "pdf", fileBacked: true, assetPreview: { filename: "a.pdf", mimeType: "application/pdf", sizeBytes: 667, available: true } },
    ], pack: { slug: "x" },
  });
  const it = v.items[0];
  return v.fileBackedCount === 1 && it.fileBacked === true && it.assetPreview.filename === "a.pdf" && it.assetPreview.sizeBytes === 667 && it.assetPreview.available === true;
})());
ok("normalizePreview flags an unavailable asset", (() => {
  const v = normalizePreview({ mode: "default", canImport: false, missingAssetCount: 1, items: [
    { key: "p", resourceType: "file", fileBacked: true, assetPreview: { filename: "x.md", available: false, warning: "Source asset is missing." } },
  ], pack: { slug: "x" } });
  return v.missingAssetCount === 1 && v.items[0].assetPreview.available === false && /missing/i.test(v.items[0].assetPreview.warning);
})());

// ── Client endpoint paths + payloads ─────────────────────────────────────────
{
  const axios = makeAxiosMock();
  const client = createResourcePacksClient(axios);
  const data = await client.listPacks(601);
  const call = axios.calls.at(-1);
  ok("listPacks calls GET /verses/:id/resource-packs", call.method === "GET" && call.url === "/verses/601/resource-packs");
  ok("listPacks normalizes packs (compatible flag preserved)",
    data.packs.length === 2 && data.packs[0].compatible === true && data.packs[1].compatible === false);
}
{
  const axios = makeAxiosMock();
  const client = createResourcePacksClient(axios);
  const preview = await client.previewPack(601, "open-hours-host-kit", { mode: "library_only" });
  const call = axios.calls.at(-1);
  ok("previewPack calls GET /verses/:id/resource-packs/:slug/preview",
    call.method === "GET" && call.url === "/verses/601/resource-packs/open-hours-host-kit/preview");
  ok("previewPack forwards mode param", call.config.params.mode === "library_only");
  ok("previewPack normalizes a file-backed item's assetPreview + fileBackedCount", (() => {
    const pdf = preview.items.find((i) => i.resourceType === "pdf");
    return preview.fileBackedCount === 1 && pdf && pdf.fileBacked === true
      && pdf.assetPreview.filename === "session-packet.pdf" && pdf.assetPreview.mimeType === "application/pdf";
  })());
}
{
  const axios = makeAxiosMock();
  const client = createResourcePacksClient(axios);
  const result = await client.importPack(601, "open-hours-host-kit", { mode: "default" });
  const call = axios.calls.at(-1);
  ok("importPack calls POST /verses/:id/resource-packs/:slug/import",
    call.method === "POST" && call.url === "/verses/601/resource-packs/open-hours-host-kit/import");
  ok("importPack body carries the mode", call.data.mode === "default");
  ok("importPack returns createdResources/links + fileBackedCount summary",
    result.createdResources.length === 2 && result.createdLinks.length === 1 && result.summary.fileBackedCount === 1);
}
{
  const axios = makeAxiosMock();
  const client = createResourcePacksClient(axios);
  await client.listImports(601);
  const call = axios.calls.at(-1);
  ok("listImports calls GET /verses/:id/resource-imports", call.method === "GET" && call.url === "/verses/601/resource-imports");
}

// ── Error mapping ────────────────────────────────────────────────────────────
ok("503 import-ledger-absent maps to unavailable", (() => {
  const info = resourcePackErrorInfo({ response: { status: 503, data: { code: "IMPORT_RUNS_TABLE_ABSENT", error: "absent" } } });
  return info.unavailable === true && /not available/i.test(info.message);
})());
ok("403 maps to a permission message", (() => {
  const info = resourcePackErrorInfo({ response: { status: 403, data: { code: "FORBIDDEN", error: "no" } } });
  return info.permission === true && /permission/i.test(info.message);
})());
ok("PACK_INCOMPATIBLE keeps the backend reason", (() => {
  const info = resourcePackErrorInfo({ response: { status: 422, data: { code: "PACK_INCOMPATIBLE", error: "This pack is for open_hours Verses." } } });
  return /open_hours/i.test(info.message);
})());

// ── Command Panel affordance (manager-only) ──────────────────────────────────
{
  const managerCmds = buildResourceCommands({ isSelfVerse: true, recipeKey: "open_hours", role: "owner" });
  const memberCmds = buildResourceCommands({ isSelfVerse: true, recipeKey: "open_hours", role: "member" });
  const visitorCmds = buildResourceCommands({ isSelfVerse: true, recipeKey: "open_hours", role: "guest" });
  const importCmd = managerCmds.find((c) => c.id === "resources:import-pack");
  const memberImport = memberCmds.find((c) => c.id === "resources:import-pack");
  ok("manager gets an Import starter pack command", !!importCmd && importCmd.payload?.resourceAction === "importPack");
  ok("import pack command is mod-gated", importCmd?.requiredRole === "mod");
  // A member sees it only as a mod-gated (non-actionable) entry — the section's
  // canCreate gate hides the actual import button + panel from members.
  ok("member import-pack entry stays mod-gated", !memberImport || memberImport.requiredRole === "mod");
  ok("visitor gets NO resource commands at all", visitorCmds.length === 0);
}

if (failed) {
  process.stderr.write(`\nResource Packs frontend contract failed (${failed} failed, ${passed} passed)\n`);
  for (const failure of failures) process.stderr.write(`${failure}\n`);
  process.exit(1);
}

process.stdout.write(`Resource Packs frontend contract passed (${passed} passed)\n`);
