// Outreach draft preview — small pure helpers shared by the preview renderers.

const NOOP = () => {};

/**
 * An action surface where every action is a no-op unless named in `overrides`.
 * The preview's roots call dozens of actions; none of them may reach the
 * network, the URL or history, so anything not explicitly local does nothing.
 */
export function makeInertActions(overrides = {}) {
  return new Proxy(overrides, {
    get(target, prop) {
      if (Object.prototype.hasOwnProperty.call(target, prop)) return target[prop];
      return NOOP;
    },
  });
}

/** The banner's expiry date, in the viewer's own locale. */
export function formatPreviewExpiry(expiresAt) {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" }).format(date);
}
