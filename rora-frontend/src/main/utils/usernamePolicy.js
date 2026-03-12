const USERNAME_CHARSET_REGEX = /^[A-Za-z0-9_.]+$/;
const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;
const OFFICIAL_USERNAME = "rora";
const LEET_CHAR_MAP = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
};
const RESERVED_IMPERSONATION_NORMALIZED = new Set([
  "rora",
  "roraofficial",
  "officialrora",
]);

function normalizeForImpersonationCheck(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[013457]/g, (char) => LEET_CHAR_MAP[char] || char)
    .replace(/[._]/g, "");
}

export function validateUsername(username) {
  if (typeof username !== "string") {
    return {
      ok: false,
      code: "invalid_username_charset",
      message: "Username must be a string.",
    };
  }

  if (username !== username.trim() || /\s/.test(username)) {
    return {
      ok: false,
      code: "invalid_username_charset",
      message: "Username cannot contain whitespace.",
    };
  }

  if (username.length < MIN_USERNAME_LENGTH || username.length > MAX_USERNAME_LENGTH) {
    return {
      ok: false,
      code: "invalid_username_length",
      message: `Username must be between ${MIN_USERNAME_LENGTH} and ${MAX_USERNAME_LENGTH} characters.`,
    };
  }

  if (!USERNAME_CHARSET_REGEX.test(username)) {
    return {
      ok: false,
      code: "invalid_username_charset",
      message: "Username may only contain letters, numbers, underscores, and periods.",
    };
  }

  if (username.startsWith(".")) {
    return {
      ok: false,
      code: "invalid_username_starts_with_period",
      message: "Username may not start with a period.",
    };
  }

  if (username.endsWith(".")) {
    return {
      ok: false,
      code: "invalid_username_ends_with_period",
      message: "Username may not end with a period.",
    };
  }

  const lower = username.toLowerCase();
  const normalized = normalizeForImpersonationCheck(username);
  if (lower === OFFICIAL_USERNAME && username !== OFFICIAL_USERNAME) {
    return {
      ok: false,
      code: "invalid_username_reserved",
      message: "That username is reserved. Please choose another.",
    };
  }
  const triesToImpersonateOfficial =
    lower !== OFFICIAL_USERNAME && (
      RESERVED_IMPERSONATION_NORMALIZED.has(normalized) ||
      normalized.includes("roraofficial") ||
      normalized.includes("officialrora")
    );
  if (triesToImpersonateOfficial) {
    return {
      ok: false,
      code: "invalid_username_reserved",
      message: "That username is reserved. Please choose another.",
    };
  }

  return { ok: true, code: null, message: "" };
}
