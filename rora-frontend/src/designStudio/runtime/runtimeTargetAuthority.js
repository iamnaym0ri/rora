import {
  createPresentationTargetAuthority,
} from "../../../../shared/designStudio/logic/presentationResolver.mjs";

function coordinate(kind, entityKind, id) {
  return `${kind}:${entityKind || ""}:${id || ""}`;
}

export function createRuntimeTargetAuthority(targetPages = {}) {
  const all = Object.values(targetPages).flatMap((page) =>
    Array.isArray(page?.items) ? page.items : []);
  const known = new Map();
  for (const item of all) {
    const scope = item?.scope;
    if (scope?.kind === "group") {
      known.set(coordinate("group", scope.groupKind, scope.groupId), item);
    } else if (scope?.kind === "entity") {
      known.set(coordinate("entity", scope.entityKind, scope.entityId), item);
    }
  }

  const resolver = createPresentationTargetAuthority((context, contract) => {
    if (!context || context.recipeKey !== contract.identity.recipeKey) {
      return { validated: false };
    }
    const surface = contract.presentation.surfaces
      .find((entry) => entry.surfaceKey === context.surfaceKey);
    if (!surface) return { validated: false };
    if (context.entity) {
      const key = coordinate("entity", context.entity.kind, context.entity.id);
      if (!known.has(key)) return { validated: false };
    }
    for (const group of context.groups || []) {
      const key = coordinate("group", group.kind, group.id);
      if (!known.has(key)) return { validated: false };
    }
    return {
      validated: true,
      context: { ...context, authorityValidated: true },
    };
  });

  return Object.freeze({
    version: resolver.version,
    validate: resolver.validate,
    listTargets({ surfaceKey, scopeKind, entityKind }) {
      const page = targetPages[surfaceKey];
      return (Array.isArray(page?.items) ? page.items : [])
        .filter((item) => {
          const scope = item?.scope;
          if (scopeKind === "group") {
            return scope?.kind === "group" && scope.groupKind === entityKind;
          }
          return scope?.kind === "entity" && scope.entityKind === entityKind;
        })
        .map((item) => {
          const scope = item.scope;
          return {
            id: scopeKind === "group" ? scope.groupId : scope.entityId,
            labelText: item.labelText || item.labelKey || item.id,
            ...(item.parentGroup ? { parentGroup: item.parentGroup } : {}),
          };
        });
    },
    parentGroupFor(entityId) {
      const item = [...known.values()].find((candidate) =>
        candidate?.scope?.kind === "entity"
        && candidate.scope.entityId === entityId);
      return item?.parentGroup || null;
    },
  });
}
