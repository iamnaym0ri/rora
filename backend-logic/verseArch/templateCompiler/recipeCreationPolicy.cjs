'use strict';

// Recipe creation lifecycle authority.
//
// Runtime resolution deliberately does not consume this policy: existing
// recipe instances remain fully supported by their exact persisted identity.
// Creator/catalog projections and every new-instance mutation boundary do
// consume it. Re-enabling a recipe is therefore one reviewed source-policy
// change and never requires reconstructing runtime code or data.

const RECIPE_CREATION_RETIRED_CODE = 'recipe_creation_retired';
const RECIPE_CREATION_RETIRED_MESSAGE = 'This recipe is no longer available for new Verses.';
const RECIPE_CREATION_RETIREMENT_REASON = 'retired_from_mvp_creation_2026_08_13';

const RETIRED_RECIPE_IDENTITIES = Object.freeze([
  Object.freeze({
    archetypeKey: 'media_social',
    recipeKey: 'discovery_loop',
    recipeVersion: '1',
    displayName: 'Discovery Loop',
    ownerFacingName: 'Discover',
    lookupNames: Object.freeze(['discovery_loop', 'discovery loop', 'discovery-loop', 'discover']),
  }),
  Object.freeze({
    archetypeKey: 'boards_collections',
    recipeKey: 'collection_atlas',
    recipeVersion: '1',
    displayName: 'Collection Atlas',
    ownerFacingName: 'Collector',
    lookupNames: Object.freeze(['collection_atlas', 'collection atlas', 'collection-atlas', 'collector']),
  }),
  Object.freeze({
    archetypeKey: 'hybrid_club',
    recipeKey: 'hearth',
    recipeVersion: '1',
    displayName: 'Hearth',
    ownerFacingName: 'Hearth',
    lookupNames: Object.freeze(['hearth']),
  }),
  Object.freeze({
    archetypeKey: 'hybrid_club',
    recipeKey: 'open_hours',
    recipeVersion: '1',
    displayName: 'Open Hours',
    ownerFacingName: 'Open Hours',
    lookupNames: Object.freeze(['open_hours', 'open hours', 'open-hours']),
  }),
]);

function normalizeLookupToken(value) {
  return String(value == null ? '' : value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

const RETIRED_BY_LOOKUP = (() => {
  const out = new Map();
  for (const identity of RETIRED_RECIPE_IDENTITIES) {
    for (const name of identity.lookupNames) {
      const token = normalizeLookupToken(name);
      if (!token || (out.has(token) && out.get(token) !== identity)) {
        throw new Error('Recipe creation retirement policy contains an invalid or duplicate lookup name.');
      }
      out.set(token, identity);
    }
  }
  return out;
})();

function readRequestedIdentity(input = {}) {
  const archetypeKey = String(
    input.archetypeKey ?? input.archetype_key ?? input.archetype ?? '',
  ).trim();
  const recipeKey = String(
    input.recipeKey ?? input.recipe_key ?? input.recipe ?? '',
  ).trim();
  const recipeVersion = String(
    input.recipeVersion ?? input.recipe_version ?? input.version ?? '1',
  ).trim() || '1';
  return { archetypeKey, recipeKey, recipeVersion };
}

function evaluateRecipeCreationEligibility(input = {}) {
  const requested = readRequestedIdentity(input);
  if (!requested.recipeKey) {
    return Object.freeze({
      eligible: true,
      lifecycle: 'active',
      requested: Object.freeze(requested),
      identity: null,
    });
  }

  const identity = RETIRED_BY_LOOKUP.get(normalizeLookupToken(requested.recipeKey)) || null;
  if (!identity) {
    return Object.freeze({
      eligible: true,
      lifecycle: 'active',
      requested: Object.freeze(requested),
      identity: null,
    });
  }

  return Object.freeze({
    eligible: false,
    lifecycle: 'creation_retired',
    existingInstanceEligible: true,
    newInstanceEligible: false,
    creatorVisible: false,
    catalogDiscoverable: false,
    migrationTargetEligible: false,
    cloneTargetEligible: false,
    defaultSelectable: false,
    code: RECIPE_CREATION_RETIRED_CODE,
    message: RECIPE_CREATION_RETIRED_MESSAGE,
    reason: RECIPE_CREATION_RETIREMENT_REASON,
    requested: Object.freeze(requested),
    identity,
  });
}

class RecipeCreationRetiredError extends Error {
  constructor(eligibility) {
    super(RECIPE_CREATION_RETIRED_MESSAGE);
    this.name = 'RecipeCreationRetiredError';
    this.code = RECIPE_CREATION_RETIRED_CODE;
    this.statusCode = 409;
    this.publicMessage = RECIPE_CREATION_RETIRED_MESSAGE;
    this.eligibility = eligibility || null;
  }
}

function assertRecipeCreationEligible(input = {}) {
  const eligibility = evaluateRecipeCreationEligibility(input);
  if (!eligibility.eligible) throw new RecipeCreationRetiredError(eligibility);
  return eligibility;
}

module.exports = {
  RECIPE_CREATION_RETIRED_CODE,
  RECIPE_CREATION_RETIRED_MESSAGE,
  RECIPE_CREATION_RETIREMENT_REASON,
  RETIRED_RECIPE_IDENTITIES,
  RecipeCreationRetiredError,
  evaluateRecipeCreationEligibility,
  assertRecipeCreationEligible,
};
