// Mention token rule:
// capture "@" then every non-space character until whitespace.
const MENTION_TOKEN_REGEX = /@([^\s@]+)/g;

export function tokenizeMentionText(text = "") {
  const source = String(text || "");
  if (!source) return [{ type: "text", text: "" }];

  const tokens = [];
  let cursor = 0;
  for (const match of source.matchAll(MENTION_TOKEN_REGEX)) {
    const index = Number(match.index);
    if (!Number.isFinite(index)) continue;
    if (index > cursor) {
      tokens.push({ type: "text", text: source.slice(cursor, index) });
    }
    const username = String(match[1] || "").replace(/^@/, "");
    const raw = String(match[0] || "");
    tokens.push({
      type: "mention",
      text: raw || (username ? `@${username}` : ""),
      username,
    });
    cursor = index + raw.length;
  }

  if (cursor < source.length) {
    tokens.push({ type: "text", text: source.slice(cursor) });
  }

  return tokens.length > 0 ? tokens : [{ type: "text", text: source }];
}
