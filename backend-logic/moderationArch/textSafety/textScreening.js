import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * PS-SAFE-API-011: text screening BEFORE delivery (owner decision, 29 Oct).
 *
 * Tiers:
 *   refuse - slurs and threats: the write is refused, nothing is stored;
 *   hold   - borderline: kept from delivery for review (the hold path ships
 *            with the curated term lists; until then no term is in this tier).
 *
 * Matching:
 *   - languages written with spaces: WHOLE WORDS (a term never matches inside
 *     a longer word), Unicode-aware, after NFKC + case folding;
 *   - Japanese and Chinese (Han, Hiragana, Katakana): WHOLE-TERM matching, the
 *     term as written, since those scripts have no word boundaries.
 *
 * Fails closed: a term list that cannot be loaded or parsed throws, and the
 * gate refuses the write with `text_screening_unavailable` (no write).
 */

export const TEXT_SCREENING_CODES = Object.freeze({
  REFUSED: "content_refused",
  HELD: "content_held",
  UNAVAILABLE: "text_screening_unavailable",
});
export const TEXT_SCREENING_TIERS = Object.freeze({ REFUSE: "refuse", HOLD: "hold" });
/** Where text is screened (owner decision, 25 Nov 2026; resolved per write by textPolicy.js). */
export const TEXT_POLICIES = Object.freeze({ NONE: "none", EXTREME: "extreme" });

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
// Korean is written with spaces, but particles attach to the word (짱깨가,
// 짱깨는): a Hangul term needs a word START but may be followed by a particle.
const HANGUL = /\p{Script=Hangul}/u;
const ZERO_WIDTH = /[​-‍⁠﻿­]/g;
// The operator file (canaries, owner additions) and the curated per-language
// lists (coordinator decision 29 Oct; sources and licences in
// terms/THIRD_PARTY_NOTICES.md). Every file must load, or screening fails closed.
export const TERM_FILE_NAMES = Object.freeze(["operator", "en", "es", "fr", "de", "ja", "ko", "zh-Hant"]);
const TERM_FILES = TERM_FILE_NAMES.map((name) => new URL(`./terms/${name}.json`, import.meta.url));

export function normalizeText(value) {
  return String(value ?? "").normalize("NFKC").replace(ZERO_WIDTH, "").toLocaleLowerCase("und").replace(/\s+/g, " ");
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function compileTerm(entry) {
  const term = normalizeText(entry?.term).trim();
  const tier = entry?.tier;
  if (!term || term.length > 200) throw new Error("text_screening_term_invalid");
  if (tier !== TEXT_SCREENING_TIERS.REFUSE && tier !== TEXT_SCREENING_TIERS.HOLD) throw new Error("text_screening_tier_invalid");
  const wholeTerm = CJK.test(term);
  const hangul = !wholeTerm && HANGUL.test(term);
  const pattern = wholeTerm
    ? new RegExp(escapeRegExp(term), "u")
    : hangul
      ? new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${escapeRegExp(term)}`, "u")
      : new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${escapeRegExp(term)}(?![\\p{L}\\p{N}\\p{M}])`, "u");
  // A term without an id gets an opaque one: logs and audits carry ids only,
  // so an id must never be the term itself (011-C).
  const id = entry.id ? String(entry.id) : `term:${createHash("sha256").update(term).digest("hex").slice(0, 16)}`;
  return Object.freeze({ id, tier, lang: entry.lang || "any", wholeTerm, pattern });
}

export function compileTermList(lists) {
  const compiled = [];
  for (const list of lists) {
    if (!list || !Array.isArray(list.terms)) throw new Error("text_screening_list_invalid");
    for (const entry of list.terms) compiled.push(compileTerm(entry));
  }
  return Object.freeze(compiled);
}

let cached = null;
export function loadTermList({ files = TERM_FILES, read = (f) => readFileSync(f, "utf8") } = {}) {
  if (cached && files === TERM_FILES) return cached;
  const lists = files.map((file) => JSON.parse(read(file)));
  const compiled = compileTermList(lists);
  const versions = lists.map((l) => String(l.version || "unversioned"));
  const result = Object.freeze({ terms: compiled, versions });
  if (files === TERM_FILES) cached = result;
  return result;
}

/**
 * Screen one or more strings. Returns the strictest tier found: refuse beats
 * hold beats allow. `matched` holds term ids only (never the text), for audit.
 */
export function screenText(values, { termList = loadTermList() } = {}) {
  const texts = (Array.isArray(values) ? values : [values]).filter((v) => typeof v === "string" && v.trim());
  let decision = "allow";
  const matched = new Set();
  for (const raw of texts) {
    const text = normalizeText(raw);
    for (const term of termList.terms) {
      if (!term.pattern.test(text)) continue;
      matched.add(term.id);
      if (term.tier === TEXT_SCREENING_TIERS.REFUSE) decision = "refuse";
      else if (decision === "allow") decision = "hold";
    }
  }
  return { decision, matched: [...matched], versions: termList.versions };
}
