/**
 * Channel Hub subaccount manifest contract — pure tests for the
 * compiler's `buildChannelHubAccountPolicy` plus the recipe variants in
 * `diversityCatalog.cjs`. Blueprint §1, §4, §5 (docs/parking2.md).
 *
 * Run with:
 *   node tests/channelHubAccountManifest.mjs
 *
 * Scope:
 *   - 5 v3A variants declare a `channelHubAccount` policy with the
 *     style that maps to the blueprint table.
 *   - `allowedDesignControls.accountStyle` lists all known styles so
 *     the design sheet can offer them.
 *   - `buildChannelHubAccountPolicy` returns null for non-channel_hub
 *     recipes and for channel_hub variants without a policy.
 *   - Owner override via `designProfile.accountStyle` is honored only
 *     when the value is in `allowedAccountStyles`.
 *   - The emitted policy locks the required floor and forwards caps.
 */

import { createRequire } from "module";

const require = createRequire(import.meta.url);
const compiler = require("../verseArch/templateCompiler/compiler.cjs");
const diversity = require("../verseArch/templateCompiler/diversityCatalog.cjs");

const { buildChannelHubAccountPolicy } = compiler.__test || {};
if (typeof buildChannelHubAccountPolicy !== "function") {
  console.error("FAIL: compiler.__test.buildChannelHubAccountPolicy is not exported");
  process.exit(1);
}

// `diversityCatalog.cjs` exports the archetype tree under
// `ARCHETYPE_DEFINITIONS`. Each archetype has `recipes.<recipe>.variants`
// and `recipes.<recipe>.allowedDesignControls`.
const channelHub = diversity?.ARCHETYPE_DEFINITIONS?.chat_community?.recipes?.channel_hub;
const resolvedVariants = channelHub?.variants || null;
const allowedControls  = channelHub?.allowedDesignControls || null;

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

// ── Variant declarations ────────────────────────────────────────────────

check("5 v3A variants declare channelHubAccount", () => {
  assert(resolvedVariants, "Could not find channel_hub variants in diversityCatalog.cjs");
  const expected = {
    public_community:    "creator_card",
    private_club:        "private_club_card",
    creator_fan_hub:     "creator_card",
    friend_group:        "discord_compact",
    study_project_group: "workspace_compact",
  };
  for (const [variantKey, expectedStyle] of Object.entries(expected)) {
    const variant = resolvedVariants[variantKey];
    assert(variant, `Missing variant: ${variantKey}`);
    const policy = variant.channelHubAccount;
    assert(policy && typeof policy === "object", `${variantKey} missing channelHubAccount`);
    assert(policy.style === expectedStyle, `${variantKey} style: expected ${expectedStyle}, got ${policy.style}`);
    assert(Array.isArray(policy.optionalFields), `${variantKey} optionalFields should be an array`);
    assert(Array.isArray(policy.allowedAccountStyles) && policy.allowedAccountStyles.includes(policy.style),
      `${variantKey} allowedAccountStyles must include its own style`);
  }
});

check("allowedDesignControls.accountStyle lists known styles", () => {
  assert(allowedControls, "Could not find allowedDesignControls.channel_hub");
  assert(Array.isArray(allowedControls.accountStyle), "accountStyle must be an array");
  const required = ["discord_compact", "creator_card", "private_club_card", "workspace_compact", "anonymous_compact"];
  for (const s of required) {
    assert(allowedControls.accountStyle.includes(s), `accountStyle missing: ${s}`);
  }
});

// ── buildChannelHubAccountPolicy ───────────────────────────────────────

check("non-channel_hub recipe → null", () => {
  const out = buildChannelHubAccountPolicy({ recipeKey: "aesthetics", variant: null, designProfile: null });
  assert(out === null, "Expected null for non-channel_hub recipe");
});

check("channel_hub but variant has no policy → null", () => {
  const out = buildChannelHubAccountPolicy({ recipeKey: "channel_hub", variant: { label: "x" }, designProfile: null });
  assert(out === null, "Expected null when variant lacks channelHubAccount");
});

check("variant with valid policy → resolved", () => {
  const variant = {
    channelHubAccount: {
      style: "creator_card",
      optionalFields: ["banner", "bio", "links"],
      allowedAccountStyles: ["creator_card", "discord_compact"],
    },
  };
  const out = buildChannelHubAccountPolicy({ recipeKey: "channel_hub", variant, designProfile: null });
  assert(out, "Expected resolved policy");
  assert(out.style === "creator_card", `style: ${out.style}`);
  assert(out.optionalFields.length === 3, "optionalFields should carry through");
  assert(out.requiredFields.includes("displayName"), "displayName floor missing");
  assert(out.requiredFields.includes("pfp"), "pfp floor missing");
  assert(out.requiredFields.includes("metadata.identifier"), "identifier floor missing");
  assert(out.editableFields.includes("displayName"), "displayName must be editable");
  assert(out.publicFields.includes("banner"), "publicFields must include banner");
  assert(out.caps.displayName.max === 80, "displayName cap should be 80");
  assert(out.caps.bio.max === 400, "bio cap should be 400");
  assert(out.caps.links.max === 6, "links cap should be 6");
});

check("designProfile.accountStyle override honored within allowedAccountStyles", () => {
  const variant = {
    channelHubAccount: {
      style: "creator_card",
      optionalFields: [],
      allowedAccountStyles: ["creator_card", "discord_compact"],
    },
  };
  const out = buildChannelHubAccountPolicy({
    recipeKey: "channel_hub",
    variant,
    designProfile: { accountStyle: "discord_compact" },
  });
  assert(out.style === "discord_compact", `Override should land: got ${out.style}`);
});

check("designProfile.accountStyle override dropped when not allowed", () => {
  const variant = {
    channelHubAccount: {
      style: "creator_card",
      optionalFields: [],
      allowedAccountStyles: ["creator_card"],
    },
  };
  const out = buildChannelHubAccountPolicy({
    recipeKey: "channel_hub",
    variant,
    designProfile: { accountStyle: "workspace_compact" },
  });
  assert(out.style === "creator_card", `Disallowed override must be dropped: got ${out.style}`);
});

check("opaque identifierMode propagates", () => {
  const variant = {
    channelHubAccount: {
      style: "anonymous_compact",
      optionalFields: [],
      allowedAccountStyles: ["anonymous_compact"],
      metadata: { identifierMode: "opaque" },
    },
  };
  const out = buildChannelHubAccountPolicy({ recipeKey: "channel_hub", variant, designProfile: null });
  assert(out.metadata.identifierMode === "opaque", `identifierMode must be opaque: got ${out.metadata.identifierMode}`);
});

// parking3 §15.7 — extraFields[] policy normalization.
check("extraFields[] normalize key/label/type and drop unknown types", () => {
  const variant = {
    channelHubAccount: {
      style: "creator_card",
      optionalFields: ["bio"],
      allowedAccountStyles: ["creator_card"],
      extraFields: [
        { key: "team", label: "Team", type: "text", editable: true, public: true },
        { key: "color", label: "Color", type: "chip", editable: true, public: false },
        { key: "home", label: "Home", type: "url", editable: true, public: true },
        { key: "bogus", label: "Bogus", type: "embed", editable: true, public: true }, // unknown type
        { key: "identifier", label: "ID", type: "text", editable: true, public: true }, // server-owned, dropped
        { key: "", label: "Empty key", type: "text" }, // empty key, dropped
      ],
    },
  };
  const out = buildChannelHubAccountPolicy({ recipeKey: "channel_hub", variant, designProfile: null });
  assert(Array.isArray(out.extraFields), "extraFields must be an array");
  const byKey = Object.fromEntries(out.extraFields.map((f) => [f.key, f]));
  assert(byKey.team && byKey.team.type === "text", "team field preserved");
  assert(byKey.color && byKey.color.type === "chip", "chip type preserved");
  assert(byKey.home && byKey.home.type === "url", "url type preserved");
  // Unknown type coerces to text per defensive default
  assert(byKey.bogus && byKey.bogus.type === "text", "unknown type should coerce to text");
  assert(!byKey.identifier, "server-owned key must be dropped");
  assert(out.extraFields.every((f) => !!f.key), "empty keys must be dropped");
});

check("extraFields[] empty by default", () => {
  const variant = {
    channelHubAccount: {
      style: "discord_compact",
      optionalFields: [],
      allowedAccountStyles: ["discord_compact"],
    },
  };
  const out = buildChannelHubAccountPolicy({ recipeKey: "channel_hub", variant, designProfile: null });
  assert(Array.isArray(out.extraFields) && out.extraFields.length === 0, "extraFields should default to []");
});

// ── Report ─────────────────────────────────────────────────────────────

for (const r of results) {
  const tag = r.status === "PASS" ? "✓" : "✗";
  console.log(`${tag} ${r.name}${r.error ? `\n    ${r.error}` : ""}`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
