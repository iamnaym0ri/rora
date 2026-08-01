import {
  createPresentationTargetAuthority,
} from "../../../shared/designStudio/logic/presentationResolver.mjs";
import {
  getPresentationSurface,
} from "../../../shared/designStudio/logic/presentationCapabilitySchema.mjs";
import { DesignStudioError } from "./designStudioErrors.js";

const MAX_PAGE = 50;

function adapterKey(recipeKey) {
  return String(recipeKey || "").trim();
}

function cursorFor({ verseId, contractHash, surfaceKey, offset }) {
  return Buffer.from(JSON.stringify({
    v: 1,
    verseId: Number(verseId),
    contractHash,
    surfaceKey,
    offset,
  }), "utf8").toString("base64url");
}

function readCursor(cursor, { verseId, contractHash, surfaceKey }) {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(String(cursor), "base64url").toString("utf8"));
    if (
      parsed?.v !== 1
      || parsed.verseId !== Number(verseId)
      || parsed.contractHash !== contractHash
      || parsed.surfaceKey !== surfaceKey
      || !Number.isSafeInteger(parsed.offset)
      || parsed.offset < 0
    ) {
      throw new Error("bad cursor");
    }
    return parsed.offset;
  } catch {
    throw new DesignStudioError("invalid_request");
  }
}

function allowedScope(surface, kind, entityKind = null) {
  return surface.targetScopes.some((scope) =>
    scope.kind === kind
    && (kind === "group" || kind === "entity" ? scope.entityKind === entityKind : true));
}

function boundedId(value) {
  return typeof value === "string" && value.length >= 1 && value.length <= 128;
}

function contextFromResolved(contract, scope, resolved) {
  if (!resolved || resolved.validated !== true) {
    throw new DesignStudioError("invalid_target");
  }
  const entity = resolved.entity || null;
  const groups = Array.isArray(resolved.groups) ? resolved.groups : [];
  if (
    scope.kind === "entity"
    && (
      !entity
      || entity.kind !== scope.entityKind
      || String(entity.id) !== String(scope.entityId)
      || entity.active !== true
    )
  ) {
    throw new DesignStudioError("invalid_target");
  }
  if (
    scope.kind === "group"
    && !groups.some((group) =>
      group?.kind === scope.groupKind
      && String(group.id) === String(scope.groupId)
      && group.active === true)
  ) {
    throw new DesignStudioError("invalid_target");
  }
  return {
    authorityValidated: true,
    recipeKey: contract.identity.recipeKey,
    surfaceKey: scope.surfaceKey,
    entity,
    groups,
    invalidTargets: Array.isArray(resolved.invalidTargets) ? resolved.invalidTargets : [],
  };
}

export function createTargetAuthorityFactory({ adapters = {} } = {}) {
  const adapterMap = new Map(Object.entries(adapters));

  function recipeAdapter(contract) {
    return adapterMap.get(adapterKey(contract.identity.recipeKey)) || null;
  }

  async function listTargets({
    contract,
    verseId,
    actorUserId,
    surfaceKey,
    cursor = null,
    limit = MAX_PAGE,
  }) {
    const surface = getPresentationSurface(contract, surfaceKey);
    if (!surface) throw new DesignStudioError("invalid_target");
    const boundedLimit = Number.isSafeInteger(Number(limit))
      ? Math.min(MAX_PAGE, Math.max(1, Number(limit)))
      : MAX_PAGE;
    const items = [];
    for (const scope of surface.targetScopes) {
      if (scope.kind === "verse" || scope.kind === "surface") {
        items.push({
          id: `${scope.kind}:${surfaceKey}`,
          labelKey: `designStudio.target.${scope.kind}`,
          scope: { kind: scope.kind, surfaceKey },
        });
      }
    }
    const adapter = recipeAdapter(contract);
    if (adapter && typeof adapter.listTargets === "function") {
      const adapted = await adapter.listTargets({
        verseId,
        actorUserId,
        contract,
        surface,
      });
      for (const item of adapted || []) {
        if (
          !item
          || (item.kind !== "group" && item.kind !== "entity")
          || typeof item.entityKind !== "string"
          || !boundedId(item.id)
          || (
            item.labelText !== undefined
            && (typeof item.labelText !== "string" || item.labelText.length > 160)
          )
          || !allowedScope(surface, item.kind, item.entityKind)
        ) {
          throw new DesignStudioError("invalid_target");
        }
        items.push({
          id: `${item.kind}:${surfaceKey}:${item.entityKind}:${item.id}`,
          labelText: typeof item.labelText === "string" ? item.labelText : item.id,
          ...(item.kind === "entity" && item.parentGroup
            ? {
                parentGroup: {
                  kind: String(item.parentGroup.kind),
                  id: String(item.parentGroup.id),
                },
              }
            : {}),
          scope: item.kind === "group"
            ? {
                kind: "group",
                surfaceKey,
                groupKind: item.entityKind,
                groupId: item.id,
              }
            : {
                kind: "entity",
                surfaceKey,
                entityKind: item.entityKind,
                entityId: item.id,
              },
        });
      }
    }
    const cursorScope = {
      verseId,
      contractHash: contract.contractHash,
      surfaceKey,
    };
    const offset = readCursor(cursor, cursorScope);
    const page = items.slice(offset, offset + boundedLimit);
    const nextOffset = offset + page.length;
    return {
      items: page,
      nextCursor: nextOffset < items.length
        ? cursorFor({ ...cursorScope, offset: nextOffset })
        : null,
    };
  }

  async function resolveScope({ contract, verseId, actorUserId, scope }) {
    const surface = getPresentationSurface(contract, scope?.surfaceKey);
    if (!surface || !allowedScope(surface, scope?.kind, scope?.groupKind || scope?.entityKind)) {
      throw new DesignStudioError("invalid_target");
    }
    if (scope.kind === "verse" || scope.kind === "surface") {
      return {
        authorityValidated: true,
        recipeKey: contract.identity.recipeKey,
        surfaceKey: scope.surfaceKey,
        entity: null,
        groups: [],
        invalidTargets: [],
      };
    }
    const adapter = recipeAdapter(contract);
    if (!adapter || typeof adapter.resolveScope !== "function") {
      throw new DesignStudioError("invalid_target");
    }
    const resolved = await adapter.resolveScope({
      verseId,
      actorUserId,
      contract,
      surface,
      scope,
    });
    return contextFromResolved(contract, scope, resolved);
  }

  async function resolveScopes({ contract, verseId, actorUserId, scopes }) {
    if (!Array.isArray(scopes)) throw new DesignStudioError("invalid_target");
    const contexts = new Array(scopes.length);
    const dynamic = [];
    for (const [index, scope] of scopes.entries()) {
      const surface = getPresentationSurface(contract, scope?.surfaceKey);
      if (!surface || !allowedScope(surface, scope?.kind, scope?.groupKind || scope?.entityKind)) {
        throw new DesignStudioError("invalid_target");
      }
      if (scope.kind === "verse" || scope.kind === "surface") {
        contexts[index] = {
          authorityValidated: true,
          recipeKey: contract.identity.recipeKey,
          surfaceKey: scope.surfaceKey,
          entity: null,
          groups: [],
          invalidTargets: [],
        };
      } else {
        dynamic.push({ index, scope, surface });
      }
    }
    if (dynamic.length === 0) return contexts;
    const adapter = recipeAdapter(contract);
    if (!adapter || typeof adapter.resolveScopes !== "function") {
      throw new DesignStudioError("invalid_target");
    }
    const resolved = await adapter.resolveScopes({
      verseId,
      actorUserId,
      contract,
      targets: dynamic.map(({ scope, surface }) => ({ scope, surface })),
    });
    if (!Array.isArray(resolved) || resolved.length !== dynamic.length) {
      throw new DesignStudioError("invalid_target");
    }
    dynamic.forEach(({ index, scope }, resultIndex) => {
      contexts[index] = contextFromResolved(contract, scope, resolved[resultIndex]);
    });
    return contexts;
  }

  function resolverAuthority(validatedContext) {
    return createPresentationTargetAuthority(() => ({
      validated: true,
      context: validatedContext,
    }));
  }

  return Object.freeze({
    listTargets,
    resolveScope,
    resolveScopes,
    resolverAuthority,
  });
}

export const productionTargetAuthorities = createTargetAuthorityFactory();
