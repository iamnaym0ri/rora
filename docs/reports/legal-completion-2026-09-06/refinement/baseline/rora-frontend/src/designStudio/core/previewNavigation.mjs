function declaredValues(definition, key) {
  const values = definition?.[key];
  return Object.freeze(Array.isArray(values) ? [...values] : []);
}

// Preview navigation is an exact projection of registry authority. The canvas
// may change how these choices are arranged, but it must not silently hide a
// frame or state that the selected preview declares as supported.
export function declaredPreviewFrames(definition) {
  return declaredValues(definition, "supportedFrames");
}

export function declaredPreviewStates(definition) {
  return declaredValues(definition, "supportedStates");
}
