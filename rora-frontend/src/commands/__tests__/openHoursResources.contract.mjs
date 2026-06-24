#!/usr/bin/env node
/**
 * Open Hours Resource adapter (HC-R2) frontend contract.
 *
 * Browser-free coverage for the Open Hours runtime adapter pieces: the client
 * endpoint paths (global + cadence list, the ownership-validating cadence
 * attach), the attach scope vocabulary, and the pure decision logic that drives
 * the OpenHoursResourceMaterials shelf (placement label, the report payload, and
 * the open/file helpers reused from the certified Channel Hub shelf).
 *
 * Run: node rora-frontend/src/commands/__tests__/openHoursResources.contract.mjs
 */

import {
  RESOURCE_SCOPE_TYPES,
  isAllowedResourceScope,
  buildCreateResourcePayload,
  createVerseResourcesClient,
} from "../../api/verseResourcesCore.js";
import {
  placementLabel,
  buildScopeResourceReportPayload,
  itemsHaveFile,
  resourceOpenTarget,
  isManagerRole,
} from "../../api/resourceAdapterShared.js";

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
      return { data: { ok: true, items: [] } };
    },
    async post(url, data) {
      calls.push({ method: "POST", url, data });
      return { data: { ok: true, link: { id: "l1" } } };
    },
    async delete(url) { calls.push({ method: "DELETE", url }); return { data: { ok: true, removed: 1 } }; },
  };
}

// ── Scope vocabulary ─────────────────────────────────────────────────────────
ok("open_hours is an allowed client scope", isAllowedResourceScope("open_hours"));
ok("open_hours_cadence is an allowed client scope", isAllowedResourceScope("open_hours_cadence"));
ok("RESOURCE_SCOPE_TYPES carries the Open Hours scopes",
  RESOURCE_SCOPE_TYPES.includes("open_hours") && RESOURCE_SCOPE_TYPES.includes("open_hours_cadence"));
ok("an unknown recipe scope is rejected", !isAllowedResourceScope("open_hours_session"));

// attach-on-create payload carries open_hours/main verbatim
{
  const p = buildCreateResourcePayload({ resource_type: "link", title: "t", url: "https://x.test", scope_type: "open_hours", scope_id: "main" });
  ok("create payload forwards scope_type open_hours", p.scope_type === "open_hours");
  ok("create payload forwards scope_id main", p.scope_id === "main");
}
// a bogus scope is dropped before the request
{
  const p = buildCreateResourcePayload({ resource_type: "link", title: "t", url: "https://x.test", scope_type: "open_hours_session", scope_id: "p1" });
  ok("create payload drops an unknown scope", p.scope_type === undefined && p.scope_id === undefined);
}

// ── Client endpoints ─────────────────────────────────────────────────────────
{
  const axiosMock = makeAxiosMock();
  const client = createVerseResourcesClient(axiosMock);

  await client.listOpenHoursResources(7);
  ok("listOpenHoursResources GETs /open-hours/resources",
    axiosMock.calls.at(-1).url === "/verses/7/open-hours/resources");

  await client.listOpenHoursCadenceResources(7, "cad-1");
  ok("listOpenHoursCadenceResources GETs the cadence resources path",
    axiosMock.calls.at(-1).url === "/verses/7/open-hours/cadences/cad-1/resources");

  await client.attachOpenHoursCadenceResource(7, "cad-1", "res-9", {});
  ok("attachOpenHoursCadenceResource POSTs the validating cadence attach route",
    axiosMock.calls.at(-1).method === "POST"
    && axiosMock.calls.at(-1).url === "/verses/7/open-hours/cadences/cad-1/resources/res-9/links");

  await client.attachLink(7, "res-9", { scope_type: "open_hours", scope_id: "main" });
  ok("global Open Hours attach uses the generic links endpoint with open_hours/main",
    axiosMock.calls.at(-1).url === "/verses/7/resources/res-9/links"
    && axiosMock.calls.at(-1).data.scope_type === "open_hours"
    && axiosMock.calls.at(-1).data.scope_id === "main");
}

// ── Placement label ──────────────────────────────────────────────────────────
ok("placementLabel(open_hours) → 'Open Hours'", placementLabel({ scopeType: "open_hours", scopeId: "main" }) === "Open Hours");
ok("placementLabel(open_hours_cadence) → 'Open Hours cadence'", placementLabel({ scopeType: "open_hours_cadence", scopeId: "cad-1" }) === "Open Hours cadence");

// ── Report payload (the OpenHoursResourceMaterials report intent) ────────────
{
  const resource = { id: "res-9", title: "Ritual sheet", resourceType: "link" };
  const link = { id: "lnk-3" };
  const payload = buildScopeResourceReportPayload({
    resource, link, scopeType: "open_hours", scopeId: "main",
    surface: "open_hours_resources", recipeKey: "open_hours",
  });
  ok("OH report target_type is resource", payload.target_type === "resource");
  ok("OH report carries the resource id in message_id (object-id carrier)", payload.message_id === "res-9");
  ok("OH report context.surface is open_hours_resources", payload.context.surface === "open_hours_resources");
  ok("OH report context.scope_type is open_hours", payload.context.scope_type === "open_hours");
  ok("OH report context.scope_id is main", payload.context.scope_id === "main");
  ok("OH report context.link_id is the link id", payload.context.link_id === "lnk-3");
  ok("OH report context.recipe_key is open_hours", payload.context.recipe_key === "open_hours");
  ok("OH report NEVER targets resource_link", payload.target_type !== "resource_link" && !JSON.stringify(payload).includes("resource_link"));

  const cadencePayload = buildScopeResourceReportPayload({
    resource, link, scopeType: "open_hours_cadence", scopeId: "cad-1", cadenceId: "cad-1",
    surface: "open_hours_cadence_resources", recipeKey: "open_hours",
  });
  ok("OH cadence report carries cadence_id in context", cadencePayload.context.cadence_id === "cad-1");
  ok("OH cadence report scope_type is open_hours_cadence", cadencePayload.context.scope_type === "open_hours_cadence");
}

// ── Manager gating + open/file helpers reused by the shelf ───────────────────
ok("isManagerRole owner is a manager", isManagerRole("owner"));
ok("isManagerRole member is NOT a manager", !isManagerRole("member"));
ok("itemsHaveFile detects a file item", itemsHaveFile([{ resource: { resourceType: "pdf" } }]));
ok("itemsHaveFile false for link-only items", !itemsHaveFile([{ resource: { resourceType: "link" } }]));
{
  const privateFile = { resourceType: "file", storage: { isPrivate: true, accessMode: "private" } };
  ok("private file opens via the access endpoint (signed)", resourceOpenTarget(privateFile).kind === "access");
  const publicLink = { resourceType: "link", url: "https://x.test" };
  ok("a link opens by url", resourceOpenTarget(publicLink).kind === "url");
}

const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Open Hours Resource adapter (HC-R2) frontend contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
