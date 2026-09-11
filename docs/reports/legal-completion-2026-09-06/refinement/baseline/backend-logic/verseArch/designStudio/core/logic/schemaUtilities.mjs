import { compareUtf8Bytes } from "./utf8.mjs";
import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";

export const STABLE_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9]*(?:[._:-][A-Za-z0-9]+)*$/;
export const CANONICAL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export const SEMVER_PATTERN = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;

export function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function assertPlainObject(value, path, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT) {
  if (!isPlainObject(value)) failPresentation(code, { path });
  return value;
}

export function assertExactKeys(
  value,
  { required = [], optional = [], path = "$", code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT } = {},
) {
  assertPlainObject(value, path, code);
  const allowed = new Set([...required, ...optional]);
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) failPresentation(code, { path: `${path}/${key}` });
  }
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) failPresentation(code, { path: `${path}/${key}` });
  }
}

export function assertStableKey(
  value,
  path,
  { max = 120, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT } = {},
) {
  if (
    typeof value !== "string"
    || value.length < 1
    || value.length > max
    || !STABLE_KEY_PATTERN.test(value)
  ) {
    failPresentation(code, { path });
  }
  return value;
}

export function assertCanonicalId(
  value,
  path,
  code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
) {
  if (typeof value !== "string" || !CANONICAL_ID_PATTERN.test(value)) {
    failPresentation(code, { path });
  }
  return value;
}

export function assertSemver(value, path, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT) {
  if (typeof value !== "string" || !SEMVER_PATTERN.test(value)) failPresentation(code, { path });
  return value;
}

export function assertBoundedString(
  value,
  path,
  { min = 0, max = 512, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT } = {},
) {
  if (typeof value !== "string" || value.length < min || value.length > max) {
    failPresentation(code, { path });
  }
  return value;
}

export function assertBoolean(value, path, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT) {
  if (typeof value !== "boolean") failPresentation(code, { path });
  return value;
}

export function assertFiniteNumber(
  value,
  path,
  { min = -Number.MAX_VALUE, max = Number.MAX_VALUE, code = PRESENTATION_DIAGNOSTIC_CODES.OUT_OF_BOUNDS_VALUE } = {},
) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    failPresentation(code, { path });
  }
  return Object.is(value, -0) ? 0 : value;
}

export function assertArray(
  value,
  path,
  { min = 0, max = 128, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT } = {},
) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    failPresentation(code, { path });
  }
  return value;
}

export function uniqueBy(items, selector, path, code = PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT) {
  const seen = new Set();
  for (const item of items) {
    const key = selector(item);
    if (seen.has(key)) failPresentation(code, { path });
    seen.add(key);
  }
  return items;
}

export function utf8Compare(a, b) {
  return compareUtf8Bytes(a, b);
}

// Free-text is allowed only for safe, bounded profile fallbacks. It is never
// interpreted as markup, CSS, a URL, code, a module, or a selector.
export function assertSafeLiteral(value, path, { max = 160 } = {}) {
  assertBoundedString(value, path, { min: 1, max });
  const hostile = [
    /[<>`{}]/,
    /(?:javascript|data|vbscript|https?|file):/i,
    /(?:^|[\s;])(?:import|export|function|eval|class)\b/i,
    /(?:url|var|calc)\s*\(/i,
    /(?:^|[\s])(?:from|require)\s*\(/i,
    /[.#][a-z][a-z0-9_-]*\s*\{/i,
    /(?:^|\/)\.\.(?:\/|$)/,
    /\.(?:c?js|mjs|jsx|tsx|css|html?)$/i,
  ];
  if (hostile.some((pattern) => pattern.test(value))) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path });
  }
  return value;
}
