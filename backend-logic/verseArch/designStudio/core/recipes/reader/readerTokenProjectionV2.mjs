// Reader Shape Contract successor token projection.
// The v1 projection remains frozen; this layer adds only the discussion bed
// and its recipe-derived readable roles.

import {
  deriveReaderChrome,
  projectReaderTokens,
} from "./readerTokenProjection.mjs";

export * from "./readerTokenProjection.mjs";

const HEX6 = /^#[0-9A-F]{6}$/i;

function requireHex(value) {
  const normalized = String(value || "").toUpperCase();
  if (!HEX6.test(normalized)) {
    throw new Error("reader token projection: discussion background must be hex6");
  }
  return normalized;
}

export function projectReaderTokensV2(presentation, base) {
  const tokens = projectReaderTokens(presentation, base);
  const discussionBackground = requireHex(
    presentation?.discussion?.discussionBackground
      ?? base?.discussion?.discussionBackground,
  );
  const baseBackground = requireHex(base?.discussion?.discussionBackground);
  const discussion = deriveReaderChrome(discussionBackground);
  const moved = discussionBackground !== baseBackground;

  return {
    ...tokens,
    "--rdz-discussion-bg": discussionBackground,
    ...(moved ? {
      "--rdz-discussion-ink": discussion.tx,
      "--rdz-discussion-dim": discussion.dim,
      "--rdz-discussion-line": discussion.lineStrong,
    } : {}),
  };
}
