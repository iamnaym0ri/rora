// Variant Layer — Design Studio DS-R3 — deterministic fixture target authority.
//
// DS-R3 has no actor or Verse authority. This stands in for the future server
// hook with a fixed, synthetic target vocabulary, and it is deliberately strict:
// a group or channel coordinate that this fixture did not declare is refused,
// so the client can never invent an ID or a hierarchy. Real target discovery is
// DS-R4 work.

import {
  createPresentationTargetAuthority,
} from "../../../../shared/designStudio/logic/presentationResolver.mjs";

// Synthetic identities only. No real room, channel, member or Verse exists.
export const FIXTURE_TARGETS = Object.freeze({
  group: Object.freeze([
    Object.freeze({ kind: "room", id: "room-studio", labelText: "Studio" }),
  ]),
  entity: Object.freeze([
    Object.freeze({
      kind: "channel",
      id: "channel-lounge",
      labelText: "lounge",
      parentGroup: Object.freeze({ kind: "room", id: "room-studio" }),
    }),
  ]),
});

export function createFixtureTargetAuthority() {
  const groupIds = new Set(FIXTURE_TARGETS.group.map((entry) => `${entry.kind}:${entry.id}`));
  const entityIds = new Set(FIXTURE_TARGETS.entity.map((entry) => `${entry.kind}:${entry.id}`));

  const authority = createPresentationTargetAuthority((context, contract) => {
    if (!context || context.recipeKey !== contract.identity.recipeKey) {
      return { validated: false };
    }
    const surface = contract.presentation.surfaces
      .find((entry) => entry.surfaceKey === context.surfaceKey);
    if (!surface) return { validated: false };
    if (context.entity && !entityIds.has(`${context.entity.kind}:${context.entity.id}`)) {
      return { validated: false };
    }
    for (const group of context.groups || []) {
      if (!groupIds.has(`${group.kind}:${group.id}`)) return { validated: false };
    }
    return { validated: true, context: { ...context, authorityValidated: true } };
  });

  return Object.freeze({
    version: authority.version,
    validate: authority.validate,
    listTargets({ scopeKind, entityKind }) {
      const pool = scopeKind === "group" ? FIXTURE_TARGETS.group : FIXTURE_TARGETS.entity;
      return pool
        .filter((entry) => entry.kind === entityKind)
        .map((entry) => ({ ...entry }));
    },
    parentGroupFor(entityId) {
      const entry = FIXTURE_TARGETS.entity.find((candidate) => candidate.id === entityId);
      return entry?.parentGroup ? { ...entry.parentGroup } : null;
    },
  });
}
