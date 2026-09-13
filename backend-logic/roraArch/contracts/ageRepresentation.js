// AGE REPRESENTATION — read a birthday's consequences from whatever the row carries.
//
// A row may hold the plaintext date (off/dual), the sealed date with its
// derivatives (dual/sealed), or nothing. Every caller that used to run
// `validateBirthDate(row.birth_date)` asks this instead, so the same build
// enforces the same rules in every rollout mode without ever decrypting on a
// request path. Nothing here returns a date.

import { validateBirthDate } from "./birthdayPolicy.js";

/** `{ known, valid, code, isMinor }` for a row with `birth_date` and/or `age_band`/`is_minor`. */
export function readAgeStatus(row, now = new Date()) {
  if (row?.birth_date) {
    const result = validateBirthDate(row.birth_date, now);
    return { known: true, valid: result.valid, code: result.code || null, message: result.message || null, isMinor: result.valid ? isMinorFromDate(row.birth_date, now) : null };
  }
  if (row?.birth_date_enc && typeof row.age_band === "string") {
    if (row.age_band === "under_16") return { known: true, valid: false, code: "age_requirement_not_met", message: "You must be at least 16 to use Rora.", isMinor: true };
    return { known: true, valid: true, code: null, message: null, isMinor: row.is_minor === true };
  }
  return { known: false, valid: false, code: "birthday_required", message: "Add your birthday to continue.", isMinor: null };
}

function isMinorFromDate(birthDate, now) {
  const today = now.toISOString().slice(0, 10);
  return Number(today.slice(0, 4)) - Number(String(birthDate).slice(0, 4)) - (today.slice(5) < String(birthDate).slice(5) ? 1 : 0) < 18;
}

/** Columns a request path should select instead of the date itself. */
export const AGE_STATUS_COLUMNS = "birth_date, birth_date_enc, age_band, is_minor, eligibility_review_required";
