import { compareUtf8Bytes } from "./utf8.mjs";
// Variant Layer — Design Studio DS-R1 — canonical JSON.
//
// Rules:
//   * object keys sort by raw UTF-8 byte order;
//   * array order is preserved (schema normalizers sort semantic sets first);
//   * JSON string escaping is the ECMAScript JSON representation;
//   * finite numbers only; -0 normalizes to 0;
//   * undefined, functions, symbols, bigint, non-plain objects and cycles fail.
//
// Config Core's existing canonicalizer intentionally accepts integers only.
// Presentation contracts also need bounded finite decimals (contrast ratios,
// focal points, and semantic measurements), so DS-R1 owns this separate,
// dormant canonicalizer instead of weakening the live Config Core contract.

export class ShapeCanonicalizationError extends Error {
  constructor(message, path = "$") {
    super("Shape Contract canonicalization failed.");
    this.name = "ShapeCanonicalizationError";
    this.code = "invalid_contract";
    this.path = path || "$";
    this.internalReason = message;
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function byUtf8Bytes(a, b) {
  return compareUtf8Bytes(a, b);
}

function encodeString(value) {
  return JSON.stringify(value);
}

function canonicalizeInner(value, path, seen) {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "string") return encodeString(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new ShapeCanonicalizationError("non-finite number", path);
    }
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (typeof value === "undefined" || typeof value === "function" || typeof value === "symbol") {
    throw new ShapeCanonicalizationError(`unsupported ${typeof value}`, path);
  }
  if (typeof value === "bigint") {
    throw new ShapeCanonicalizationError("unsupported bigint", path);
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) throw new ShapeCanonicalizationError("cyclic array", path);
    seen.add(value);
    const out = value.map((entry, index) => canonicalizeInner(entry, `${path}/${index}`, seen));
    seen.delete(value);
    return `[${out.join(",")}]`;
  }
  if (!isPlainObject(value)) {
    throw new ShapeCanonicalizationError("unsupported object", path);
  }
  if (seen.has(value)) throw new ShapeCanonicalizationError("cyclic object", path);
  seen.add(value);
  const out = Object.keys(value)
    .sort(byUtf8Bytes)
    .map((key) => {
      if (value[key] === undefined) {
        throw new ShapeCanonicalizationError("undefined object member", `${path}/${key}`);
      }
      return `${encodeString(key)}:${canonicalizeInner(value[key], `${path}/${key}`, seen)}`;
    });
  seen.delete(value);
  return `{${out.join(",")}}`;
}

export function canonicalizeShapeValue(value) {
  return canonicalizeInner(value, "$", new Set());
}

export function compareCanonicalStrings(a, b) {
  return compareUtf8Bytes(a, b);
}

export function deepFreezeShapeValue(value, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) deepFreezeShapeValue(child, seen);
  return Object.freeze(value);
}

