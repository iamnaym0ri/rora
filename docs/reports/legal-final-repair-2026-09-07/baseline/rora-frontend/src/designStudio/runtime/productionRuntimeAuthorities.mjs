// Browser-side revalidation authorities for an authenticated production
// Bootstrap. They are derived only from the production catalog projection so
// runtime validation cannot drift from the registered payload vocabulary or
// pull fixture/test definitions into the lazy Studio chunk.

function productionProfileVocabulary(definitions) {
  const audiencesByField = new Map();
  for (const definition of definitions) {
    if (definition?.testOnly) continue;
    const audiences = Array.isArray(definition.viewers) ? definition.viewers : [];
    for (const field of [
      ...(Array.isArray(definition.requiredFields) ? definition.requiredFields : []),
      ...(Array.isArray(definition.optionalFields) ? definition.optionalFields : []),
    ]) {
      const current = audiencesByField.get(field) || new Set();
      audiences.forEach((audience) => current.add(audience));
      audiencesByField.set(field, current);
    }
  }
  return Object.freeze(Object.fromEntries(
    [...audiencesByField.entries()].map(([field, audiences]) => [
      field,
      Object.freeze({ audiences: Object.freeze([...audiences].sort()) }),
    ]),
  ));
}

export function createProductionRuntimeAuthorities(catalog) {
  const controls = new Map(catalog.controlDefinitions.map((entry) => [entry.key, entry]));
  const previews = new Map(catalog.previewDefinitions.map((entry) => [entry.key, entry]));
  const renderers = new Map(catalog.rendererDefinitions.map((entry) => [entry.key, entry]));
  const payloads = new Map(catalog.profilePayloadDefinitions.map((entry) => [
    `${entry.key}@${entry.version}`,
    entry,
  ]));
  return Object.freeze({
    controlKeyAuthority: Object.freeze({
      has(key, schema) {
        const definition = controls.get(key);
        if (!definition || definition.testOnly || definition.status === "deprecated") return false;
        if (!definition.supportedValueKinds.includes(schema?.kind)) return false;
        return !["number", "length"].includes(schema.kind)
          || definition.supportedUnits.includes(schema.unit);
      },
    }),
    previewKeyAuthority: Object.freeze({
      has(key, recipeKey, surfaceKey) {
        const definition = previews.get(key);
        return !!definition
          && !definition.testOnly
          && definition.recipeCompatibility.includes(recipeKey)
          && definition.surfaceCompatibility.includes(surfaceKey);
      },
    }),
    rendererKeyAuthority: Object.freeze({
      has(key, recipeKey) {
        const definition = renderers.get(key);
        return !!definition
          && !definition.testOnly
          && definition.recipeCompatibility.includes(recipeKey);
      },
    }),
    profilePayloadAuthority: Object.freeze({
      supports(contractKey, version, fields) {
        const definition = payloads.get(`${contractKey}@${version}`);
        if (!definition || definition.testOnly) return false;
        const viewers = Array.isArray(fields?.viewers) ? fields.viewers : [];
        const required = Array.isArray(fields?.required) ? fields.required : [];
        const optional = Array.isArray(fields?.optional) ? fields.optional : [];
        return viewers.every((viewer) => definition.viewers.includes(viewer))
          && required.every((field) => definition.requiredFields.includes(field))
          && optional.every((field) =>
            definition.requiredFields.includes(field)
            || definition.optionalFields.includes(field));
      },
    }),
    safeProfileVocabulary: productionProfileVocabulary(catalog.profilePayloadDefinitions),
  });
}

export const __testables = Object.freeze({ productionProfileVocabulary });
