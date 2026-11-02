const here = new URL('./', import.meta.url).href;
export async function resolve(specifier, context, next) {
  const parent = context.parentURL || '';
  if (specifier === 'react') return { url: here + 'react-stub.mjs', shortCircuit: true };
  if (parent.endsWith('/platform/useComposerStages.js') && specifier === '../axios.jsx') return { url: here + 'axios-stub.mjs', shortCircuit: true };
  if (parent.endsWith('/platform/useComposerStages.js') && specifier === './browserRecovery.js') return { url: here + 'recovery-stub.mjs', shortCircuit: true };
  return next(specifier, context);
}
