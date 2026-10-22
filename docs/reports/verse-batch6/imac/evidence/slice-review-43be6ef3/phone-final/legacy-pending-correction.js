// Isolated response setup only; no product file, artifact, or real-origin storage changes.
if (location.origin !== 'capacitor://b6-reader-fixture.local' || !window.__B6_DEVICE_FIXTURE__) throw Error('Isolated fixture required');
const entry = [...document.scripts].map(s => s.src).find(s => s.includes('/assets/index-DP0ids28.js'));
if (!entry) throw Error('Exact installed fixture entry required');
// The verified entry imports axios from this exact already-loaded vendor chunk.
const module = await import(new URL("./vendor-CxHVryf5.js", entry).href);
const axios = Object.values(module).find(value => value?.defaults && typeof value.request === 'function' && typeof value.defaults.adapter === 'function');
if (!axios || typeof axios.defaults.adapter !== 'function') throw Error('Existing fixture adapter not found');
if (window.__B6_LEGACY_PENDING_CORRECTION__) throw Error('Correction already installed; inspect state rather than wrapping twice');
const original = axios.defaults.adapter;
const changes = [];
axios.defaults.adapter = async config => {
  const response = await original(config); // Preserves the existing deny-all-external/write guards.
  const path = new URL(config.url, 'https://fixture.invalid').pathname;
  const legacy = /^\/verses\/(9708|9709)\/recipeState$/.exec(path);
  if (String(config.method || 'get').toUpperCase() === 'GET' && legacy) {
    changes.push({ path, beforePresentation: response.data.recipe_state.presentation, afterPresentation: appearances[legacy[1]], designStudioAuthorityUnchanged: true });
    return { ...response, data: { ...response.data, recipe_state: { ...response.data.recipe_state, presentation: appearances[legacy[1]] } } };
  }
  if (String(config.method || 'get').toUpperCase() === 'GET' && /^\/verses\/(9708|9709)\/design\/visuals$/.test(path)) {
    changes.push({ path, before: response.data.pending, after: { hero: { admission: { state: 'awaiting_review' } } } });
    return { ...response, data: { ...response.data, pending: { hero: { admission: { state: 'awaiting_review' } } } } };
  }
  return response;
};
window.__B6_LEGACY_PENDING_CORRECTION__ = { changes, restore() { axios.defaults.adapter = original; delete window.__B6_LEGACY_PENDING_CORRECTION__; } };
return { installed: true, exactEntry: entry, paths: ['/verses/9708/design/visuals','/verses/9709/design/visuals','/verses/9708/recipeState','/verses/9709/recipeState'], method: 'GET only', originalTransportGuardRetained: true, bindingNotAdded: true };
