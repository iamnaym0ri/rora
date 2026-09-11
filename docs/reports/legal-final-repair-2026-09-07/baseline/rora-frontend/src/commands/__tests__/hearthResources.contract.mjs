#!/usr/bin/env node
/**
 * Hearth Resource adapter (HC-R2) frontend contract.
 *
 * Browser-free coverage for the Hearth runtime adapter: the client endpoint
 * path, the attach scope vocabulary (hearth/main), the placement label, and the
 * pure report payload that drives the HearthRoomMaterials report intent. Hearth
 * reuses the same shared shelf + helpers as Open Hours; this asserts the Hearth
 * configuration is correct and the report never targets resource_link.
 *
 * Run: node rora-frontend/src/commands/__tests__/hearthResources.contract.mjs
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
    async get(url, config) { calls.push({ method: "GET", url, config }); return { data: { ok: true, items: [] } }; },
    async post(url, data) { calls.push({ method: "POST", url, data }); return { data: { ok: true, link: { id: "l1" } } }; },
    async delete(url) { calls.push({ method: "DELETE", url }); return { data: { ok: true, removed: 1 } }; },
  };
}

// ── Scope vocabulary ─────────────────────────────────────────────────────────
ok("hearth is an allowed client scope", isAllowedResourceScope("hearth"));
ok("RESOURCE_SCOPE_TYPES carries hearth", RESOURCE_SCOPE_TYPES.includes("hearth"));
ok("hearth_room is NOT an allowed scope (deferred)", !isAllowedResourceScope("hearth_room"));
{
  const p = buildCreateResourcePayload({ resource_type: "link", title: "t", url: "https://x.test", scope_type: "hearth", scope_id: "main" });
  ok("create payload forwards scope_type hearth", p.scope_type === "hearth");
  ok("create payload forwards scope_id main", p.scope_id === "main");
}

// ── Client endpoint ──────────────────────────────────────────────────────────
{
  const axiosMock = makeAxiosMock();
  const client = createVerseResourcesClient(axiosMock);

  await client.listHearthResources(7);
  ok("listHearthResources GETs /hearth/resources", axiosMock.calls.at(-1).url === "/verses/7/hearth/resources");

  await client.attachLink(7, "res-9", { scope_type: "hearth", scope_id: "main" });
  ok("Hearth attach uses the generic links endpoint with hearth/main",
    axiosMock.calls.at(-1).url === "/verses/7/resources/res-9/links"
    && axiosMock.calls.at(-1).data.scope_type === "hearth"
    && axiosMock.calls.at(-1).data.scope_id === "main");
}

// ── Placement label ──────────────────────────────────────────────────────────
ok("placementLabel(hearth) → 'Hearth'", placementLabel({ scopeType: "hearth", scopeId: "main" }) === "Hearth");

// ── Report payload (the HearthRoomMaterials report intent) ───────────────────
{
  const resource = { id: "res-9", title: "Room reference", resourceType: "pdf" };
  const link = { id: "lnk-7" };
  const payload = buildScopeResourceReportPayload({
    resource, link, scopeType: "hearth", scopeId: "main",
    surface: "hearth_resources", recipeKey: "hearth",
  });
  ok("Hearth report target_type is resource", payload.target_type === "resource");
  ok("Hearth report carries the resource id in message_id", payload.message_id === "res-9");
  ok("Hearth report context.surface is hearth_resources", payload.context.surface === "hearth_resources");
  ok("Hearth report context.scope_type is hearth", payload.context.scope_type === "hearth");
  ok("Hearth report context.scope_id is main", payload.context.scope_id === "main");
  ok("Hearth report context.link_id is the link id", payload.context.link_id === "lnk-7");
  ok("Hearth report context.recipe_key is hearth", payload.context.recipe_key === "hearth");
  ok("Hearth report NEVER targets resource_link", payload.target_type !== "resource_link" && !JSON.stringify(payload).includes("resource_link"));
}

// ── Manager gating reused by the shelf ───────────────────────────────────────
ok("isManagerRole steward/cohost are managers", isManagerRole("steward") && isManagerRole("cohost"));
ok("isManagerRole visitor is NOT a manager", !isManagerRole("visitor"));

const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Hearth Resource adapter (HC-R2) frontend contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
