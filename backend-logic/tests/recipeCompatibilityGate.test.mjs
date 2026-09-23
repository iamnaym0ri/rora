import test from "node:test";
import assert from "node:assert/strict";
import { parseInstalledClient, UNKNOWN_CLIENT } from "../roraArch/contracts/installedClient.js";
import {
  recipeCompatibilityGate,
  recipeWriteTarget,
  compatibilityFor,
  persistedRecipeKey,
  RECIPE_WRITE_REFUSED_STATUS,
} from "../verseArch/shared/recipeCompatibilityGate.js";

const READER_PAYLOAD = { manifest: { recipe: { key: "editorial_journal.reader" } } };
const NOVEL_PAYLOAD = { manifest: { recipe: { key: "brand_new_family.something" } } };
const PREDEFINED_PAYLOAD = { manifest: { kind: "predefined" } };

const declared = (caps) => parseInstalledClient(`platform=ios; app=1.0.0; contract=1; caps=${caps}`);
const EMPTY_DECLARATION = parseInstalledClient("platform=ios; app=1.0.0; contract=1; caps=");

function run(gate, { method, path, client, payloads = {} }) {
  const calls = { next: 0, status: null, body: null, loads: [] };
  const req = { method, path, installedClient: client };
  const res = {
    set() { return this; },
    status(code) { calls.status = code; return this; },
    json(body) { calls.body = body; return this; },
  };
  return gate(req, res, () => { calls.next += 1; }).then(() => calls);
}

function gateWith(payloads, calls) {
  return recipeCompatibilityGate({
    loadPayload: async (verseId) => {
      calls?.loads.push(verseId);
      if (payloads[verseId] === "boom") throw new Error("read failed");
      return payloads[verseId] ?? null;
    },
  });
}

test("recipe identity comes from the route's Verse and the persisted payload, never from the request", () => {
  assert.equal(persistedRecipeKey(READER_PAYLOAD), "editorial_journal.reader");
  assert.equal(persistedRecipeKey(PREDEFINED_PAYLOAD), null);
  assert.equal(persistedRecipeKey(null), null);
  assert.equal(recipeWriteTarget("POST", "/42/reader/works"), 42);
  assert.equal(recipeWriteTarget("PATCH", "/7/channel-hub/profile/me"), 7);
  assert.equal(recipeWriteTarget("POST", "/9/design-studio/apply"), 9);
  assert.equal(recipeWriteTarget("POST", "/9/config-core/mutations"), 9);
  // Reads and non-recipe writes are never a target.
  assert.equal(recipeWriteTarget("GET", "/42/reader/works"), null);
  assert.equal(recipeWriteTarget("POST", "/42/leave"), null);
  assert.equal(recipeWriteTarget("POST", "/enter/42"), null);
  assert.equal(recipeWriteTarget("POST", "/42/resources"), null);
});

test("the verdict keeps the real recipe id and never coerces an unknown one", () => {
  const verdict = compatibilityFor(declared("editorial_journal"), NOVEL_PAYLOAD);
  assert.equal(verdict.supported, false);
  assert.equal(verdict.state, "update_required");
  assert.equal(verdict.mutationsAllowed, false);
  assert.equal(verdict.recipeKey, "brand_new_family.something");
  assert.equal(compatibilityFor(declared("editorial_journal"), READER_PAYLOAD).supported, true);
  assert.equal(compatibilityFor(declared("editorial_journal"), PREDEFINED_PAYLOAD).supported, true, "no recipe key is always supported");
});

test("a client that declares nothing keeps the behaviour it had, with no lookup at all", async () => {
  const calls = { loads: [] };
  const gate = gateWith({ 42: NOVEL_PAYLOAD }, calls);
  for (const client of [UNKNOWN_CLIENT, undefined, parseInstalledClient("platform=ios; app=1.0.0")]) {
    const result = await run(gate, { method: "POST", path: "/42/reader/works", client });
    assert.equal(result.next, 1, "passes through");
    assert.equal(result.status, null);
  }
  assert.deepEqual(calls.loads, [], "no payload read for an undeclared client");
});

test("an explicit EMPTY declaration is a real declaration and supports nothing", async () => {
  assert.equal(EMPTY_DECLARATION.declared, true);
  assert.ok(EMPTY_DECLARATION.capabilities instanceof Set);
  assert.equal(EMPTY_DECLARATION.capabilities.size, 0);
  const result = await run(gateWith({ 42: READER_PAYLOAD }), { method: "POST", path: "/42/reader/works", client: EMPTY_DECLARATION });
  assert.equal(result.next, 0);
  assert.equal(result.status, RECIPE_WRITE_REFUSED_STATUS);
  assert.equal(result.body.code, "update_required");
});

test("a declared client that supports the family passes; one that does not is refused before any side effect", async () => {
  const calls = { loads: [] };
  const gate = gateWith({ 42: READER_PAYLOAD, 43: NOVEL_PAYLOAD }, calls);

  const ok = await run(gate, { method: "PATCH", path: "/42/reader/works/1", client: declared("editorial_journal,gallery_showcase") });
  assert.equal(ok.next, 1);

  const refused = await run(gate, { method: "PATCH", path: "/43/reader/works/1", client: declared("editorial_journal,gallery_showcase") });
  assert.equal(refused.next, 0, "the handler never runs");
  assert.equal(refused.status, RECIPE_WRITE_REFUSED_STATUS);
  assert.equal(refused.body.code, "update_required");
  assert.equal(refused.body.compatibility.recipeKey, "brand_new_family.something");
  assert.equal(refused.body.compatibility.mutationsAllowed, false);
  assert.deepEqual(calls.loads, [42, 43]);
});

test("reads are never gated, even for a build that cannot render the recipe", async () => {
  const gate = gateWith({ 43: NOVEL_PAYLOAD });
  for (const method of ["GET", "HEAD", "OPTIONS"]) {
    const result = await run(gate, { method, path: "/43/reader/works", client: declared("editorial_journal") });
    assert.equal(result.next, 1, method);
  }
});

test("an unreadable payload is not a compatibility answer: the gate stands aside", async () => {
  const gate = gateWith({ 42: "boom" });
  const result = await run(gate, { method: "POST", path: "/42/showcase/works", client: declared("editorial_journal") });
  assert.equal(result.next, 1, "the handler produces its own 404/500 as before");
  assert.equal(result.status, null);
});

test("a capability never becomes permission: the gate lets through, it never grants", async () => {
  // A supported write still reaches the handler, which runs its own auth — the
  // gate has no notion of a user at all.
  const gate = gateWith({ 42: READER_PAYLOAD });
  const result = await run(gate, { method: "POST", path: "/42/reader/works", client: declared("editorial_journal") });
  assert.equal(result.next, 1);
  assert.equal(result.status, null);
});
