#!/usr/bin/env node
/**
 * Verse Resources R3 — Channel Hub runtime shelf frontend contract.
 *
 * Browser-free coverage of the runtime adapter: the channel scope-resources
 * client read, channel attach/detach payloads + endpoints, the create-and-
 * attach-to-channel shortcut, and the pure shelf view helpers (file-backed
 * detection, attach-from-library partition, shelf visibility, open target).
 *
 * Run: node rora-frontend/src/commands/__tests__/channelResources.contract.mjs
 */

import { createVerseResourcesClient, resourceErrorInfo } from "../../api/verseResourcesCore.js";
import {
  channelResourcesHaveFile,
  isFileBackedResource,
  isManagerRole,
  partitionAttachableLibrary,
  resourceOpenTarget,
  shouldRenderShelf,
} from "../../api/channelResourceShelf.js";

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
      if (url.includes("/channels/") && url.endsWith("/resources")) {
        return { data: { ok: true, scope: { scopeType: "channel", scopeId: "55" }, items: [{ link: { id: "lk1", scopeType: "channel", scopeId: "55" }, resource: { id: "r1", resourceType: "link", title: "Doc", url: "https://x.test" } }] } };
      }
      return { data: { ok: true, resources: [], viewer: { canManage: true } } };
    },
    async post(url, data) {
      calls.push({ method: "POST", url, data });
      if (url.endsWith("/links")) return { data: { ok: true, link: { id: "lk-new" } } };
      return { data: { ok: true, resource: { id: "r-new" }, links: [] } };
    },
    async delete(url) {
      calls.push({ method: "DELETE", url });
      return { data: { ok: true, removed: 1 } };
    },
  };
}

// ─── Client: channel scope read ──────────────────────────────────────────────
{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  const res = await client.listChannelResources(601, 55);
  const call = axios.calls.at(-1);
  ok("listChannelResources calls GET /verses/:id/channels/:channelId/resources",
    call.method === "GET" && call.url === "/verses/601/channels/55/resources");
  ok("listChannelResources returns { items: [{ link, resource }] }",
    Array.isArray(res.items) && res.items[0].link.scopeType === "channel" && res.items[0].resource.id === "r1");
}

// ─── Client: attach to channel uses scope_type channel + scope_id ────────────
{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.attachLink(601, "r1", { scope_type: "channel", scope_id: "55" });
  const call = axios.calls.at(-1);
  ok("attach posts to /verses/:id/resources/:resourceId/links",
    call.method === "POST" && call.url === "/verses/601/resources/r1/links");
  ok("attach uses scope_type=channel and scope_id",
    call.data.scope_type === "channel" && call.data.scope_id === "55");
}

// ─── Client: detach hits the link endpoint ───────────────────────────────────
{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.detachLink(601, "r1", "lk1");
  const call = axios.calls.at(-1);
  ok("detach calls DELETE /verses/:id/resources/:resourceId/links/:linkId",
    call.method === "DELETE" && call.url === "/verses/601/resources/r1/links/lk1");
}

// ─── Client: create-and-attach-to-channel shortcut ───────────────────────────
{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.createResource(601, {
    resource_type: "link",
    title: "Quick",
    url: "https://q.test",
    visibility: "members",
    scope_type: "channel",
    scope_id: "55",
  });
  const call = axios.calls.at(-1);
  ok("create-and-attach POSTs to /verses/:id/resources with channel scope",
    call.method === "POST"
      && call.url === "/verses/601/resources"
      && call.data.resource_type === "link"
      && call.data.scope_type === "channel"
      && call.data.scope_id === "55");
  ok("create-and-attach never carries channel_policy visibility",
    !JSON.stringify(call.data).includes("channel_policy"));
}

// ─── View helpers ────────────────────────────────────────────────────────────
ok("isManagerRole recognizes owner/cohost/mod, rejects member/visitor",
  isManagerRole("owner") && isManagerRole("cohost") && isManagerRole("mod")
    && !isManagerRole("member") && !isManagerRole("") && !isManagerRole("visitor"));

ok("isFileBackedResource true for file/image/pdf, false for link/text",
  isFileBackedResource({ resourceType: "pdf" })
    && isFileBackedResource({ resource_type: "image" })
    && !isFileBackedResource({ resourceType: "link" })
    && !isFileBackedResource({ resourceType: "text" }));

ok("channelResourcesHaveFile detects a file-backed item among links",
  channelResourcesHaveFile([
    { resource: { resourceType: "link" } },
    { resource: { resourceType: "pdf" } },
  ]) === true
  && channelResourcesHaveFile([{ resource: { resourceType: "link" } }]) === false);

{
  const library = [
    { id: "r1", status: "active" },
    { id: "r2", status: "active" },
    { id: "r3", status: "archived" },
    { id: "r4", status: "active", moderationStatus: "removed" },
  ];
  const attached = [{ resource: { id: "r1" } }];
  const attachable = partitionAttachableLibrary(library, attached).map((r) => r.id);
  ok("partitionAttachableLibrary drops already-attached, archived, and removed",
    attachable.join(",") === "r2");
}

ok("shouldRenderShelf — managers always, members only with items",
  shouldRenderShelf({ canManage: true, itemCount: 0, status: "ready" }) === true
    && shouldRenderShelf({ canManage: false, itemCount: 0, status: "ready" }) === false
    && shouldRenderShelf({ canManage: false, itemCount: 2, status: "ready" }) === true
    && shouldRenderShelf({ canManage: false, itemCount: 0, status: "loading" }) === false);

ok("resourceOpenTarget — link opens url, text expands body, file uses public url",
  resourceOpenTarget({ resourceType: "link", url: "https://x.test" }).kind === "url"
    && resourceOpenTarget({ resourceType: "text", metadata: { body: "hi" } }).kind === "text"
    && resourceOpenTarget({ resourceType: "pdf", storage: { publicUrl: "https://cdn/x.pdf" } }).kind === "url"
    && resourceOpenTarget({ resourceType: "pdf", storage: {} }).kind === "none");

ok("resourceOpenTarget file target flags fileBacked (for the public-safe warning)",
  resourceOpenTarget({ resourceType: "image", storage: { publicUrl: "https://cdn/x.png" } }).fileBacked === true);

// ─── Error mapping reused by the shelf ───────────────────────────────────────
{
  const info = resourceErrorInfo({ response: { status: 503, data: { code: "VERSE_RESOURCE_TABLES_ABSENT" } } });
  ok("503 maps to unavailable for the shelf", info.unavailable === true);
}

if (failed) {
  process.stderr.write(`\nChannel Resources R3 frontend contract failed (${failed} failed, ${passed} passed)\n`);
  for (const failure of failures) process.stderr.write(`${failure}\n`);
  process.exit(1);
}

process.stdout.write(`Channel Resources R3 frontend contract passed (${passed} passed)\n`);
