import { deepFreezeRegistryValue } from "./registryCatalog.mjs";
import { parseSafePreviewEnvelope } from "./previewEnvelope.mjs";

export function createPreviewViewModel({
  previewDefinition,
  envelope,
} = {}) {
  const safe = parseSafePreviewEnvelope(envelope, previewDefinition);
  return deepFreezeRegistryValue({
    previewKey: previewDefinition.key,
    previewVersion: previewDefinition.version,
    surfaceKey: safe.surfaceKey,
    frameKey: safe.frameKey,
    stateKey: safe.stateKey,
    fixtureOnly: true,
    fixture: safe.fixture,
    resolvedPresentation: safe.resolvedPresentation,
    localDraft: safe.localDraft,
    propertySourceDiagnostics: safe.propertySourceDiagnostics,
    supported: safe.resolvedPresentation?.ok === true
      && safe.stateKey !== "unsupported",
    mutationAuthority: null,
    transportAuthority: null,
  });
}

