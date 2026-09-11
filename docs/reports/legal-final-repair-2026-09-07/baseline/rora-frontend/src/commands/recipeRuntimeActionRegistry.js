// Generation-scoped recipe runtime actions.
//
// Command providers emit semantic intents through verseNav. The active recipe
// Runtime Model registers the handlers for one exact (recipe, Verse,
// generation) coordinate. No global DOM event is involved.

let nextGeneration = 1;
let nextDispatch = 1;
const registrations = new Map();

function keyOf(recipeKey, verseId) {
  const recipe = String(recipeKey || "").trim();
  const verse = String(verseId || "").trim();
  return recipe && verse ? `${recipe}\0${verse}` : null;
}

export function createRecipeRuntimeGeneration() {
  const generation = nextGeneration;
  nextGeneration += 1;
  return generation;
}

export function registerRecipeRuntimeActions({ recipeKey, verseId, generation, actions }) {
  const key = keyOf(recipeKey, verseId);
  if (!key || !Number.isSafeInteger(generation) || generation <= 0 || !actions || typeof actions !== "object") {
    return () => {};
  }
  const prior = registrations.get(key);
  if (prior && prior.generation > generation) return () => {};
  const token = Symbol(key);
  const record = { token, generation, actions: { ...actions }, consumed: new Set() };
  registrations.set(key, record);
  return () => {
    const current = registrations.get(key);
    if (current?.token === token) registrations.delete(key);
  };
}

export function dispatchRecipeRuntimeAction({ recipeKey, verseId, action, payload, dispatchId }) {
  const key = keyOf(recipeKey, verseId);
  const record = key ? registrations.get(key) : null;
  const handler = record?.actions?.[String(action || "").trim()];
  if (typeof handler !== "function") return { handled: false, reason: "unavailable" };
  const id = String(dispatchId || `runtime-${nextDispatch++}`);
  if (record.consumed.has(id)) return { handled: true, replayed: true };
  record.consumed.add(id);
  // Bound duplicate suppression to the lifetime of this mounted generation.
  if (record.consumed.size > 128) {
    const oldest = record.consumed.values().next().value;
    record.consumed.delete(oldest);
  }
  handler(payload || {});
  return { handled: true, replayed: false };
}

export function __resetRecipeRuntimeActionRegistryForTests() {
  registrations.clear();
  nextGeneration = 1;
  nextDispatch = 1;
}

