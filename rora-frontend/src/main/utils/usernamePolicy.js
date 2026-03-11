const USERNAME_CHARSET_REGEX = /^[A-Za-z0-9_.]+$/;
const MIN_USERNAME_LENGTH = 3;
const MAX_USERNAME_LENGTH = 30;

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

  return { ok: true, code: null, message: "" };
}

