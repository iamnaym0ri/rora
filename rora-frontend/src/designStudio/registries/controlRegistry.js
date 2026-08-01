import {
  DESIGN_CONTROL_REGISTRY_VERSION,
  createDesignStudioRegistryCatalog,
  deepFreezeRegistryValue,
} from "../../../../shared/designStudio/registryCatalog.mjs";
import {
  failRegistry,
} from "../../../../shared/designStudio/registryDiagnostics.mjs";
import {
  resolveControlCompatibility,
} from "../../../../shared/designStudio/controlCompatibility.mjs";

function eligible(definition, eligibility) {
  if (eligibility === "test") return true;
  return definition.testOnly !== true
    && definition.status !== "testOnly"
    && definition.status !== "deprecated";
}

export function createDesignControlRegistry({
  catalogProjection,
  registryVersion = DESIGN_CONTROL_REGISTRY_VERSION,
  loaderMap = null,
  eligibility = "production",
} = {}) {
  const catalog = createDesignStudioRegistryCatalog(catalogProjection);
  if (
    registryVersion !== DESIGN_CONTROL_REGISTRY_VERSION
    || catalog.controlRegistryVersion !== registryVersion
  ) {
    failRegistry("unknown_registry_version");
  }
  const definitions = catalog.controlDefinitions.filter((entry) =>
    eligible(entry, eligibility));
  const byKey = new Map(definitions.map((entry) => [entry.key, entry]));
  return Object.freeze({
    version: registryVersion,
    list() {
      return deepFreezeRegistryValue([...definitions]);
    },
    get(key) {
      const definition = byKey.get(key);
      if (!definition) failRegistry("unknown_control_key", { entryKey: key });
      return definition;
    },
    supports(property, options = {}) {
      const definition = byKey.get(property?.controlKey);
      return resolveControlCompatibility({
        definition,
        property,
        registryVersion,
        eligibility,
        ...options,
      });
    },
    async load(key) {
      const definition = byKey.get(key);
      if (!definition) failRegistry("unknown_control_key", { entryKey: key });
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

