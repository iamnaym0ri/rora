import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import { canonicalizeShapeValue } from "./shapeContractCanonicalize.mjs";
import { assertExactKeys, assertStableKey, isPlainObject, utf8Compare } from "./schemaUtilities.mjs";

function bindingKey(binding) {
  return [
    binding.archetypeKey,
    binding.recipeKey,
    binding.recipeVersion,
    binding.contractSchemaVersion,
    binding.presentationCapabilityVersion,
    binding.contractHash,
  ].join("@");
}

function parseRegistryBinding(input, path) {
  assertExactKeys(input, {
    required: [
      "archetypeKey",
      "recipeKey",
      "recipeVersion",
      "contractSchemaVersion",
      "presentationCapabilityVersion",
      "contractHash",
    ],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE,
  });
  for (const [key, value] of Object.entries(input)) {
    if (typeof value !== "string" || !value) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
        path: `${path}/${key}`,
      });
    }
  }
  return { ...input };
}

// Static reviewed code may contain transform functions; Shape Contracts and
// persisted override documents never do.
export function createCompatibilityUpgradeRegistry(entries = []) {
  if (!Array.isArray(entries)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
      path: "$",
    });
  }
  const normalized = entries.map((entry, index) => {
    const path = `$/${index}`;
    if (!isPlainObject(entry)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, { path });
    }
    assertExactKeys(entry, {
      required: ["upgradeKey", "from", "to", "transform"],
      path,
      code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE,
    });
    if (typeof entry.transform !== "function") {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
        path: `${path}/transform`,
      });
    }
    return {
      upgradeKey: assertStableKey(entry.upgradeKey, `${path}/upgradeKey`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE,
      }),
      from: parseRegistryBinding(entry.from, `${path}/from`),
      to: parseRegistryBinding(entry.to, `${path}/to`),
      transform: entry.transform,
    };
  }).sort((a, b) =>
    utf8Compare(`${a.upgradeKey}:${bindingKey(a.from)}:${bindingKey(a.to)}`,
      `${b.upgradeKey}:${bindingKey(b.from)}:${bindingKey(b.to)}`));
  const byKey = new Map();
  for (const entry of normalized) {
    const key = `${entry.upgradeKey}:${bindingKey(entry.from)}->${bindingKey(entry.to)}`;
    if (byKey.has(key)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
        path: "$",
      });
    }
    byKey.set(key, entry);
  }
  return Object.freeze({
    has(upgradeKey, from, to) {
      return byKey.has(`${upgradeKey}:${bindingKey(from)}->${bindingKey(to)}`);
    },
    upgrade(upgradeKey, from, to, document) {
      const entry = byKey.get(`${upgradeKey}:${bindingKey(from)}->${bindingKey(to)}`);
      if (!entry) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
          path: "$/binding",
        });
      }
      let canonicalInput;
      try {
        canonicalInput = canonicalizeShapeValue(document);
      } catch {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
          path: "$/upgrade",
        });
      }
      let first;
      let deterministic = false;
      try {
        first = entry.transform(JSON.parse(canonicalInput));
        const second = entry.transform(JSON.parse(canonicalInput));
        deterministic = isPlainObject(first)
          && canonicalizeShapeValue(first) === canonicalizeShapeValue(second);
      } catch {
        deterministic = false;
      }
      if (!deterministic) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_COMPATIBILITY_UPGRADE, {
          path: "$/upgrade",
        });
      }
      return first;
    },
  });
}

export const NO_COMPATIBILITY_UPGRADES = createCompatibilityUpgradeRegistry();
