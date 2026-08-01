import {
  DESIGN_PREVIEW_REGISTRY_VERSION,
  createDesignStudioRegistryCatalog,
  deepFreezeRegistryValue,
} from "../../../../shared/designStudio/registryCatalog.mjs";
import {
  failRegistry,
} from "../../../../shared/designStudio/registryDiagnostics.mjs";

function eligible(definition, eligibility) {
  if (eligibility === "test") return true;
  return definition.testOnly !== true
    && definition.status !== "testOnly"
    && definition.status !== "deprecated";
}

function contractCompatible(definition, contract) {
  return !!contract?.identity
    && contract?.compatibility?.previewRegistryVersion === DESIGN_PREVIEW_REGISTRY_VERSION
    && definition.contractCompatibility.shapeContractSchemaVersions
      .includes(contract.identity.contractSchemaVersion)
    && definition.contractCompatibility.presentationCapabilityVersions
      .includes(contract.identity.presentationCapabilityVersion);
}

export function createDesignPreviewRegistry({
  catalogProjection,
  registryVersion = DESIGN_PREVIEW_REGISTRY_VERSION,
  loaderMap = null,
  eligibility = "production",
} = {}) {
  const catalog = createDesignStudioRegistryCatalog(catalogProjection);
  if (
    registryVersion !== DESIGN_PREVIEW_REGISTRY_VERSION
    || catalog.previewRegistryVersion !== registryVersion
  ) {
    failRegistry("unknown_registry_version");
  }
  const definitions = catalog.previewDefinitions.filter((entry) =>
    eligible(entry, eligibility));
  const byKey = new Map(definitions.map((entry) => [entry.key, entry]));
  return Object.freeze({
    version: registryVersion,
    list() {
      return deepFreezeRegistryValue([...definitions]);
    },
    get(key) {
      const definition = byKey.get(key);
      if (!definition) failRegistry("unknown_preview_key", { entryKey: key });
      return definition;
    },
    supports(key, { recipeKey, surfaceKey, contract } = {}) {
      const definition = byKey.get(key);
      return !!definition
        && definition.recipeCompatibility.includes(recipeKey)
        && definition.surfaceCompatibility.includes(surfaceKey)
        && contractCompatible(definition, contract);
    },
    async load(key) {
      const definition = byKey.get(key);
      if (!definition) failRegistry("unknown_preview_key", { entryKey: key });
      const loader = loaderMap?.get?.(definition.loaderKey);
      if (typeof loader !== "function") {
        failRegistry("loader_unavailable", { entryKey: key });
      }
      const loaded = await loader();
      if (loaded?.loaderKey !== definition.loaderKey) {
        failRegistry("loader_key_mismatch", { entryKey: key });
      }
      return Object.freeze({ ...loaded });
    },
  });
}
