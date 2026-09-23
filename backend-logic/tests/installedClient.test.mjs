import test from "node:test";
import assert from "node:assert/strict";

import {
  parseInstalledClient,
  installedClientMiddleware,
  supportsRecipe,
  recipeCompatibility,
  RECIPE_STATE,
  UNKNOWN_CLIENT,
  CLIENT_HEADER,
} from "../roraArch/contracts/installedClient.js";

const header = "platform=ios; app=1.4.0+212; contract=1; caps=editorial_journal.reader,gallery_showcase.showcase_wall";

test("a declared client is parsed into a bounded descriptor", () => {
  const client = parseInstalledClient(header);
  assert.equal(client.declared, true);
  assert.equal(client.platform, "ios");
  assert.equal(client.appVersion, "1.4.0");
  assert.equal(client.build, "212");
  assert.equal(client.contractRevision, 1);
  assert.equal(client.capabilities.has("editorial_journal.reader"), true);
  assert.equal(client.capabilities.size, 2);
});

test("a client that declares nothing keeps the behaviour it had before", () => {
  for (const value of [undefined, null, "", "   ", 42, {}, "garbage-with-no-equals"]) {
    assert.equal(parseInstalledClient(value), UNKNOWN_CLIENT, `value=${JSON.stringify(value)}`);
  }
  // The distinction that matters: no declaration is not an empty declaration.
  assert.equal(UNKNOWN_CLIENT.capabilities, null);
  assert.equal(supportsRecipe(UNKNOWN_CLIENT, "anything.at.all"), true);
  assert.equal(recipeCompatibility(UNKNOWN_CLIENT, "anything").mutationsAllowed, true);
});

test("an unknown recipe is labelled, never coerced or stripped", () => {
  const client = parseInstalledClient(header);
  const verdict = recipeCompatibility(client, "some_future_recipe.v9");

  assert.equal(verdict.supported, false);
  assert.equal(verdict.state, RECIPE_STATE.UPDATE_REQUIRED);
  assert.equal(verdict.mutationsAllowed, false, "a build that cannot render it must not write it");
  assert.equal(verdict.recipeKey, "some_future_recipe.v9", "the real identity survives the verdict");

  const known = recipeCompatibility(client, "editorial_journal.reader");
  assert.equal(known.state, RECIPE_STATE.SUPPORTED);
  assert.equal(known.mutationsAllowed, true);
});

test("an explicit EMPTY declaration is distinct from no declaration, and supports nothing", () => {
  const empty = parseInstalledClient("platform=ios; app=1.0.0; contract=1; caps=");
  assert.equal(empty.declared, true);
  assert.ok(empty.capabilities instanceof Set);
  assert.equal(empty.capabilities.size, 0);
  assert.equal(supportsRecipe(empty, "editorial_journal.reader"), false, "an empty set renders nothing");
  assert.equal(supportsRecipe(empty, ""), true, "…but a Verse with no recipe key is always supported");

  const silent = parseInstalledClient("platform=ios; app=1.0.0; contract=1");
  assert.equal(silent.capabilities, null, "no mention of capabilities is no declaration");
  assert.equal(supportsRecipe(silent, "editorial_journal.reader"), true, "and keeps the old behaviour");
});

test("a declared family covers its own recipes", () => {
  const client = parseInstalledClient("platform=android; caps=chat_community");
  assert.equal(supportsRecipe(client, "chat_community.channel_hub"), true);
  assert.equal(supportsRecipe(client, "editorial_journal.reader"), false);
});

test("the header is bounded against a hostile caller", () => {
  assert.equal(parseInstalledClient(`platform=ios; caps=${"a".repeat(600)}`), UNKNOWN_CLIENT, "over-long header is ignored entirely");

  // Under the header bound, but well over the capability bound.
  const list = Array.from({ length: 80 }, (_, i) => `r${i}`).join(",");
  assert.ok(`platform=ios; caps=${list}`.length < 512, "this case must exercise the count cap, not the length cap");
  const many = parseInstalledClient(`platform=ios; caps=${list}`);
  assert.equal(many.capabilities.size, 40, "capability count is capped");

  const dirty = parseInstalledClient("platform=ios; caps=ok_one,BAD TOKEN,../escape,<script>,ok_two");
  assert.deepEqual([...dirty.capabilities].sort(), ["ok_one", "ok_two"], "only safe tokens survive");

  const repeated = parseInstalledClient("platform=ios; platform=android");
  assert.equal(repeated.platform, "ios", "a repeated key cannot override the first");

  const nonsense = parseInstalledClient("platform=solaris; app=not.a.version; contract=abc");
  assert.equal(nonsense.platform, null);
  assert.equal(nonsense.appVersion, null);
  assert.equal(nonsense.contractRevision, null);
  assert.equal(nonsense.declared, true, "it did declare something, just nothing usable");
});

test("a capability never becomes permission", () => {
  // The whole point. A caller can claim anything; none of it may appear as a
  // grant. The descriptor exposes no role, scope, account or allow flag.
  const forged = parseInstalledClient("platform=ios; caps=admin,owner,moderator,service_role; role=admin; scope=all; authorized=true");
  assert.deepEqual(Object.keys(forged).sort(), ["appVersion", "build", "capabilities", "contractRevision", "declared", "platform"]);
  assert.equal("role" in forged, false);
  assert.equal("scope" in forged, false);
  assert.equal("authorized" in forged, false);

  // Claiming a capability only ever says "this build can render it".
  const verdict = recipeCompatibility(forged, "admin");
  assert.equal(verdict.supported, true);
  assert.equal("grants" in verdict, false);
  assert.equal("permissions" in verdict, false);
});

test("the middleware attaches a descriptor and nothing else", () => {
  const req = { get: (name) => (name === CLIENT_HEADER ? header : undefined) };
  let called = false;
  installedClientMiddleware(req, {}, () => { called = true; });

  assert.equal(called, true, "it always continues");
  assert.equal(req.installedClient.platform, "ios");
  assert.equal(req.user, undefined, "it never touches the account");
  assert.equal(req.session, undefined);

  const bare = { get: () => undefined };
  installedClientMiddleware(bare, {}, () => {});
  assert.equal(bare.installedClient, UNKNOWN_CLIENT);
});
