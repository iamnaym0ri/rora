import {
  createPresentationTargetAuthority,
  resolvePresentation,
} from "../../../shared/designStudio/logic/presentationResolver.mjs";

// The only sanctioned semantic projection from Design Studio state into a
// recipe-owned renderer. It returns values, never CSS/property names. Ineligible
// lanes are absent rather than falling back to another contract or renderer.
export function projectRuntimePresentation({
  eligibility,
  overrideDocument,
  targetContext,
  targetAuthority,
} = {}) {
  if (eligibility?.status !== "available" || !eligibility.contract) return null;
  const contract = eligibility.contract;
  const cache = new Map();
  const active = new Set();
  const resolveContext = (context, authority) => {
    const key = JSON.stringify(context);
    if (cache.has(key)) return cache.get(key);
    if (active.has(key)) return null;
    active.add(key);
    const result = resolvePresentation({
      contract,
      overrideDocument,
      targetContext: context,
      targetAuthority: authority,
      requireTargetAuthority: true,
      effectiveValueProvider: ({ surfaceKey, propertyKey }) => {
        const dependencyContext = {
          authorityValidated: true,
          recipeKey: contract.identity.recipeKey,
          surfaceKey,
          entity: null,
          groups: [],
          invalidTargets: [],
        };
        const dependencyAuthority = createPresentationTargetAuthority(() => ({
          validated: true,
          context: dependencyContext,
        }));
        return resolveContext(dependencyContext, dependencyAuthority)
          ?.properties?.[propertyKey]?.value;
      },
    });
    active.delete(key);
    cache.set(key, result);
    return result;
  };
  const resolved = resolveContext(targetContext, targetAuthority);
  if (!resolved.ok) return null;
  return Object.freeze({
    resolverVersion: resolved.resolverVersion,
    binding: resolved.binding,
    surfaceKey: resolved.target.surfaceKey,
    properties: Object.freeze(Object.fromEntries(
      Object.entries(resolved.properties).map(([key, value]) => [key, value.value]),
    )),
  });
}
