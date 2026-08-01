// Variant Layer — Design Studio DS-R3 — deterministic fixture scenes.
//
// Everything the Studio needs, assembled from repository truth: the sealed
// synthetic contracts, the real registry catalog, the real control/preview
// loader maps, the recipe-owned copy dictionaries and one strict fixture target
// authority. No network, no storage, no clock, no randomness.

import {
  createRegistryCatalogProjection,
} from "../../../../shared/designStudio/registryCatalog.mjs";
import {
  makeSyntheticSwitchboardOrderedContractSnapshot,
} from "../../../../shared/designStudio/fixtures/syntheticSwitchboardContract.mjs";
import {
  makeSyntheticMinimalStudioContractSnapshot,
} from "../../../../shared/designStudio/fixtures/syntheticMinimalContract.mjs";
import {
  makeSyntheticResourceContractSnapshot,
} from "../../../../shared/designStudio/fixtures/syntheticResourceContract.mjs";
// DS-R5 — the REAL frozen Channel Hub contract, so browser evidence exercises
// production truth rather than a synthetic stand-in. It is read-only here: the
// harness parses the sealed snapshot and stamps, binds and activates nothing.
import {
  makeChannelHubContractSnapshot,
} from "../../../../shared/designStudio/recipes/channelHub/channelHubShapeContract.mjs";
import {
  studioRecipeVocabulary,
} from "../registries/studioRecipeCopy.js";
import { createDesignControlRegistry } from "../registries/controlRegistry.js";
import { createDesignPreviewRegistry } from "../registries/previewRegistry.js";
import { createStudioControlLoaderMap } from "../registries/studioControlLoaders.js";
import { createStudioPreviewLoaderMap } from "../registries/studioFixturePreviewLoaders.js";
import { materializeContract } from "../state/designStudioMaterializer.js";
import { createStudioCopy } from "../state/designStudioCopy.js";
import { createFixtureTargetAuthority } from "./studioTargetAuthority.js";
import {
  MINIMAL_COPY,
  SWITCHBOARD_COPY,
} from "./studioCopyDictionaries.js";
import { MINIMAL_SPECIMEN, NIGHT_SIGNAL } from "./previewContent.js";
import {
  SWITCHBOARD_ELEVATION_SHADOWS,
  SWITCHBOARD_FONT_STACKS,
} from "../../../../shared/designStudio/recipes/switchboard/switchboardTokenProjection.mjs";

export const FIXTURE_CONTRACTS = Object.freeze({
  SWITCHBOARD: "switchboard",
  MINIMAL: "minimal",
  // Same minimal recipe identity, plus one optional Resource-backed value, so
  // the honestly-unavailable Resource control has something to certify against.
  RESOURCE: "resource",
  // DS-R5 — the real, frozen, production-registered Channel Hub contract.
  CHANNEL_HUB: "channelHub",
});

// Deliberate breakages, so every failure state in the atlas has a real cause
// rather than a hand-drawn mock.
export const FIXTURE_FAULTS = Object.freeze({
  UNKNOWN_CONTROL: "unknownControl",
  MISSING_PREVIEW: "missingPreview",
  LOADER_FAILURE: "loaderFailure",
  CONTRAST_FAILURE: "contrastFailure",
  CONTRAST_INDETERMINATE: "contrastIndeterminate",
});

function faultedLoaderMap(base, fault) {
  if (fault !== FIXTURE_FAULTS.LOADER_FAILURE) return base;
  return Object.freeze({
    listKeys: base.listKeys,
    invocations: base.invocations,
    get() {
      return null;
    },
  });
}

// A Studio build whose registry does not offer one entry the contract declares.
//
// This is the honest shape of "unknown key": the contract stays fully valid and
// sealed — a contract can never declare a control or preview its own authority
// refused — while THIS Studio's catalog projection lacks the entry, exactly as
// an older client would. Mutating the sealed contract instead would only prove
// that an invalid contract is invalid.
function faultedCatalog(projection, fault) {
  if (fault === FIXTURE_FAULTS.UNKNOWN_CONTROL) {
    return {
      ...projection,
      controlDefinitions: projection.controlDefinitions
        .filter((entry) => entry.key !== "shadow.preset.v1"),
    };
  }
  if (fault === FIXTURE_FAULTS.MISSING_PREVIEW) {
    return {
      ...projection,
      previewDefinitions: projection.previewDefinitions
        .filter((entry) => entry.key !== "synthetic.switchboard.preview.verse_shell.v1"),
    };
  }
  return projection;
}

export function buildFixtureScene({
  contractKey = FIXTURE_CONTRACTS.SWITCHBOARD,
  fault = null,
  eligibility = "test",
} = {}) {
  const sealed = contractKey === FIXTURE_CONTRACTS.MINIMAL
    ? makeSyntheticMinimalStudioContractSnapshot()
    : contractKey === FIXTURE_CONTRACTS.RESOURCE
      ? makeSyntheticResourceContractSnapshot()
      : contractKey === FIXTURE_CONTRACTS.CHANNEL_HUB
        ? makeChannelHubContractSnapshot()
        : makeSyntheticSwitchboardOrderedContractSnapshot();

  // The contract is always the sealed, validated one. Faults live in the
  // Studio's registry projection, never in the contract.
  const contract = sealed;

  const catalogProjection = faultedCatalog(createRegistryCatalogProjection(), fault);
  const controlLoaders = createStudioControlLoaderMap();
  const previewLoaders = faultedLoaderMap(createStudioPreviewLoaderMap(), fault);

  const controlRegistry = createDesignControlRegistry({
    catalogProjection,
    loaderMap: controlLoaders,
    eligibility,
  });
  const previewRegistry = createDesignPreviewRegistry({
    catalogProjection,
    loaderMap: previewLoaders,
    eligibility,
  });
  const targetAuthority = createFixtureTargetAuthority();

  const isMinimal = contractKey === FIXTURE_CONTRACTS.MINIMAL
    || contractKey === FIXTURE_CONTRACTS.RESOURCE;
  const isChannelHub = contractKey === FIXTURE_CONTRACTS.CHANNEL_HUB;
  // The real recipe uses its own reviewed vocabulary — the very one the shipped
  // runtime looks up — so browser evidence reads exactly what an owner reads.
  const channelHubVocabulary = studioRecipeVocabulary(sealed.identity.recipeKey);
  const materialized = materializeContract({
    contract,
    controlRegistry,
    previewRegistry,
    targetAuthority,
    eligibility,
  });

  // The font and elevation vocabularies are recipe-owned projection data, handed
  // to the shell rather than imported by it.
  const copy = isChannelHub
    ? createStudioCopy(channelHubVocabulary.dictionary, {
      fontStacks: channelHubVocabulary.fontStacks,
      shadows: channelHubVocabulary.shadows,
    })
    : createStudioCopy(isMinimal ? MINIMAL_COPY : SWITCHBOARD_COPY, {
      fontStacks: SWITCHBOARD_FONT_STACKS,
      shadows: SWITCHBOARD_ELEVATION_SHADOWS,
    });

  return Object.freeze({
    contractKey,
    fault,
    contract,
    sealedContract: sealed,
    materialized,
    controlRegistry,
    previewRegistry,
    controlLoaders,
    previewLoaders,
    targetAuthority,
    copy,
    previewContent: isMinimal ? MINIMAL_SPECIMEN : NIGHT_SIGNAL,
    verseName: isChannelHub ? "Sample Verse" : copy.label("verse.name"),
    compositionPreviewKey: isChannelHub
      ? "channelHub.compositionPreview.v1"
      : isMinimal
        ? "synthetic.minimal.canvasPreview.v1"
        : "synthetic.switchboard.compositionPreview.v1",
  });
}
