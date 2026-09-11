const USERNAME_SEARCH_MAX_LENGTH = 30;
const USERNAME_SEARCH_LIMIT_DEFAULT = 12;
const USERNAME_SEARCH_LIMIT_MAX = 20;
const USERNAME_SEARCH_CHARSET = /^[A-Za-z0-9_.]+$/;

export function normalizeUsernameSearchQuery(value) {
  const query = String(value || "")
    .trim()
    .replace(/^@+/, "")
    .slice(0, USERNAME_SEARCH_MAX_LENGTH);

  if (!query || !USERNAME_SEARCH_CHARSET.test(query)) return "";
  return query.toLowerCase();
}

export function normalizeUsernameSearchLimit(value) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) return USERNAME_SEARCH_LIMIT_DEFAULT;
  return Math.min(parsed, USERNAME_SEARCH_LIMIT_MAX);
}

export function escapeUsernameSearchPattern(value) {
  return String(value || "").replace(/[\\%_]/g, "\\$&");
}

export function rankUsernameMatches(rows = [], query = "", limit = USERNAME_SEARCH_LIMIT_DEFAULT) {
  const needle = normalizeUsernameSearchQuery(query);
  const safeLimit = normalizeUsernameSearchLimit(limit);
  if (!needle) return [];

  return [...(rows || [])]
    .filter((row) => String(row?.username || "").toLowerCase().includes(needle))
    .sort((left, right) => {
      const leftUsername = String(left?.username || "").toLowerCase();
      const rightUsername = String(right?.username || "").toLowerCase();
      const score = (username) => {
        if (username === needle) return 0;
        if (username.startsWith(needle)) return 1;
        return 2;
      };
      const scoreDelta = score(leftUsername) - score(rightUsername);
      if (scoreDelta !== 0) return scoreDelta;
      return leftUsername.localeCompare(rightUsername);
    })
    .slice(0, safeLimit);
}
