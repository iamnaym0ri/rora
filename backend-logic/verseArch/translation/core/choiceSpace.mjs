// Translation Layer V2 — the recipe-agnostic choice-space builder.
//
// A choice space answers one question: *what can the platform actually produce
// for this recipe?* It is the menu a planner selects from AND the allowlist the
// plan validator judges against. Both read the SAME object, or the validator
// would be policing a different world than the planner saw.
//
// Nothing here names a recipe. Everything recipe-specific — which layouts
// exist, which contract to bind, what a container is called, what the framing
// bounds are — arrives from an adapter under `recipes/`. If a recipe key or a
// recipe bound ever appears in this directory, `tests/translationCoreIsolation.mjs`
// fails, which is crude and effective.
//
// Everything is DERIVED at runtime from the existing authorities:
//
//   layouts      <- the recipe's own server-side layout-selection authority
//   presets      <- `contract.presentation.namedPresets` on its production
//                   Shape Contract
//   coordinates  <- `contract.presentation.surfaces[].properties[]`, with the
//                   contract's own `valueSchema` bounds and `baseValues`
//   builderEnums <- the template compiler's builder schema + builder catalog
//
// Nothing is transcribed by hand. Registering a fourth layout or a seventh
// preset widens the choice space with no edit anywhere.
//
// This module is pure: no I/O, no request, no database, no environment read.

import { designStudioDefaultBindingPolicy } from "../../designStudio/designStudioDefaultBindingPolicy.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../../designStudio/productionContractRegistry.js";
import compilerFacade from "../../templateCompiler/index.cjs";

const { listBuilderCatalog } = compilerFacade;

// The builder schema declares `tone` and `privacy` as closed enums; it declares
// `hero.value` only as a free string. The hero palette is deliberately narrowed
// to the builder catalog's REGISTERED palette keys: a planner must not be able
// to invent a palette identifier merely because the compiler would tolerate one.
// (This is why production's observed `dusk` is not offered — it is not a
// registered palette key, it merely survives an unenforced field.)
export const BUILDER_TONES = Object.freeze(["intimate", "expressive", "archival", "electric"]);
export const BUILDER_PRIVACIES = Object.freeze(["invite_only", "unlisted", "public"]);

// Every creatable recipe compiles through the same template. This is a platform
// fact, not a recipe choice — the recipe is carried by `archetype`/`recipe` in
// the builder config, not by the template key.
export const SELF_VERSE_TEMPLATE_KEY = "aesthetic_club";

/**
 * The Shape Contract binding, DERIVED from the contract identity rather than
 * imported from the Design Studio foundation.
 *
 * Not a preference — a boundary. `designStudioLogicalFoundationIsolation`
 * asserts that only files under `verseArch/designStudio/` reference that
 * foundation at all, and the scan is a plain text match over the whole file, so
 * even naming its path in a comment trips it. The projection is six identity
 * fields, pinned to the authority by test.
 */
export function bindingFromContractIdentity(contract) {
  const identity = contract?.identity;
  if (!identity) throw new Error("choiceSpace: contract has no identity");
  return Object.freeze({
    archetypeKey: identity.archetypeKey,
    recipeKey: identity.recipeKey,
    recipeVersion: identity.recipeVersion,
    contractSchemaVersion: identity.contractSchemaVersion,
    presentationCapabilityVersion: identity.presentationCapabilityVersion,
    contractHash: identity.contractHash,
  });
}

/**
 * The contract hash a NEW Verse of this recipe is actually born with.
 *
 * Derived from the very policy `createVerseInstance` uses to stamp
 * `runtime_flags.designStudio`, so a choice space can never describe a contract
 * the Verse will not carry. Never hardcoded: rotating the default binding
 * rotates this automatically.
 */
export function defaultContractHashFor({ archetypeKey, recipeKey, recipeVersion }) {
  const descriptor = designStudioDefaultBindingPolicy.descriptorForRecipeInstance({
    archetypeKey,
    recipeKey,
    recipeVersion,
    instanceStatus: "active",
  });
  return descriptor?.shapeContractBinding?.contractHash || null;
}

/**
 * The current production contract for one recipe.
 *
 * The registry holds frozen contracts AND their successors, keyed by complete
 * binding, so "the contract" is ambiguous without a hash. With none supplied we
 * resolve the default-binding hash rather than picking the newest registered
 * entry — the Verse's binding, not our preference, decides.
 */
export function contractFor({ archetypeKey, recipeKey, recipeVersion, contractHash } = {}) {
  const wanted = contractHash || defaultContractHashFor({ archetypeKey, recipeKey, recipeVersion });
  if (!wanted) return null;
  return PRODUCTION_SHAPE_CONTRACT_REGISTRY.list().find((contract) =>
    contract.identity.archetypeKey === archetypeKey
    && contract.identity.recipeKey === recipeKey
    && contract.identity.recipeVersion === recipeVersion
    && contract.identity.contractHash === wanted) || null;
}

function coordinatesFromContract(contract) {
  const out = [];
  for (const surface of contract.presentation.surfaces) {
    const baseValues = surface.baseValues || {};
    for (const property of surface.properties || []) {
      const schema = property.valueSchema || {};
      out.push(Object.freeze({
        surfaceKey: surface.surfaceKey,
        propertyKey: property.propertyKey,
        controlKey: property.controlKey,
        kind: schema.kind,
        // Present only for the control kinds that declare them. Kept as the
        // contract spells them so the validator never has to translate.
        values: Object.freeze(Array.isArray(schema.values) ? [...schema.values] : null),
        formats: Object.freeze(Array.isArray(schema.formats) ? [...schema.formats] : null),
        modes: Object.freeze(Array.isArray(schema.modes) ? [...schema.modes] : null),
        min: typeof schema.min === "number" ? schema.min : null,
        max: typeof schema.max === "number" ? schema.max : null,
        step: typeof schema.step === "number" ? schema.step : null,
        unit: typeof schema.unit === "string" ? schema.unit : null,
        base: baseValues[property.propertyKey] ?? null,
      }));
    }
  }
  return Object.freeze(out);
}

// `x.preset.independentPress.v1` -> "Independent Press". Used only when a preset
// carries no copy entry, so a newly registered preset is still offerable.
function labelFromPresetKey(presetKey) {
  const stem = String(presetKey || "").split(".").slice(2, -1).join(" ");
  if (!stem) return String(presetKey || "");
  return stem
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase());
}

/**
 * Presets from the contract. `presetCopy` is the adapter's hand-authored label
 * table: the contract carries only `labelKey`/`descriptionKey`, and the human
 * strings behind those keys live in frontend copy the backend must not import.
 * A preset with no copy entry still appears, labelled from its own key, so an
 * unfamiliar preset degrades to "unlabelled" rather than "invisible".
 */
function presetsFromContract(contract, presetCopy = {}) {
  const presets = Array.isArray(contract.presentation.namedPresets)
    ? contract.presentation.namedPresets
    : [];
  return Object.freeze(presets
    // A preset the registry does not consider frozen is not offerable.
    .filter((preset) => preset.status === "frozen")
    .map((preset) => {
      const copy = presetCopy[preset.presetKey] || null;
      return Object.freeze({
        presetKey: preset.presetKey,
        version: preset.version,
        label: copy?.label || labelFromPresetKey(preset.presetKey),
        description: copy?.description || "",
        surfaces: Object.freeze([...(preset.surfaceCompatibility || [])]),
        // Carried verbatim so the resolver can expand the preset into concrete
        // operations WITHOUT re-reading the contract, and without the frontend
        // expander (which the backend deliberately does not import).
        entries: Object.freeze((preset.entries || []).map((entry) => Object.freeze({
          surfaceKey: entry.surfaceKey,
          propertyKey: entry.propertyKey,
          value: entry.value,
        }))),
        inherited: Object.freeze([...(preset.inheritance?.inherited || [])]),
        excluded: Object.freeze([...(preset.inheritance?.excluded || [])]),
      });
    }));
}

export function heroPalettesFromCatalog() {
  const catalog = listBuilderCatalog();
  const palettes = catalog?.designOptions?.palettes || [];
  return Object.freeze(palettes.map((palette) => Object.freeze({
    key: palette.key,
    label: palette.label,
    description: palette.description || "",
    bestFor: palette.bestFor || "",
  })));
}

/**
 * The catalog-derived builder values the Creator computes for a recipe, which a
 * generated Verse must match so a described Verse and a hand-built one compile
 * to the same shape.
 *
 * Derived, not transcribed: `styleProfile` and `accentColor` come from the
 * recipe's own catalog entry, and `defaultSurface` follows the Creator's own
 * precedence of recipe key, then archetype default, then `feed`.
 */
export function catalogDefaultsFor({ archetypeKey, recipeKey, fallbackStyleProfile = "editorial" }) {
  const catalog = listBuilderCatalog();
  const archetype = (catalog?.archetypes || []).find((entry) => entry.key === archetypeKey);
  const recipe = (archetype?.recipes || []).find((entry) => entry.key === recipeKey);
  return Object.freeze({
    styleProfile: archetype?.defaults?.styleProfile || fallbackStyleProfile,
    accentColor: recipe?.visual?.accent || archetype?.visual?.accent || null,
    defaultSurface: recipe?.defaultSurfaceKey || archetype?.defaults?.surface || "feed",
  });
}

/**
 * Assemble one recipe's closed choice space.
 *
 * `bounds` and `scaffold` travel ON the choice space rather than beside it. The
 * choice space IS the closed menu, and a recipe's own content bounds are part of
 * that menu — the V1 recon found per-coordinate font allowlists differing inside
 * a single recipe, so assuming they match across recipes would be reckless. The
 * validator therefore never reaches for a shared bound.
 *
 * @param {object} input
 * @param {string} input.recipeId          e.g. `<archetype>.<recipe>`
 * @param {object} input.contract          a production Shape Contract
 * @param {Array}  input.layouts           `[{ id, label, summary, isCanonical }]`
 * @param {string} input.canonicalLayoutId
 * @param {object} [input.presetCopy]
 * @param {object} input.bounds            the recipe's own framing/scaffold bounds
 * @param {object} input.scaffold          `{ supported, noun, pluralNoun, guidance }`
 */
export function assembleChoiceSpace({
  recipeId,
  templateKey = SELF_VERSE_TEMPLATE_KEY,
  contract,
  layouts,
  canonicalLayoutId,
  presetCopy = {},
  bounds,
  scaffold,
  maxOverrides,
}) {
  if (!contract) throw new Error(`assembleChoiceSpace: no contract supplied for ${recipeId}`);
  return Object.freeze({
    recipe: recipeId,
    templateKey,
    contract: Object.freeze({
      recipe: recipeId,
      archetypeKey: contract.identity.archetypeKey,
      recipeKey: contract.identity.recipeKey,
      recipeVersion: contract.identity.recipeVersion,
      contractHash: contract.identity.contractHash,
      contractSchemaVersion: contract.identity.contractSchemaVersion,
      presentationCapabilityVersion: contract.identity.presentationCapabilityVersion,
      // The exact object Design Studio dry-run/apply demand back.
      binding: bindingFromContractIdentity(contract),
    }),
    layouts: Object.freeze(layouts.map((entry) => Object.freeze({
      id: entry.id,
      label: entry.label,
      summary: entry.summary,
      isCanonical: entry.isCanonical === true,
    }))),
    canonicalLayoutId,
    presets: presetsFromContract(contract, presetCopy),
    coordinates: coordinatesFromContract(contract),
    builderEnums: Object.freeze({
      tone: BUILDER_TONES,
      privacy: BUILDER_PRIVACIES,
      heroPalette: heroPalettesFromCatalog(),
    }),
    bounds: Object.freeze({ ...bounds }),
    scaffold: Object.freeze({ ...scaffold }),
    maxOverrides,
  });
}

/**
 * Look up one coordinate. The plan validator's inner loop — kept here so the
 * shape of a coordinate is known in exactly one place.
 */
export function findCoordinate(choiceSpace, surfaceKey, propertyKey) {
  return choiceSpace.coordinates.find((coordinate) =>
    coordinate.surfaceKey === surfaceKey && coordinate.propertyKey === propertyKey) || null;
}

export function findPreset(choiceSpace, presetKey) {
  return choiceSpace.presets.find((preset) => preset.presetKey === presetKey) || null;
}

export function findLayout(choiceSpace, layoutId) {
  return choiceSpace.layouts.find((layout) => layout.id === layoutId) || null;
}

function describeCoordinateBounds(coordinate) {
  if (coordinate.kind === "fontFamily") return `one of: ${coordinate.values.join(", ")}`;
  if (coordinate.kind === "color") return "a #RRGGBB hex colour";
  if (coordinate.kind === "number" || coordinate.kind === "length") {
    return `a number ${coordinate.min}–${coordinate.max} (step ${coordinate.step}${coordinate.unit ? `, ${coordinate.unit}` : ""})`;
  }
  if (coordinate.kind === "paint") {
    return `{"mode":"solid","color":"#RRGGBB"} or a two-stop {"mode":"linear_gradient",...}`;
  }
  return coordinate.kind;
}

/**
 * A compact text rendering of the choice space for a model prompt. It goes in
 * every request, so it is terse by design: identifiers exactly as spelled, plus
 * only the semantic signal needed to choose between them.
 */
export function serializeChoiceSpaceForPrompt(choiceSpace) {
  const lines = [];

  lines.push(`RECIPE: ${choiceSpace.recipe} (contract ${choiceSpace.contract.contractHash})`);

  lines.push("", "LAYOUTS — choose exactly one `layoutId`:");
  for (const layout of choiceSpace.layouts) {
    lines.push(`  ${layout.id}`);
    lines.push(`    "${layout.label}"${layout.isCanonical ? " (canonical)" : ""} — ${layout.summary}`);
  }

  lines.push("", "PRESETS — choose exactly one `presetKey`:");
  for (const preset of choiceSpace.presets) {
    lines.push(`  ${preset.presetKey}`);
    lines.push(`    "${preset.label}" — ${preset.description}`);
  }

  lines.push("", "COORDINATES — the ONLY overridable presentation values:");
  for (const coordinate of choiceSpace.coordinates) {
    lines.push(
      `  ${coordinate.surfaceKey}.${coordinate.propertyKey} — ${describeCoordinateBounds(coordinate)}`,
    );
  }

  lines.push("", "TONE — choose exactly one:", `  ${choiceSpace.builderEnums.tone.join(", ")}`);

  lines.push("", "HERO PALETTE — choose exactly one `heroPalette`:");
  for (const palette of choiceSpace.builderEnums.heroPalette) {
    lines.push(`  ${palette.key} — ${palette.label}: ${palette.description}`);
  }

  return lines.join("\n");
}
