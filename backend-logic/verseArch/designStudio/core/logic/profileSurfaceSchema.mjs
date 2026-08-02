import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import {
  assertArray,
  assertExactKeys,
  assertSafeLiteral,
  assertSemver,
  assertStableKey,
  isPlainObject,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";

export const PROFILE_VIEWER_SCOPES = Object.freeze(["self", "member", "public"]);
export const PROFILE_SIZE_CLASSES = Object.freeze(["compact", "standard", "expanded"]);

const PROFILE_LOGIC_TOKENS = Object.freeze([
  "visibility",
  "privacy",
  "editable",
  "editability",
  "role",
  "badge",
  "status",
  "membership",
  "moderation",
  "field_visibility",
]);

export function isForbiddenProfilePresentationProperty(propertyKey) {
  const normalized = String(propertyKey || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return PROFILE_LOGIC_TOKENS.some((token) => {
    const flatToken = token.replace(/[^a-z0-9]/g, "");
    return normalized === flatToken
      || normalized.startsWith(flatToken)
      || normalized.endsWith(flatToken);
  });
}

function vocabularyEntry(vocabulary, fieldKey) {
  const entry = vocabulary && vocabulary[fieldKey];
  if (!isPlainObject(entry) || !Array.isArray(entry.audiences)) return null;
  return entry;
}

function assertFieldSupported(vocabulary, fieldKey, viewers, path, { required }) {
  const entry = vocabularyEntry(vocabulary, fieldKey);
  if (!entry) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, { path });
  }
  if (required) {
    for (const viewer of viewers) {
      if (!entry.audiences.includes(viewer)) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, { path });
      }
    }
  }
}

function parseOptionalField(input, path, vocabulary, viewers) {
  assertExactKeys(input, {
    required: ["fieldKey", "absence"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const fieldKey = assertStableKey(input.fieldKey, `${path}/fieldKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  assertFieldSupported(vocabulary, fieldKey, viewers, `${path}/fieldKey`, { required: false });
  assertExactKeys(input.absence, {
    required: ["mode"],
    optional: ["fallback"],
    path: `${path}/absence`,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  if (input.absence.mode !== "omit" && input.absence.mode !== "safe_literal") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
      path: `${path}/absence/mode`,
    });
  }
  if (input.absence.mode === "omit") {
    if (Object.prototype.hasOwnProperty.call(input.absence, "fallback")) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
        path: `${path}/absence/fallback`,
      });
    }
    return { fieldKey, absence: { mode: "omit" } };
  }
  if (!Object.prototype.hasOwnProperty.call(input.absence, "fallback")) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
      path: `${path}/absence/fallback`,
    });
  }
  return {
    fieldKey,
    absence: {
      mode: "safe_literal",
      fallback: assertSafeLiteral(input.absence.fallback, `${path}/absence/fallback`),
    },
  };
}

export function parseProfileSurface(
  input,
  {
    recipeKey,
    rendererKeyAuthority,
    profilePayloadAuthority,
    safeProfileVocabulary,
  } = {},
  path = "$",
) {
  assertExactKeys(input, {
    required: [
      "surfaceKey",
      "rendererKey",
      "payloadContractKey",
      "payloadContractVersion",
      "viewerScopes",
      "requiredFields",
      "optionalFields",
      "placementKey",
      "sizeClass",
      "responsiveBehaviorKey",
      "mutablePropertyKeys",
    ],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const surfaceKey = assertStableKey(input.surfaceKey, `${path}/surfaceKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const rendererKey = assertStableKey(input.rendererKey, `${path}/rendererKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_RENDERER_KEY,
  });
  if (
    !rendererKeyAuthority
    || typeof rendererKeyAuthority.has !== "function"
    || rendererKeyAuthority.has(rendererKey, recipeKey) !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_RENDERER_KEY, {
      path: `${path}/rendererKey`,
    });
  }

  assertArray(input.viewerScopes, `${path}/viewerScopes`, {
    min: 1,
    max: PROFILE_VIEWER_SCOPES.length,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  if (input.viewerScopes.some((scope) => !PROFILE_VIEWER_SCOPES.includes(scope))) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
      path: `${path}/viewerScopes`,
    });
  }
  uniqueBy(
    input.viewerScopes,
    (scope) => scope,
    `${path}/viewerScopes`,
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  );
  const viewerScopes = [...input.viewerScopes].sort(utf8Compare);

  assertArray(input.requiredFields, `${path}/requiredFields`, {
    min: 1,
    max: 32,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const requiredFields = input.requiredFields.map((fieldKey, index) => {
    const normalized = assertStableKey(fieldKey, `${path}/requiredFields/${index}`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
    });
    assertFieldSupported(
      safeProfileVocabulary,
      normalized,
      viewerScopes,
      `${path}/requiredFields/${index}`,
      { required: true },
    );
    return normalized;
  }).sort(utf8Compare);
  uniqueBy(
    requiredFields,
    (field) => field,
    `${path}/requiredFields`,
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  );

  assertArray(input.optionalFields, `${path}/optionalFields`, {
    max: 32,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const optionalFields = input.optionalFields
    .map((entry, index) =>
      parseOptionalField(entry, `${path}/optionalFields/${index}`, safeProfileVocabulary, viewerScopes))
    .sort((a, b) => utf8Compare(a.fieldKey, b.fieldKey));
  uniqueBy(
    optionalFields,
    (entry) => entry.fieldKey,
    `${path}/optionalFields`,
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  );
  const requiredSet = new Set(requiredFields);
  if (optionalFields.some((entry) => requiredSet.has(entry.fieldKey))) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
      path: `${path}/optionalFields`,
    });
  }

  assertArray(input.mutablePropertyKeys, `${path}/mutablePropertyKeys`, {
    max: 64,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const mutablePropertyKeys = input.mutablePropertyKeys.map((propertyKey, index) => {
    const normalized = assertStableKey(propertyKey, `${path}/mutablePropertyKeys/${index}`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
    });
    if (isForbiddenProfilePresentationProperty(normalized)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
        path: `${path}/mutablePropertyKeys/${index}`,
      });
    }
    return normalized;
  }).sort(utf8Compare);
  uniqueBy(
    mutablePropertyKeys,
    (propertyKey) => propertyKey,
    `${path}/mutablePropertyKeys`,
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  );

  const payloadContractKey = assertStableKey(input.payloadContractKey, `${path}/payloadContractKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  });
  const payloadContractVersion = assertSemver(
    input.payloadContractVersion,
    `${path}/payloadContractVersion`,
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
  );
  const fieldProjection = {
    viewers: viewerScopes,
    required: requiredFields,
    optional: optionalFields.map((entry) => entry.fieldKey),
  };
  if (
    !profilePayloadAuthority
    || typeof profilePayloadAuthority.supports !== "function"
    || profilePayloadAuthority.supports(
      payloadContractKey,
      payloadContractVersion,
      fieldProjection,
    ) !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
      path: `${path}/payloadContractKey`,
    });
  }

  if (!PROFILE_SIZE_CLASSES.includes(input.sizeClass)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
      path: `${path}/sizeClass`,
    });
  }

  return {
    surfaceKey,
    rendererKey,
    payloadContractKey,
    payloadContractVersion,
    viewerScopes,
    requiredFields,
    optionalFields,
    placementKey: assertStableKey(input.placementKey, `${path}/placementKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD,
    }),
    sizeClass: input.sizeClass,
    responsiveBehaviorKey: assertStableKey(
      input.responsiveBehaviorKey,
      `${path}/responsiveBehaviorKey`,
      { code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD },
    ),
    mutablePropertyKeys,
  };
}
