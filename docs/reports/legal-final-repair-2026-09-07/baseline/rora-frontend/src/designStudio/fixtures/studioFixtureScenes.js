// Variant Layer — Design Studio DS-R3 — deterministic fixture scenes.
//
// Everything the Studio needs, assembled from repository truth: the sealed
// synthetic contracts, the real registry catalog, the real control/preview
// loader maps, the recipe-owned copy dictionaries and one strict fixture target
// authority. No network, no storage, no clock, no randomness.

import {
  createRegistryCatalogProjection,
} from "../core/registryCatalog.mjs";
import {
  makeSyntheticSwitchboardOrderedContractSnapshot,
} from "../core/fixtures/syntheticSwitchboardContract.mjs";
import {
  makeSyntheticMinimalStudioContractSnapshot,
} from "../core/fixtures/syntheticMinimalContract.mjs";
import {
  makeSyntheticResourceContractSnapshot,
} from "../core/fixtures/syntheticResourceContract.mjs";
// DS-R5 — the REAL frozen Channel Hub contract, so browser evidence exercises
// production truth rather than a synthetic stand-in. It is read-only here: the
// harness parses the sealed snapshot and stamps, binds and activates nothing.
import {
  makeChannelHubContractSnapshot,
} from "../core/recipes/channelHub/channelHubShapeContract.mjs";
// …and its reviewed successor, so the widened typography and the corrected
// large-text threshold can be exercised in a browser before any Verse is ever
// moved to them. Read-only here too: the harness binds and activates nothing.
import {
  makeChannelHubContractV2Snapshot,
} from "../core/recipes/channelHub/channelHubShapeContractV2.mjs";
import {
  makeReaderV2ContractSnapshot,
} from "../core/recipes/reader/readerShapeContractV2.mjs";
import {
  makeShowcaseContractSnapshot,
} from "../core/recipes/showcase/showcaseShapeContract.mjs";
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
} from "../core/recipes/switchboard/switchboardTokenProjection.mjs";

export const FIXTURE_CONTRACTS = Object.freeze({
  SWITCHBOARD: "switchboard",
  MINIMAL: "minimal",
  // Same minimal recipe identity, plus one optional Resource-backed value, so
  // the honestly-unavailable Resource control has something to certify against.
  RESOURCE: "resource",
  // DS-R5 — the real, frozen, production-registered Channel Hub contract.
  CHANNEL_HUB: "channelHub",
  // Its reviewed successor: same fourteen coordinates, corrected large-text
  // threshold, wider typography.
  CHANNEL_HUB_V2: "channelHubV2",
  // Reader's final successor. Read-only fixture ingestion; no instance binding
  // or persistence authority is present in this harness.
  READER: "reader",
  // Showcase's frozen production contract. The harness remains read-only and
  // fixture-only; it creates no instance binding or persistence authority.
  SHOWCASE: "showcase",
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
        : contractKey === FIXTURE_CONTRACTS.CHANNEL_HUB_V2
          ? makeChannelHubContractV2Snapshot()
          : contractKey === FIXTURE_CONTRACTS.READER
            ? makeReaderV2ContractSnapshot()
            : contractKey === FIXTURE_CONTRACTS.SHOWCASE
              ? makeShowcaseContractSnapshot()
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
  // Both Channel Hub identities share one recipe key, so they share the recipe's
  // own copy and render vocabulary — which is the point: the successor is the
  // same recipe, not a different one.
  const isChannelHub = contractKey === FIXTURE_CONTRACTS.CHANNEL_HUB
    || contractKey === FIXTURE_CONTRACTS.CHANNEL_HUB_V2;
  const isReader = contractKey === FIXTURE_CONTRACTS.READER;
  const isShowcase = contractKey === FIXTURE_CONTRACTS.SHOWCASE;
  const isRealRecipe = isChannelHub || isReader || isShowcase;
  // The real recipe uses its own reviewed vocabulary — the very one the shipped
  // runtime looks up — so browser evidence reads exactly what an owner reads.
  const recipeVocabulary = studioRecipeVocabulary(sealed.identity.recipeKey);
  const materialized = materializeContract({
    contract,
    controlRegistry,
    previewRegistry,
    targetAuthority,
    eligibility,
  });

  // The font and elevation vocabularies are recipe-owned projection data, handed
  // to the shell rather than imported by it.
  const copy = isRealRecipe
    ? createStudioCopy(recipeVocabulary.dictionary, {
      fontStacks: recipeVocabulary.fontStacks,
      shadows: recipeVocabulary.shadows,
      colorSwatches: recipeVocabulary.colorSwatches,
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
    verseName: isChannelHub
      ? "Sample Verse"
      : isReader
        ? "The Ink Archive"
        : isShowcase
          ? "Lumen Studies"
        : copy.label("verse.name"),
    compositionPreviewKey: isRealRecipe
      ? isReader
        ? "reader.compositionPreview.v1"
        : isShowcase
          ? "showcase.compositionPreview.v1"
          : "channelHub.compositionPreview.v1"
      : isMinimal
        ? "synthetic.minimal.canvasPreview.v1"
        : "synthetic.switchboard.compositionPreview.v1",
  });
}
