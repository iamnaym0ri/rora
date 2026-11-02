#!/usr/bin/env node
/**
 * Verse Resources R2 frontend contract.
 *
 * Covers the resource client/payload pieces that are easiest to verify without
 * a browser: endpoint paths, JSON payload vocabulary, multipart upload shape,
 * visibility values, archive/delete/link endpoints, and graceful 503 mapping.
 *
 * Run: node rora-frontend/src/commands/__tests__/verseResources.contract.mjs
 */

import {
  PUBLIC_FILE_WARNING,
  PRIVATE_FILE_NOTE,
  fileStorageNotice,
  resourceAccessMode,
  resourceRequiresSignedAccess,
  RESOURCE_VISIBILITIES,
  RESOURCE_SCOPE_TYPES,
  isAllowedResourceScope,
  buildCreateResourcePayload,
  buildListResourceParams,
  buildUploadResourceFormData,
  createVerseResourcesClient,
  resourceErrorInfo,
} from "../../api/verseResourcesCore.js";

let passed = 0;
let failed = 0;
const failures = [];

function ok(label, value, detail = "") {
  if (value) {
    passed += 1;
    return;
  }
  failed += 1;
  failures.push(`FAIL ${label}${detail ? ` - ${detail}` : ""}`);
}

function makeAxiosMock() {
  const calls = [];
  return {
    calls,
    async get(url, config) {
      calls.push({ method: "GET", url, config });
      if (url.endsWith("/links")) return { data: { ok: true, links: [] } };
      if (url.includes("/resources/") && !url.endsWith("/resources")) return { data: { ok: true, resource: { id: "r1" } } };
      return { data: { ok: true, resources: [], viewer: { canManage: true } } };
    },
    async post(url, data) {
      calls.push({ method: "POST", url, data });
      if (url.endsWith("/links")) return { data: { ok: true, link: { id: "l1" } } };
      if (url.endsWith("/archive")) return { data: { ok: true, resource: { id: "r1", status: "archived" } } };
      return { data: { ok: true, resource: { id: "r1" }, links: [] } };
    },
    async patch(url, data) {
      calls.push({ method: "PATCH", url, data });
      return { data: { ok: true, resource: { id: "r1", ...data } } };
    },
    async delete(url) {
      calls.push({ method: "DELETE", url });
      return { data: { ok: true, removed: 1 } };
    },
  };
}

ok("visibility enum is exactly owner_only/members/public",
  RESOURCE_VISIBILITIES.join(",") === "owner_only,members,public");

// R6: copy no longer claims all files are public. The public warning is about
// the permanent public URL of files explicitly marked Public; the private note
// describes signed-access for members/owners-only files.
ok("public file warning is about the permanent public URL of Public files",
  PUBLIC_FILE_WARNING.includes("permanent public link")
    && PUBLIC_FILE_WARNING.includes("anyone with the URL")
    && !/do not upload private files yet/i.test(PUBLIC_FILE_WARNING));

ok("private file note describes signed access (no public URL)",
  /signed access/i.test(PRIVATE_FILE_NOTE) && /no permanent public url/i.test(PRIVATE_FILE_NOTE));

ok("fileStorageNotice swaps copy by visibility",
  fileStorageNotice("public").mode === "public"
    && fileStorageNotice("public").text === PUBLIC_FILE_WARNING
    && fileStorageNotice("members").mode === "private"
    && fileStorageNotice("owner_only").mode === "private"
    && fileStorageNotice("members").text === PRIVATE_FILE_NOTE);

ok("resourceAccessMode reads shaped storage (private vs public, default public)",
  resourceAccessMode({ storage: { accessMode: "private" } }) === "private"
    && resourceAccessMode({ storage: { isPrivate: true } }) === "private"
    && resourceAccessMode({ storage: { accessMode: "public", publicUrl: "https://x" } }) === "public"
    && resourceAccessMode({ storage: {} }) === "public"
    && resourceRequiresSignedAccess({ storage: { accessMode: "private" } }) === true
    && resourceRequiresSignedAccess({ storage: { accessMode: "public" } }) === false);

const unsupportedVisibility = ["channel", "policy"].join("_");

const linkPayload = buildCreateResourcePayload({
  resource_type: "link",
  title: "Launch Notes",
  url: "https://rora.test/docs",
  description: "Reference",
  visibility: unsupportedVisibility,
  scope_type: "verse",
});
ok("create payload rejects unsupported channel visibility by normalizing visibility",
  linkPayload.visibility === "members" && !JSON.stringify(linkPayload).includes(unsupportedVisibility));
ok("create link payload uses backend vocabulary",
  linkPayload.resource_type === "link"
    && linkPayload.url === "https://rora.test/docs"
    && linkPayload.scope_type === "verse");

const textPayload = buildCreateResourcePayload({
  resource_type: "text",
  title: "Norms",
  body: "Keep this visible for hosts.",
  visibility: "owner_only",
});
ok("create text payload carries metadata.body",
  textPayload.resource_type === "text"
    && textPayload.description === "Keep this visible for hosts."
    && textPayload.metadata.body === "Keep this visible for hosts.");

{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.listResources(601, { q: "notes", resource_type: "link", visibility: "public", includeArchived: true, limit: 24, cursor: "next-page" });
  const call = axios.calls.at(-1);
  ok("list resources calls GET /verses/:id/resources",
    call.method === "GET" && call.url === "/verses/601/resources");
  ok("list resources sends supported filters only",
    call.config.params.q === "notes"
      && call.config.params.resource_type === "link"
      && call.config.params.visibility === "public"
      && call.config.params.includeArchived === true
      && call.config.params.limit === 24
      && call.config.params.cursor === "next-page"
      && !(unsupportedVisibility in call.config.params));
}

{
  // R6 — permission-gated file access endpoint.
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.getResourceAccess(601, "res-9");
  const call = axios.calls.at(-1);
  ok("getResourceAccess calls GET /verses/:id/resources/:resourceId/access",
    call.method === "GET" && call.url === "/verses/601/resources/res-9/access");
}

{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.createResource(601, {
    resource_type: "link",
    title: "Link",
    url: "https://example.test",
    visibility: "public",
    scope_type: "verse",
  });
  const call = axios.calls.at(-1);
  ok("create resource POSTs JSON to /verses/:id/resources",
    call.method === "POST" && call.url === "/verses/601/resources");
  ok("create link submits expected payload",
    call.data.resource_type === "link"
      && call.data.url === "https://example.test"
      && call.data.visibility === "public"
      && call.data.scope_type === "verse");
}

{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  const file = new Blob(["hello"], { type: "text/plain" });
  await client.uploadResource(601, {
    resource_type: "file",
    title: "File",
    description: "Public-safe",
    visibility: "members",
    file,
    scope_type: "verse",
  });
  const call = axios.calls.at(-1);
  ok("file upload POSTs FormData to /verses/:id/resources",
    call.method === "POST" && call.url === "/verses/601/resources" && call.data instanceof FormData);
  ok("file upload FormData includes file and resource_type",
    call.data.has("file")
      && call.data.get("resource_type") === "file"
      && call.data.get("visibility") === "members"
      && call.data.get("scope_type") === "verse");
}

{
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.updateResource(601, "r1", { title: "New", description: "Body", visibility: "owner_only", resource_type: "pdf" });
  await client.archiveResource(601, "r1");
  await client.deleteResource(601, "r1");
  await client.attachLink(601, "r1", { scope_type: "verse" });
  await client.detachLink(601, "r1", "l1");
  const paths = axios.calls.map((call) => `${call.method} ${call.url}`);
  ok("update endpoint is PATCH resource id", paths.includes("PATCH /verses/601/resources/r1"));
  ok("update payload does not mutate resource_type", !("resource_type" in axios.calls.find((call) => call.method === "PATCH").data));
  ok("archive endpoint is POST archive", paths.includes("POST /verses/601/resources/r1/archive"));
  ok("delete endpoint is DELETE resource id", paths.includes("DELETE /verses/601/resources/r1"));
  ok("attach endpoint is POST links", paths.includes("POST /verses/601/resources/r1/links"));
  ok("detach endpoint is DELETE link id", paths.includes("DELETE /verses/601/resources/r1/links/l1"));
}

{
  const info = resourceErrorInfo({
    response: {
      status: 503,
      data: { code: "VERSE_RESOURCE_TABLES_ABSENT", error: "tables absent" },
    },
  });
  ok("503 table-absent maps to unavailable state",
    info.unavailable === true && info.message === "Shared resources are unavailable right now. Try again later.");
}

// ── Hybrid Club adapter scopes: client forwards the new scopes + scope_id ────
ok("RESOURCE_SCOPE_TYPES mirrors backend (5 scopes)",
  RESOURCE_SCOPE_TYPES.join(",") === "verse,channel,open_hours,open_hours_cadence,hearth");
ok("isAllowedResourceScope accepts new scopes, rejects deferred ones",
  isAllowedResourceScope("open_hours")
    && isAllowedResourceScope("open_hours_cadence")
    && isAllowedResourceScope("hearth")
    && !isAllowedResourceScope("open_hours_session")
    && !isAllowedResourceScope("hearth_room"));

{
  const oh = buildListResourceParams({ scope_type: "open_hours", scope_id: "main" });
  ok("list params forward open_hours/main", oh.scope_type === "open_hours" && oh.scope_id === "main");
  const cad = buildListResourceParams({ scope_type: "open_hours_cadence", scope_id: "cad-1" });
  ok("list params forward open_hours_cadence/<id>", cad.scope_type === "open_hours_cadence" && cad.scope_id === "cad-1");
  const he = buildListResourceParams({ scope_type: "hearth", scope_id: "main" });
  ok("list params forward hearth/main", he.scope_type === "hearth" && he.scope_id === "main");
  const bogus = buildListResourceParams({ scope_type: "open_hours_session", scope_id: "x" });
  ok("list params drop a deferred/unknown scope", !("scope_type" in bogus) && !("scope_id" in bogus));
}

{
  const oh = buildCreateResourcePayload({ resource_type: "link", title: "OH", url: "https://oh.test", scope_type: "open_hours", scope_id: "main" });
  ok("create payload forwards open_hours/main", oh.scope_type === "open_hours" && oh.scope_id === "main");
  const he = buildCreateResourcePayload({ resource_type: "link", title: "H", url: "https://h.test", scope_type: "hearth", scope_id: "main", label: "Room refs" });
  ok("create payload forwards hearth/main + label", he.scope_type === "hearth" && he.scope_id === "main" && he.label === "Room refs");
  const verse = buildCreateResourcePayload({ resource_type: "link", title: "V", url: "https://v.test", scope_type: "verse", scope_id: "main" });
  ok("create payload keeps verse scope null (drops scope_id)", verse.scope_type === "verse" && !("scope_id" in verse));
  const bogus = buildCreateResourcePayload({ resource_type: "link", title: "B", url: "https://b.test", scope_type: "hearth_room", scope_id: "x" });
  ok("create payload rejects a deferred/unknown scope", !("scope_type" in bogus) && !("scope_id" in bogus));
}

{
  const form = buildUploadResourceFormData({ resource_type: "file", title: "F", visibility: "members", scope_type: "open_hours", scope_id: "main", file: new Blob(["x"], { type: "text/plain" }) });
  ok("upload FormData forwards open_hours/main scope",
    form.get("scope_type") === "open_hours" && form.get("scope_id") === "main");
}

{
  // attachLink forwards the adapter scope payload verbatim to POST /links.
  const axios = makeAxiosMock();
  const client = createVerseResourcesClient(axios);
  await client.attachLink(601, "r1", { scope_type: "hearth", scope_id: "main" });
  const call = axios.calls.at(-1);
  ok("attachLink POSTs adapter scope to /links",
    call.method === "POST" && call.url === "/verses/601/resources/r1/links"
      && call.data.scope_type === "hearth" && call.data.scope_id === "main");
}

if (failed) {
  process.stderr.write(`\nVerse Resources frontend contract failed (${failed} failed, ${passed} passed)\n`);
  for (const failure of failures) process.stderr.write(`${failure}\n`);
  process.exit(1);
}

process.stdout.write(`Verse Resources frontend contract passed (${passed} passed)\n`);
