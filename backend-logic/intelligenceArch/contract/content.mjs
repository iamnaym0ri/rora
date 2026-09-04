// Intelligence Core — neutral content parts.
//
// Consumers describe WHAT they are sending. Adapters decide how a vendor wants
// to hear it. This exists because aesthetic naming used to build
// `{ type: "image", source: { type: "url", url } }` itself — an Anthropic wire
// object, constructed inside a business rule about naming aesthetics. Adding a
// second provider would have meant editing that business rule, which is exactly
// the coupling the Core is here to remove.

export const PART = Object.freeze({
  TEXT: "text",
  IMAGE_URL: "image_url",
});

export function textPart(text) {
  return Object.freeze({ kind: PART.TEXT, text: String(text ?? "") });
}

export function imageUrlPart(url) {
  return Object.freeze({ kind: PART.IMAGE_URL, url: String(url ?? "") });
}

export function isContentPart(part) {
  if (!part || typeof part !== "object") return false;
  if (part.kind === PART.TEXT) return typeof part.text === "string";
  if (part.kind === PART.IMAGE_URL) return typeof part.url === "string";
  return false;
}

/**
 * Which capabilities a content list requires.
 *
 * This is what lets the Core refuse BEFORE spending: a route that sends an
 * image to a model without vision is a paid failure today, and a preflight
 * refusal here. Text-only success must never mark such a route healthy.
 */
export function requiredCapabilitiesFor(content) {
  const required = new Set();
  for (const part of content || []) {
    if (part?.kind === PART.IMAGE_URL) required.add("vision");
  }
  return Object.freeze([...required]);
}

/** Normalize a consumer's content into a frozen ordered list. */
export function normalizeContent(content) {
  if (typeof content === "string") return Object.freeze([textPart(content)]);
  if (!Array.isArray(content)) return Object.freeze([]);
  return Object.freeze(content.filter(isContentPart));
}
