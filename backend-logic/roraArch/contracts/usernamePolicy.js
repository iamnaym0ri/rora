/**
 * Username Policy — Server-side validation per the authoritative policy.
 *
 * Allowed characters: A-Z, a-z, 0-9, underscore (_), period (.)
 * Length: 3–30 (inclusive)
 * May NOT start with period
 * May NOT end with period
 * May start/end with underscore
 * Case-insensitive uniqueness (enforced at DB level)
 */

const USERNAME_CHARSET_REGEX = /^[A-Za-z0-9_.]+$/;
const MIN_LENGTH = 3;
const MAX_LENGTH = 30;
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

/**
 * Validate a username against the policy.
 *
 * @param {string} username - Raw username input
 * @returns {{ valid: boolean, code?: string, message?: string }}
 */
export function validateUsername(username) {
  if (typeof username !== "string") {
    return { valid: false, code: "invalid_username_charset", message: "Username must be a string." };
  }

  // Reject if trimming changes the value (leading/trailing whitespace)
  if (username !== username.trim()) {
    return { valid: false, code: "invalid_username_charset", message: "Username must not have leading or trailing whitespace." };
  }

  // Length check
  if (username.length < MIN_LENGTH || username.length > MAX_LENGTH) {
    return {
      valid: false,
      code: "invalid_username_length",
      message: `Username must be between ${MIN_LENGTH} and ${MAX_LENGTH} characters.`,
    };
  }

  // Character set check
  if (!USERNAME_CHARSET_REGEX.test(username)) {
    return {
      valid: false,
      code: "invalid_username_charset",
      message: "Username may only contain letters (A-Z, a-z), digits (0-9), underscores (_), and periods (.).",
    };
  }

  // Position rules
  if (username.startsWith(".")) {
    return {
      valid: false,
      code: "invalid_username_starts_with_period",
      message: "Username may not start with a period.",
    };
  }

  if (username.endsWith(".")) {
    return {
      valid: false,
      code: "invalid_username_ends_with_period",
      message: "Username may not end with a period.",
    };
  }

  const lower = username.toLowerCase();
  const normalized = normalizeForImpersonationCheck(username);
  if (lower === OFFICIAL_USERNAME && username !== OFFICIAL_USERNAME) {
    return {
      valid: false,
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
      valid: false,
      code: "invalid_username_reserved",
      message: "That username is reserved. Please choose another.",
    };
  }

  return { valid: true };
}

/**
 * Validate email format (basic).
 *
 * @param {string} email
 * @returns {{ valid: boolean, code?: string, message?: string }}
 */
export function validateEmail(email) {
  if (typeof email !== "string" || !email.trim()) {
    return { valid: false, code: "invalid_email", message: "Email is required." };
  }

  // Basic email format check — not full RFC 5322, but sufficient for beta
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) {
    return { valid: false, code: "invalid_email", message: "Invalid email format." };
  }

  return { valid: true };
}

/**
 * Validate password strength (beta minimum).
 *
 * @param {string} password
 * @returns {{ valid: boolean, code?: string, message?: string }}
 */
export function validatePassword(password) {
  if (typeof password !== "string" || !password) {
    return { valid: false, code: "invalid_password", message: "Password is required." };
  }

  if (password.length < 8) {
    return {
      valid: false,
      code: "invalid_password_length",
      message: "Password must be at least 8 characters.",
    };
  }

  return { valid: true };
}
