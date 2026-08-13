// Variant Layer — Design Studio DS-R3 — copy adapter.
//
// Contracts carry stable `labelKey` / `descriptionKey` strings, never human
// prose, so the shell resolves them through an injected dictionary. The shell
// itself contains no recipe vocabulary: if a key is missing the adapter falls
// back to a deterministic humanization of the key's own last segment, which is
// honest (it never invents a different word) and keeps an unknown recipe
// readable instead of showing a raw internal key.

const CAMEL_BOUNDARY = /([a-z0-9])([A-Z])/g;

export function humanizeKey(key) {
  if (typeof key !== "string" || key.length === 0) return "";
  const last = key.split(".").pop() || key;
  const spaced = last
    .replace(CAMEL_BOUNDARY, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!spaced) return "";
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

// The adapter also carries the two render vocabularies a control cannot invent:
// which CSS stack a declared font key means, and which shadow a declared
// elevation key means. Both are recipe-owned knowledge, so they are injected
// here rather than imported — a global control family must never reach into a
// recipe module.
export function createStudioCopy(
  dictionary = {},
  { fontStacks = {}, shadows = {}, colorSwatches = [] } = {},
) {
  const entries = Object.freeze({ ...dictionary });
  const faces = Object.freeze({ ...fontStacks });
  const elevations = Object.freeze({ ...shadows });
  const swatches = Object.freeze(Array.isArray(colorSwatches) ? [...colorSwatches] : []);
  return Object.freeze({
    // Null means "this build cannot render that key", which the control shows
    // as an honest disabled row instead of a silent fallback.
    fontStack(key) {
      return typeof faces[key] === "string" ? faces[key] : null;
    },
    shadow(key) {
      return typeof elevations[key] === "string" ? elevations[key] : "none";
    },
    colorSwatches() {
      return swatches;
    },
    has(key) {
      return typeof key === "string" && Object.prototype.hasOwnProperty.call(entries, key);
    },
    label(key) {
      if (typeof key !== "string") return "";
      const value = entries[key];
      return typeof value === "string" && value.length > 0 ? value : humanizeKey(key);
    },
    // Optional copy: absent means "the contract declared nothing here", which
    // the UI renders as absence rather than as a humanized placeholder.
    optional(key) {
      if (typeof key !== "string") return null;
      const value = entries[key];
      return typeof value === "string" && value.length > 0 ? value : null;
    },
  });
}
