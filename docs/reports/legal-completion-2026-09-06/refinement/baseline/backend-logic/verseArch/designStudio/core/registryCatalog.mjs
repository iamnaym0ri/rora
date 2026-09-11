import { failRegistry } from "./registryDiagnostics.mjs";

export const DESIGN_STUDIO_CATALOG_SCHEMA_VERSION = "1.0.0";
export const DESIGN_CONTROL_REGISTRY_VERSION = "1";
export const DESIGN_PREVIEW_REGISTRY_VERSION = "1";
// DS-RP: `1.1.0` is the reviewed named-preset successor. Both versions are
// listed exactly; an unlisted version has no fallback and fails closed.
export const SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS = Object.freeze([
  "1.0.0",
  "1.1.0",
  "1.2.0",
  // DS-R5: the responsive-applicability successor.
  "1.3.0",
]);
export const SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS = Object.freeze(["1.0.0", "1.1.0"]);
export const REGISTRY_ENTRY_STATUSES = Object.freeze([
  "active",
  "experimental",
  "deprecated",
  "testOnly",
]);

const STABLE_KEY = /^[A-Za-z][A-Za-z0-9]*(?:[._:-][A-Za-z0-9]+)*$/;
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const VALUE_KINDS = Object.freeze([
  "enum",
  "boolean",
  "color",
  "number",
  "fontFamily",
  "fontWeight",
  "length",
  "shadow",
  "resourceImage",
  "paint",
]);
const SCOPE_KINDS = Object.freeze(["verse", "surface", "group", "entity"]);

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function deepFreezeRegistryValue(value, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) deepFreezeRegistryValue(child, seen);
  return Object.freeze(value);
}

function cloneDeclarative(value, path = "$", seen = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return Object.is(value, -0) ? 0 : value;
  if (Array.isArray(value)) {
    if (seen.has(value)) failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.cycle" });
    seen.add(value);
    const output = value.map((entry, index) => cloneDeclarative(entry, `${path}/${index}`, seen));
    seen.delete(value);
    return output;
  }
  if (!isPlainObject(value) || seen.has(value)) {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.nonDeclarative" });
  }
  seen.add(value);
  const output = {};
  for (const key of Object.keys(value).sort()) {
    if (key.length > 128 || value[key] === undefined) {
      failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.invalidMember" });
    }
    output[key] = cloneDeclarative(value[key], `${path}/${key}`, seen);
  }
  seen.delete(value);
  return output;
}

export function canonicalRegistryJson(value) {
  return JSON.stringify(cloneDeclarative(value));
}

function assertExactKeys(value, required, optional = []) {
  if (!isPlainObject(value)) failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.object" });
  const allowed = new Set([...required, ...optional]);
  if (required.some((key) => !Object.prototype.hasOwnProperty.call(value, key))) {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.missingField" });
  }
  if (Object.keys(value).some((key) => !allowed.has(key))) {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.unknownField" });
  }
}

function stableKey(value, reasonKey = "catalog.invalidKey") {
  if (typeof value !== "string" || value.length > 120 || !STABLE_KEY.test(value)) {
    failRegistry("catalog_parity_mismatch", { reasonKey });
  }
  return value;
}

function semver(value) {
  if (typeof value !== "string" || !SEMVER.test(value)) {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.invalidVersion" });
  }
  return value;
}

function uniqueSorted(values, allowed, reasonKey) {
  if (!Array.isArray(values) || values.some((value) => !allowed.includes(value))) {
    failRegistry("catalog_parity_mismatch", { reasonKey });
  }
  if (new Set(values).size !== values.length) {
    failRegistry("catalog_parity_mismatch", { reasonKey: `${reasonKey}.duplicate` });
  }
  return [...values].sort();
}

function parseControlDefinition(input) {
  assertExactKeys(input, [
    "key",
    "version",
    "status",
    "mode",
    "supportedValueKinds",
    "supportedUnits",
    "supportsScopes",
    "compatibilityVersion",
    "loaderKey",
    "accessibilityContract",
    "operationContract",
    "contractCompatibility",
    "requiredAuthorityHooks",
    "testOnly",
  ]);
  if (!REGISTRY_ENTRY_STATUSES.includes(input.status)) {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.control.status" });
  }
  if (input.mode !== "single" && input.mode !== "compound_capable") {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.control.mode" });
  }
  if (typeof input.testOnly !== "boolean") {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.control.testOnly" });
  }
  assertExactKeys(input.contractCompatibility, [
    "shapeContractSchemaVersions",
    "presentationCapabilityVersions",
  ]);
  assertExactKeys(input.accessibilityContract, [
    "labelRequired",
    "errorAnnouncement",
    "keyboardContractKey",
  ]);
  assertExactKeys(input.operationContract, [
    "supportsSet",
    "supportsDelete",
    "duplicateRule",
    "presetValues",
  ]);
  return {
    key: stableKey(input.key),
    version: semver(input.version),
    status: input.status,
    mode: input.mode,
    supportedValueKinds: uniqueSorted(
      input.supportedValueKinds,
      VALUE_KINDS,
      "catalog.control.valueKinds",
    ),
    supportedUnits: uniqueSorted(
      input.supportedUnits,
      ["unitless", "percent", "ratio", "degrees", "milliseconds", "px", "rem"],
      "catalog.control.units",
    ),
    supportsScopes: uniqueSorted(
      input.supportsScopes,
      SCOPE_KINDS,
      "catalog.control.scopes",
    ),
    compatibilityVersion: semver(input.compatibilityVersion),
    loaderKey: stableKey(input.loaderKey),
    accessibilityContract: cloneDeclarative(input.accessibilityContract),
    operationContract: cloneDeclarative(input.operationContract),
    contractCompatibility: {
      shapeContractSchemaVersions: uniqueSorted(
        input.contractCompatibility.shapeContractSchemaVersions,
        SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS,
        "catalog.control.contractSchemas",
      ),
      presentationCapabilityVersions: uniqueSorted(
        input.contractCompatibility.presentationCapabilityVersions,
        SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS,
        "catalog.control.capabilityVersions",
      ),
    },
    requiredAuthorityHooks: Array.isArray(input.requiredAuthorityHooks)
      ? input.requiredAuthorityHooks.map((key) => stableKey(key)).sort()
      : failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.control.authorityHooks" }),
    testOnly: input.testOnly,
  };
}

function parsePreviewDefinition(input) {
  assertExactKeys(input, [
    "key",
    "version",
    "status",
    "recipeCompatibility",
    "surfaceCompatibility",
    "contractCompatibility",
    "loaderKey",
    "fixtureKey",
    "supportedFrames",
    "supportedStates",
    "supportedTargetKinds",
    "privacyContract",
    "transportContract",
    "testOnly",
  ]);
  if (!REGISTRY_ENTRY_STATUSES.includes(input.status) || typeof input.testOnly !== "boolean") {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.preview.status" });
  }
  assertExactKeys(input.contractCompatibility, [
    "shapeContractSchemaVersions",
    "presentationCapabilityVersions",
  ]);
  assertExactKeys(input.privacyContract, [
    "fixtureOnly",
    "syntheticIdentitiesOnly",
    "profileFieldsContractKey",
  ]);
  assertExactKeys(input.transportContract, [
    "network",
    "storage",
    "timers",
    "randomness",
    "clock",
    "mutationAuthority",
  ]);
  const stableList = (values, reasonKey) => {
    if (!Array.isArray(values) || values.length < 1) {
      failRegistry("catalog_parity_mismatch", { reasonKey });
    }
    const normalized = values.map((value) => stableKey(value));
    if (new Set(normalized).size !== normalized.length) {
      failRegistry("catalog_parity_mismatch", { reasonKey: `${reasonKey}.duplicate` });
    }
    return normalized.sort();
  };
  return {
    key: stableKey(input.key),
    version: semver(input.version),
    status: input.status,
    recipeCompatibility: stableList(input.recipeCompatibility, "catalog.preview.recipes"),
    surfaceCompatibility: stableList(input.surfaceCompatibility, "catalog.preview.surfaces"),
    contractCompatibility: {
      shapeContractSchemaVersions: uniqueSorted(
        input.contractCompatibility.shapeContractSchemaVersions,
        SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS,
        "catalog.preview.contractSchemas",
      ),
      presentationCapabilityVersions: uniqueSorted(
        input.contractCompatibility.presentationCapabilityVersions,
        SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS,
        "catalog.preview.capabilityVersions",
      ),
    },
    loaderKey: stableKey(input.loaderKey),
    fixtureKey: stableKey(input.fixtureKey),
    supportedFrames: stableList(input.supportedFrames, "catalog.preview.frames"),
    supportedStates: stableList(input.supportedStates, "catalog.preview.states"),
    supportedTargetKinds: stableList(input.supportedTargetKinds, "catalog.preview.targets"),
    privacyContract: cloneDeclarative(input.privacyContract),
    transportContract: cloneDeclarative(input.transportContract),
    testOnly: input.testOnly,
  };
}

function parseSimpleDefinition(input, kind) {
  const fields = kind === "renderer"
    ? ["key", "recipeCompatibility", "testOnly"]
    : ["key", "version", "viewers", "requiredFields", "optionalFields", "testOnly"];
  assertExactKeys(input, fields);
  if (typeof input.testOnly !== "boolean") {
    failRegistry("catalog_parity_mismatch", { reasonKey: `catalog.${kind}.testOnly` });
  }
  const output = cloneDeclarative(input);
  output.key = stableKey(input.key);
  if (kind === "renderer") {
    if (!Array.isArray(input.recipeCompatibility) || input.recipeCompatibility.length < 1) {
      failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.renderer.recipes" });
    }
    output.recipeCompatibility = input.recipeCompatibility.map((key) => stableKey(key)).sort();
    if (new Set(output.recipeCompatibility).size !== output.recipeCompatibility.length) {
      failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.renderer.recipes.duplicate" });
    }
  } else {
    output.version = semver(input.version);
    output.viewers = uniqueSorted(
      input.viewers,
      ["self", "member", "public"],
      "catalog.profilePayload.viewers",
    );
    for (const field of ["requiredFields", "optionalFields"]) {
      if (!Array.isArray(input[field])) {
        failRegistry("catalog_parity_mismatch", { reasonKey: `catalog.profilePayload.${field}` });
      }
      output[field] = input[field].map((key) => stableKey(key)).sort();
      if (new Set(output[field]).size !== output[field].length) {
        failRegistry("catalog_parity_mismatch", {
          reasonKey: `catalog.profilePayload.${field}.duplicate`,
        });
      }
    }
    if (output.optionalFields.some((field) => output.requiredFields.includes(field))) {
      failRegistry("catalog_parity_mismatch", {
        reasonKey: "catalog.profilePayload.fieldOverlap",
      });
    }
  }
  return output;
}

function sortedUniqueDefinitions(inputs, parser, reasonKey) {
  if (!Array.isArray(inputs)) failRegistry("catalog_parity_mismatch", { reasonKey });
  const definitions = inputs.map(parser).sort((left, right) => left.key.localeCompare(right.key));
  const keys = definitions.map((entry) => entry.key);
  if (new Set(keys).size !== keys.length) {
    failRegistry("catalog_parity_mismatch", { reasonKey: `${reasonKey}.duplicate` });
  }
  return definitions;
}

const contractCompatibility = Object.freeze({
  shapeContractSchemaVersions: SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS,
  presentationCapabilityVersions: SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS,
});
const allScopes = Object.freeze(["verse", "surface", "group", "entity"]);
const standardAccessibility = Object.freeze({
  labelRequired: true,
  errorAnnouncement: "polite",
  keyboardContractKey: "native_or_documented.v1",
});
const singleOperations = Object.freeze({
  supportsSet: true,
  supportsDelete: true,
  duplicateRule: "last_input_wins",
  presetValues: "none",
});

function control(
  key,
  supportedValueKinds,
  {
    units = [],
    mode = "single",
    status = "active",
    operationContract = singleOperations,
    requiredAuthorityHooks = [],
    testOnly = false,
  } = {},
) {
  return {
    key,
    version: "1.0.0",
    status,
    mode,
    supportedValueKinds,
    supportedUnits: units,
    supportsScopes: allScopes,
    compatibilityVersion: "1.0.0",
    loaderKey: `loader.${key}`,
    accessibilityContract: standardAccessibility,
    operationContract,
    contractCompatibility,
    requiredAuthorityHooks,
    testOnly,
  };
}

const CONTROL_DEFINITIONS = [
  control("boolean.toggle.v1", ["boolean"]),
  control("color.palette.v1", ["color"], {
    mode: "compound_capable",
    operationContract: {
      ...singleOperations,
      presetValues: "recipe_owned_descriptor_required",
    },
  }),
  control("color.solid.v1", ["color"]),
  control("enum.segmented.v1", ["enum"]),
  control("enum.select.v1", ["enum"]),
  control("inherit.reset.v1", VALUE_KINDS, {
    operationContract: {
      supportsSet: false,
      supportsDelete: true,
      duplicateRule: "last_input_wins",
      presetValues: "none",
    },
  }),
  control("length.range.v1", ["length"], { units: ["px", "rem"] }),
  // DS-RP closure — the background paint control. It edits mode (solid /
  // linear / radial), angle, radial shape and focal point, and 2–5 ordered
  // stops, all inside the bounds the property's own value schema declares. It
  // is compound-capable because one paint change is several coordinated stop
  // edits, but it still emits ordinary DS-R1 set/delete operations and invents
  // no recipe values.
  control("paint.surface.v1", ["paint"], {
    mode: "compound_capable",
    operationContract: {
      ...singleOperations,
      presetValues: "recipe_owned_descriptor_required",
    },
  }),
  control("number.range.v1", ["number"], {
    units: ["unitless", "percent", "ratio", "degrees", "milliseconds"],
  }),
  control("radius.range.v1", ["length"], { units: ["px", "rem"] }),
  control("resource.image.v1", ["resourceImage"], {
    status: "experimental",
    requiredAuthorityHooks: ["resourceCore.descriptorAuthority.v1"],
  }),
  control("shadow.preset.v1", ["shadow"]),
  control("spacing.range.v1", ["length"], { units: ["px", "rem"] }),
  control("typography.family.v1", ["fontFamily"]),
  control("typography.weight.v1", ["fontWeight"]),
];

const transportFree = Object.freeze({
  network: "forbidden",
  storage: "forbidden",
  timers: "forbidden",
  randomness: "forbidden",
  clock: "forbidden",
  mutationAuthority: "none",
});
const fixturePrivacy = Object.freeze({
  fixtureOnly: true,
  syntheticIdentitiesOnly: true,
  profileFieldsContractKey: "none",
});
const profileFixturePrivacy = Object.freeze({
  fixtureOnly: true,
  syntheticIdentitiesOnly: true,
  profileFieldsContractKey: "synthetic.safeProfilePayload",
});
// DS-R5: the real recipe's profile preview is still fixture-only and still
// carries synthetic identities. What is real is the payload CONTRACT it is
// declared against, so the preview can never drift from the safe projection.
const channelHubProfilePrivacy = Object.freeze({
  fixtureOnly: true,
  syntheticIdentitiesOnly: true,
  profileFieldsContractKey: "channel_hub.member_profile",
});
const allFrames = Object.freeze(["desktop", "tablet", "phone", "zoom_200"]);
const allStates = Object.freeze([
  "default",
  "selected",
  "unread",
  "empty",
  "loading",
  "error",
  "unsupported",
]);

// DS-RP — the switchboard-shaped synthetic recipe evaluates presets across the
// real responsive breakpoints and the real state vocabulary of a chat floor.
// These are stable keys only; they carry no viewport CSS or component code.
const switchboardFrames = Object.freeze([
  "desktop_1440",
  "desktop_1280",
  "tablet_1024",
  "tablet_768",
  "phone_390",
  "phone_320",
  "zoom_200",
]);
const switchboardStates = Object.freeze([
  "default",
  "selected",
  "unread",
  "dense",
  "private",
  "postingDisabled",
  "loading",
  "empty",
  "stale",
  "offline",
  "error",
  "denied",
  "people",
  "material",
  "reference",
  "focus",
  "unsupported",
]);
const SWITCHBOARD_RECIPE = "synthetic_switchboard_recipe";
const SWITCHBOARD_SURFACES = Object.freeze([
  "verse_shell",
  "domain_mast",
  "floor",
  "channel_node",
  "stage",
  "composer",
  "context_pane",
  "profile_card",
]);
// One stable synthetic content set is shared by every switchboard preview so a
// preset comparison reflects styling, never content drift.
const SWITCHBOARD_FIXTURE = "fixture.synthetic.switchboardComposition.v1";

// ── DS-R5 — the real Channel Hub recipe ─────────────────────────────────────
// Stable keys only. The frames are the reviewed Design Studio frames; the
// classes they belong to are declared by the contract's responsive
// applicability region, never here.
const CHANNEL_HUB_RECIPE = "channel_hub";
const CHANNEL_HUB_SURFACES = Object.freeze([
  "verse_shell",
  "domain_mast",
  "floor",
  "channel_node",
  "stage",
  "composer",
  "context_pane",
  "profile_overlay",
]);
const channelHubFrames = Object.freeze([
  "desktop_1440",
  "desktop_1280",
  "tablet_1024",
  "tablet_768",
  "phone_390",
  "phone_320",
  "zoom_200",
]);
const channelHubStates = Object.freeze([
  "default",
  "selected",
  "unread",
  "dense",
  "private",
  "postingDisabled",
  "loading",
  "empty",
  "stale",
  "offline",
  "error",
  "denied",
  "people",
  "material",
  "reference",
  "focus",
  "profile",
  "profileEdit",
  "profileUnavailable",
  "unsupported",
]);
// One stable, public-safe specimen set shared by every Channel Hub preview so a
// preset comparison reflects styling, never content drift.
const CHANNEL_HUB_FIXTURE = "fixture.channelHub.composition.v1";

// ── The real Reader recipe ──────────────────────────────────────────────────
// Eight surfaces, matching renderer AND preview ownership one-for-one. The
// frames are the reviewed Design Studio frames; which class they belong to is
// declared by the contract's responsive applicability region, never here.
const READER_RECIPE = "reader";
const READER_SURFACES = Object.freeze([
  "reader_shell",
  "top_mast",
  "archive_identity",
  "topic_rail",
  "curator_card",
  "featured_work",
  "works",
  "discussion",
]);
const readerFrames = Object.freeze([
  "desktop_1440",
  "desktop_1280",
  "tablet_1024",
  "tablet_768",
  "phone_390",
  "phone_320",
  "zoom_200",
]);
const readerStates = Object.freeze([
  "default",
  "selected",
  "featured",
  "populated",
  "empty",
  "longTitle",
  "longTopics",
  "private",
  "members",
  "owner",
  "member",
  "loading",
  "stale",
  "offline",
  "error",
  "denied",
  "paper",
  "curator",
  "curatorEmpty",
  "curatorLinks",
  "discussionEmpty",
  "discussionPopulated",
]);
// One stable, public-safe specimen set shared by every Reader preview so a
// preset comparison reflects styling, never content drift.
const READER_FIXTURE = "fixture.reader.composition.v1";
// The curator surfaces render a NAME and a BIOGRAPHY, so their fixtures declare
// the same explicit synthetic-identity privacy contract the Channel Hub profile
// preview does — no production member ever reaches a preview. The Reader's
// curator projection is not a declared profile payload, so the payload contract
// key stays `none` rather than naming a Channel Hub surface.
const readerCuratorPrivacy = Object.freeze({
  fixtureOnly: true,
  syntheticIdentitiesOnly: true,
  profileFieldsContractKey: "none",
});

// The real Showcase recipe. Every declared surface has a transport-free,
// synthetic production preview; the composition preview is compatible with
// the complete ordered surface set so the generic Studio can select it without
// knowing anything Showcase-specific.
const SHOWCASE_RECIPE = "showcase_wall";
const SHOWCASE_SURFACES = Object.freeze([
  "showcase_shell",
  "home_rail",
  "rail_sections",
  "wall_canvas",
  "verse_identity",
  "featuring_heading",
  "works_heading",
  "work_plate",
  "work_detail_story",
  "series",
  "artist",
  "studio_materials",
  "composer",
  "work_discussion",
  "composition",
]);
const showcaseFrames = Object.freeze([
  "desktop_1440", "desktop_1280", "tablet_1024", "tablet_768",
  "phone_390", "phone_320", "zoom_200",
]);
const showcaseStates = Object.freeze([
  "default", "selected", "featured", "populated", "empty", "longTitle",
  "owner", "member", "public", "loading", "stale", "offline", "error",
  "denied", "discussionEmpty", "discussionPopulated",
]);
const SHOWCASE_FIXTURE = "fixture.showcase.composition.v1";

function preview(
  key,
  recipes,
  surfaces,
  fixtureKey,
  {
    states = allStates,
    frames = allFrames,
    targets = ["surface"],
    privacyContract = fixturePrivacy,
    status = "testOnly",
    testOnly = true,
  } = {},
) {
  return {
    key,
    version: "1.0.0",
    status,
    recipeCompatibility: recipes,
    surfaceCompatibility: surfaces,
    contractCompatibility,
    loaderKey: `loader.${key}`,
    fixtureKey,
    supportedFrames: frames,
    supportedStates: states,
    supportedTargetKinds: targets,
    privacyContract,
    transportContract: transportFree,
    testOnly,
  };
}

// DS-R5 — the real, production-eligible recipe family. It is kept in its own
// array so `createProductionRegistryCatalogProjection()` never has to reference
// the synthetic arrays: a filter over the combined list would drag every
// synthetic key into the production bundle even though none of them survives
// the filter.
const PRODUCTION_PREVIEW_DEFINITIONS = /* @__PURE__ */ (() => [
  ...CHANNEL_HUB_SURFACES.map((surfaceKey) =>
    preview(
      `channelHub.preview.${surfaceKey}.v1`,
      [CHANNEL_HUB_RECIPE],
      [surfaceKey],
      CHANNEL_HUB_FIXTURE,
      {
        states: channelHubStates,
        frames: channelHubFrames,
        targets: ["verse"],
        privacyContract: surfaceKey === "profile_overlay"
          ? channelHubProfilePrivacy
          : fixturePrivacy,
        status: "active",
        testOnly: false,
      },
    )),
  preview(
    "channelHub.compositionPreview.v1",
    [CHANNEL_HUB_RECIPE],
    CHANNEL_HUB_SURFACES,
    CHANNEL_HUB_FIXTURE,
    {
      states: channelHubStates,
      frames: channelHubFrames,
      targets: ["verse"],
      privacyContract: channelHubProfilePrivacy,
      status: "active",
      testOnly: false,
    },
  ),
  ...READER_SURFACES.map((surfaceKey) =>
    preview(
      `reader.preview.${surfaceKey}.v1`,
      [READER_RECIPE],
      [surfaceKey],
      READER_FIXTURE,
      {
        states: readerStates,
        frames: readerFrames,
        targets: ["verse"],
        privacyContract: surfaceKey === "curator_card" ? readerCuratorPrivacy : fixturePrivacy,
        status: "active",
        testOnly: false,
      },
    )),
  preview(
    "reader.compositionPreview.v1",
    [READER_RECIPE],
    READER_SURFACES,
    READER_FIXTURE,
    {
      states: readerStates,
      frames: readerFrames,
      targets: ["verse"],
      privacyContract: readerCuratorPrivacy,
      status: "active",
      testOnly: false,
    },
  ),
  ...SHOWCASE_SURFACES.map((surfaceKey) =>
    preview(
      `showcase.preview.${surfaceKey}.v1`,
      [SHOWCASE_RECIPE],
      [surfaceKey],
      SHOWCASE_FIXTURE,
      {
        states: showcaseStates,
        frames: showcaseFrames,
        targets: ["verse"],
        status: "active",
        testOnly: false,
      },
    )),
  preview(
    "showcase.compositionPreview.v1",
    [SHOWCASE_RECIPE],
    SHOWCASE_SURFACES,
    SHOWCASE_FIXTURE,
    {
      states: showcaseStates,
      frames: showcaseFrames,
      targets: ["verse"],
      status: "active",
      testOnly: false,
    },
  ),
])();

const PRODUCTION_RENDERER_DEFINITIONS = /* @__PURE__ */ (() => [
  { key: "channelHub.recipeRenderer.v1", recipeCompatibility: [CHANNEL_HUB_RECIPE], testOnly: false },
  ...CHANNEL_HUB_SURFACES.map((surfaceKey) => ({
    key: `channelHub.renderer.${surfaceKey}.v1`,
    recipeCompatibility: [CHANNEL_HUB_RECIPE],
    testOnly: false,
  })),
  { key: "reader.recipeRenderer.v1", recipeCompatibility: [READER_RECIPE], testOnly: false },
  ...READER_SURFACES.map((surfaceKey) => ({
    key: `reader.renderer.${surfaceKey}.v1`,
    recipeCompatibility: [READER_RECIPE],
    testOnly: false,
  })),
  { key: "showcase.recipeRenderer.v1", recipeCompatibility: [SHOWCASE_RECIPE], testOnly: false },
  ...SHOWCASE_SURFACES.map((surfaceKey) => ({
    key: `showcase.renderer.${surfaceKey}.v1`,
    recipeCompatibility: [SHOWCASE_RECIPE],
    testOnly: false,
  })),
])();

const PRODUCTION_PROFILE_PAYLOAD_DEFINITIONS = [{
  // DS-R5 — the real Channel Hub member profile payload. Kind and version are
  // the server-owned `CHANNEL_HUB_PROFILE_KIND` / `CHANNEL_HUB_PROFILE_VERSION`
  // published by the recipe's own profile contract module.
  //
  // There is no `public` viewer: every profile route is authenticated, and the
  // remaining relationships (owner / moderator / restricted / removed /
  // unavailable) are server-derived RUNTIME states, not payload audiences.
  //
  // The field lists are the COMPLETE viewer-safe surface of the shipped
  // serializer, written with its own paths. `required` is exactly what
  // `buildMemberProfileProjection` emits on every branch, including the
  // tombstone: a name (falling back to a safe literal), an availability state
  // for each medium, the membership state, the appearance source, and the
  // freshness pair. Everything else is genuinely omittable, and absence is a
  // complete state rather than an error.
  //
  // `viewer.relationship` / `viewer.editableFields` / `viewer.availableActions`
  // are deliberately NOT declared. They are server-derived authority, and a
  // Shape Contract must never become the place that decides who may edit or act
  // on a member's profile. The DS-R5 closure suite proves the declared set plus
  // that server-derived set equals exactly what the renderer consumes.
  key: "channel_hub.member_profile",
  version: "1.0.0",
  viewers: ["member", "self"],
  requiredFields: [
    "appearance.appearanceSource",
    "freshness.generatedAt",
    "freshness.profileRevision",
    "identity.avatarAvailability",
    "identity.bannerAvailability",
    "identity.displayName",
    "membership.membershipState",
  ],
  optionalFields: [
    "appearance.profileBackgroundPaint",
    "content.bio",
    "content.bioAvailability",
    "content.music",
    "content.musicAvailability",
    "identity.avatarDescriptor",
    "identity.bannerDescriptor",
    "identity.publicIdentifier",
    "membership.displayRole",
    "membership.joinedAt",
    "membership.presence",
  ],
  testOnly: false,
}, {
  // The Reader's curator projection. It is the COMPLETE viewer-safe surface of
  // `projectCurator` in `readerRuntimeService.js` — four fields and no more.
  //
  // Everything the stored subaccount document also holds (username-change
  // history, moderation snapshots, storage descriptors, canvas paint, the
  // account identifier) is absent because the projection is an ALLOWLIST rather
  // than a redaction: a field that is not built cannot leak.
  //
  // `display_name` is required because the projection always emits one, falling
  // back to the literal "Curator" rather than to the archive's own name. The
  // other three are genuinely omittable and absence is a complete state — an
  // archive whose curator has written no biography is not an error.
  key: "reader.curator_profile",
  version: "1.0.0",
  // Every Reader runtime route requires an ACTIVE membership, so there is no
  // public audience for this payload.
  viewers: ["member", "self"],
  requiredFields: ["display_name"],
  optionalFields: ["avatar", "bio", "links"],
  testOnly: false,
}];

const PREVIEW_DEFINITIONS = /* @__PURE__ */ (() => [
  preview(
    "synthetic.channel.nodePreview.v1",
    ["synthetic_channel_recipe"],
    ["channel_node"],
    "fixture.synthetic.channelNode.v1",
    { targets: ["entity", "group", "surface", "verse"] },
  ),
  preview(
    "synthetic.channel.profilePreview.v1",
    ["synthetic_channel_recipe"],
    ["profile_card"],
    "fixture.synthetic.profileCard.v1",
    { privacyContract: profileFixturePrivacy, targets: ["surface", "verse"] },
  ),
  preview(
    "synthetic.channel.verseShellPreview.v1",
    ["synthetic_channel_recipe"],
    ["verse_shell"],
    "fixture.synthetic.verseShell.v1",
    { targets: ["surface", "verse"] },
  ),
  preview(
    "synthetic.generic.paletteSurfacePreview.v1",
    ["synthetic_channel_recipe", "synthetic_minimal_recipe"],
    ["canvas", "verse_shell"],
    "fixture.synthetic.paletteSurface.v1",
    { states: ["default", "unsupported"], targets: ["specimen"] },
  ),
  preview(
    "synthetic.generic.typographyPreview.v1",
    ["synthetic_channel_recipe", "synthetic_minimal_recipe"],
    ["canvas", "channel_node"],
    "fixture.synthetic.typography.v1",
    { states: ["default", "error"], targets: ["specimen"] },
  ),
  preview(
    "synthetic.minimal.canvasPreview.v1",
    ["synthetic_minimal_recipe"],
    ["canvas"],
    "fixture.synthetic.canvas.v1",
    { targets: ["surface", "verse"] },
  ),
  // DS-RP — one preview per declared switchboard surface plus one whole
  // composition preview. All remain synthetic, test-only, and transport-free.
  ...SWITCHBOARD_SURFACES.map((surfaceKey) =>
    preview(
      `synthetic.switchboard.preview.${surfaceKey}.v1`,
      [SWITCHBOARD_RECIPE],
      [surfaceKey],
      SWITCHBOARD_FIXTURE,
      {
        states: switchboardStates,
        frames: switchboardFrames,
        targets: ["entity", "group", "surface", "verse"],
        privacyContract: surfaceKey === "profile_card"
          ? profileFixturePrivacy
          : fixturePrivacy,
      },
    )),
  preview(
    "synthetic.switchboard.compositionPreview.v1",
    [SWITCHBOARD_RECIPE],
    SWITCHBOARD_SURFACES,
    SWITCHBOARD_FIXTURE,
    {
      states: switchboardStates,
      frames: switchboardFrames,
      targets: ["surface", "verse"],
      privacyContract: profileFixturePrivacy,
    },
  ),
  // The REAL Channel Hub family is defined once, above, and merged here so the
  // full development catalog still describes everything the Studio can see.
  ...PRODUCTION_PREVIEW_DEFINITIONS,
  preview(
    "synthetic.unsupported.missingPreview.v1",
    ["synthetic_minimal_recipe"],
    ["canvas"],
    "fixture.synthetic.missing.v1",
    {
      states: ["unsupported"],
      targets: ["surface"],
      status: "experimental",
    },
  ),
])();

const RENDERER_DEFINITIONS = /* @__PURE__ */ (() => [
  { key: "synthetic.channel.nodeRenderer.v1", recipeCompatibility: ["synthetic_channel_recipe"], testOnly: true },
  { key: "synthetic.channel.profileRenderer.v1", recipeCompatibility: ["synthetic_channel_recipe"], testOnly: true },
  { key: "synthetic.channel.recipeRenderer.v1", recipeCompatibility: ["synthetic_channel_recipe"], testOnly: true },
  { key: "synthetic.channel.verseShellRenderer.v1", recipeCompatibility: ["synthetic_channel_recipe"], testOnly: true },
  { key: "synthetic.minimal.canvasRenderer.v1", recipeCompatibility: ["synthetic_minimal_recipe"], testOnly: true },
  { key: "synthetic.minimal.recipeRenderer.v1", recipeCompatibility: ["synthetic_minimal_recipe"], testOnly: true },
  // DS-RP — recipe-owned renderer identities for the switchboard-shaped
  // synthetic recipe. No production renderer is claimed or re-registered.
  { key: "synthetic.switchboard.recipeRenderer.v1", recipeCompatibility: [SWITCHBOARD_RECIPE], testOnly: true },
  ...SWITCHBOARD_SURFACES.map((surfaceKey) => ({
    key: `synthetic.switchboard.renderer.${surfaceKey}.v1`,
    recipeCompatibility: [SWITCHBOARD_RECIPE],
    testOnly: true,
  })),
  // DS-R5 — the real Channel Hub renderer identities. These are the first
  // non-testOnly renderers in the catalog: the frozen contract and the
  // recipe-owned Switchboard renderer they name ship together.
  ...PRODUCTION_RENDERER_DEFINITIONS,
])();

const PROFILE_PAYLOAD_DEFINITIONS = [{
  key: "synthetic.safeProfilePayload",
  version: "1.0.0",
  viewers: ["member", "public", "self"],
  requiredFields: ["avatar", "display_name"],
  optionalFields: ["bio"],
  testOnly: true,
}, ...PRODUCTION_PROFILE_PAYLOAD_DEFINITIONS];

export function createDesignStudioRegistryCatalog(input) {
  assertExactKeys(input, [
    "catalogSchemaVersion",
    "controlRegistryVersion",
    "previewRegistryVersion",
    "shapeContractSchemaVersions",
    "presentationCapabilityVersions",
    "controlDefinitions",
    "previewDefinitions",
    "rendererDefinitions",
    "profilePayloadDefinitions",
  ]);
  if (input.catalogSchemaVersion !== DESIGN_STUDIO_CATALOG_SCHEMA_VERSION) {
    failRegistry("catalog_parity_mismatch", { reasonKey: "catalog.schemaVersion" });
  }
  if (
    input.controlRegistryVersion !== DESIGN_CONTROL_REGISTRY_VERSION
    || input.previewRegistryVersion !== DESIGN_PREVIEW_REGISTRY_VERSION
  ) {
    failRegistry("unknown_registry_version");
  }
  const normalized = {
    catalogSchemaVersion: DESIGN_STUDIO_CATALOG_SCHEMA_VERSION,
    controlRegistryVersion: DESIGN_CONTROL_REGISTRY_VERSION,
    previewRegistryVersion: DESIGN_PREVIEW_REGISTRY_VERSION,
    shapeContractSchemaVersions: uniqueSorted(
      input.shapeContractSchemaVersions,
      SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS,
      "catalog.shapeContractSchemas",
    ),
    presentationCapabilityVersions: uniqueSorted(
      input.presentationCapabilityVersions,
      SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS,
      "catalog.presentationCapabilities",
    ),
    controlDefinitions: sortedUniqueDefinitions(
      input.controlDefinitions,
      parseControlDefinition,
      "catalog.controls",
    ),
    previewDefinitions: sortedUniqueDefinitions(
      input.previewDefinitions,
      parsePreviewDefinition,
      "catalog.previews",
    ),
    rendererDefinitions: sortedUniqueDefinitions(
      input.rendererDefinitions,
      (entry) => parseSimpleDefinition(entry, "renderer"),
      "catalog.renderers",
    ),
    profilePayloadDefinitions: sortedUniqueDefinitions(
      input.profilePayloadDefinitions,
      (entry) => parseSimpleDefinition(entry, "profilePayload"),
      "catalog.profilePayloads",
    ),
  };
  canonicalRegistryJson(normalized);
  return deepFreezeRegistryValue(normalized);
}

export const DESIGN_STUDIO_REGISTRY_CATALOG = /* @__PURE__ */ createDesignStudioRegistryCatalog({
  catalogSchemaVersion: DESIGN_STUDIO_CATALOG_SCHEMA_VERSION,
  controlRegistryVersion: DESIGN_CONTROL_REGISTRY_VERSION,
  previewRegistryVersion: DESIGN_PREVIEW_REGISTRY_VERSION,
  shapeContractSchemaVersions: SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS,
  presentationCapabilityVersions: SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS,
  controlDefinitions: CONTROL_DEFINITIONS,
  previewDefinitions: PREVIEW_DEFINITIONS,
  rendererDefinitions: RENDERER_DEFINITIONS,
  profilePayloadDefinitions: PROFILE_PAYLOAD_DEFINITIONS,
});

// Production client projection. Generic control families are real product
// capabilities. Preview / renderer / profile entries reach production only when
// a REAL recipe's frozen contract and renderer ship together — which is exactly
// what DS-R5 does for Channel Hub. Everything synthetic and test-only is still
// filtered out here rather than being trusted to filter itself downstream.
// It references the PRODUCTION arrays directly rather than filtering the full
// catalog: a filter would still name every synthetic definition, so the whole
// DS-RP proof family would land in the shipped bundle even though none of it
// survives the filter.
export function createProductionRegistryCatalogProjection() {
  return createDesignStudioRegistryCatalog({
    catalogSchemaVersion: DESIGN_STUDIO_CATALOG_SCHEMA_VERSION,
    controlRegistryVersion: DESIGN_CONTROL_REGISTRY_VERSION,
    previewRegistryVersion: DESIGN_PREVIEW_REGISTRY_VERSION,
    shapeContractSchemaVersions: SUPPORTED_SHAPE_CONTRACT_SCHEMA_VERSIONS,
    presentationCapabilityVersions: SUPPORTED_PRESENTATION_CAPABILITY_VERSIONS,
    controlDefinitions: CONTROL_DEFINITIONS,
    previewDefinitions: PRODUCTION_PREVIEW_DEFINITIONS,
    rendererDefinitions: PRODUCTION_RENDERER_DEFINITIONS,
    profilePayloadDefinitions: PRODUCTION_PROFILE_PAYLOAD_DEFINITIONS,
  });
}

export function createRegistryCatalogProjection(catalog = DESIGN_STUDIO_REGISTRY_CATALOG) {
  const validated = createDesignStudioRegistryCatalog(cloneDeclarative(catalog));
  return deepFreezeRegistryValue(cloneDeclarative(validated));
}

export function assertRegistryCatalogParity(left, right) {
  if (canonicalRegistryJson(left) !== canonicalRegistryJson(right)) {
    failRegistry("catalog_parity_mismatch");
  }
  return true;
}
