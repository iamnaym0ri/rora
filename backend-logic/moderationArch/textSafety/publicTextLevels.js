import { readFileSync } from "node:fs";
import { normalizeText } from "./textScreening.js";

/**
 * Public text, levels 2 and 3 (owner, 25 Nov 2026, #2836: "we filter extreme
 * content while we moderately allow some swearing").
 *
 *   level 1  the extreme-only term list (textScreening.js), checked first by
 *            the caller: slurs, hate speech, threats, "kys"-type harassment;
 *   level 2  refused when aimed at someone: swearing used as a direct insult at
 *            a person ("fuck you", "you're a piece of shit", a vulgar label after
 *            you / your / an @mention), and graphic sexual language;
 *   level 3  everyday swearing passes, within a density limit: a text of at
 *            least DENSITY.MIN_SWEARS swear words that are more than
 *            DENSITY.MIN_SHARE of its words is refused with a friendly message.
 *
 * Only public text reaches this (textPolicy.js): a DM or an invite-only Verse
 * is never checked. Every refusal is shown in place; nothing is held and no
 * person reads it. Logs carry the rule and the list version, never the text.
 *
 * The lexicon (levels/public-levels.json) is small on purpose: phrase and
 * proximity patterns per language (en, es, fr, de, ja, ko, zh-Hant). A rule
 * pairs words of ONE language. Fails closed: a lexicon that cannot be loaded
 * throws, and the caller refuses the write as text_screening_unavailable.
 */

export const PUBLIC_TEXT_REFUSALS = Object.freeze({ AIMED: "aimed_at_someone", LESS_SWEARING: "less_swearing" });
export const AIMED_MESSAGE = "This looks aimed at someone. Rora doesn't allow insults or sexual comments directed at people.";
export const LESS_SWEARING_MESSAGE = "Try that with a little less swearing.";
export const PUBLIC_TEXT_MESSAGES = Object.freeze({
  [PUBLIC_TEXT_REFUSALS.AIMED]: AIMED_MESSAGE,
  [PUBLIC_TEXT_REFUSALS.LESS_SWEARING]: LESS_SWEARING_MESSAGE,
});

/** The proposal (#2836): a label within 4 words of its target, a curse or a body word within 2, density 3+ swear words over half the words. */
export const LEVEL_THRESHOLDS = Object.freeze({ AIM_GAP: 4, CURSE_GAP: 2, BODY_GAP: 2 });
export const DENSITY = Object.freeze({ MIN_SWEARS: 3, MIN_SHARE: 0.5 });

const LEXICON_FILE = new URL("./levels/public-levels.json", import.meta.url);
const CATEGORIES = ["targets", "possessives", "swear", "labels", "curses", "aimed", "sexual", "body"];
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HANGUL = /\p{Script=Hangul}/u;
const KATAKANA_ONLY = /^[\p{Script=Katakana}ー]+$/u;
const NOT_LETTER = "[^\\p{L}\\p{N}\\p{M}]+";
const MENTION = /(?<![\p{L}\p{N}_])@[\p{L}\p{N}_][\p{L}\p{N}_.]*/gu;
const APOSTROPHES = /[’‘ʼ`´]/g;
const segmenter = new Intl.Segmenter("und", { granularity: "word" });

/** The same normalisation as the extreme list, with one apostrophe. */
export function normalizeLevelText(value) {
  return normalizeText(value).replace(APOSTROPHES, "'");
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * One lexicon entry. Latin-script words match whole (a trailing * also matches
 * the word's continuations); Hangul needs a word start and may carry a
 * particle (targets match whole); Japanese and Chinese must start where a
 * segmented word starts, and a katakana-only or one-character entry must also
 * end where one ends (クソ never matches inside やくそく, 操 never inside 操作).
 */
export function compileLevelEntry(raw, { category = "swear" } = {}) {
  let text = normalizeLevelText(raw).trim();
  const stem = text.endsWith("*");
  if (stem) text = text.slice(0, -1).trim();
  if (!text || text.length > 80) throw new Error("public_text_level_entry_invalid");
  const body = text.split(" ").map(escapeRegExp).join(NOT_LETTER);
  const strict = category === "targets" || category === "possessives";
  if (CJK.test(text)) {
    return { pattern: new RegExp(body, "gu"), alignStart: true,
      alignEnd: !stem && !strict && (KATAKANA_ONLY.test(text) || [...text].length === 1) };
  }
  const head = "(?<![\\p{L}\\p{N}\\p{M}])";
  const tail = stem ? "[\\p{L}\\p{M}]*" : (HANGUL.test(text) && !strict ? "" : "(?![\\p{L}\\p{N}\\p{M}])");
  return { pattern: new RegExp(`${head}${body}${tail}`, "gu"), alignStart: false, alignEnd: false };
}

export function compileLexicon(lexicon) {
  if (!lexicon || typeof lexicon.languages !== "object") throw new Error("public_text_levels_invalid");
  const languages = [];
  for (const [lang, entry] of Object.entries(lexicon.languages)) {
    const compiled = { lang };
    for (const category of CATEGORIES) {
      if (!Array.isArray(entry[category])) throw new Error("public_text_levels_invalid");
      compiled[category] = entry[category].map((raw) => compileLevelEntry(raw, { category }));
    }
    compiled.bridge = new Set((entry.bridge || []).map((w) => normalizeLevelText(w).trim()));
    compiled.curseNot = new Set((entry.curseNot || []).map((w) => normalizeLevelText(w).trim()));
    languages.push(Object.freeze(compiled));
  }
  return Object.freeze({ version: String(lexicon.version || "unversioned"), languages: Object.freeze(languages) });
}

let cached = null;
export function loadPublicTextLevels({ file = LEXICON_FILE, read = (f) => readFileSync(f, "utf8") } = {}) {
  if (cached && file === LEXICON_FILE) return cached;
  const compiled = compileLexicon(JSON.parse(read(file)));
  if (file === LEXICON_FILE) cached = compiled;
  return compiled;
}

/** The text's words, as Intl.Segmenter finds them (CJK by dictionary). */
function wordsOf(text) {
  const words = [];
  for (const s of segmenter.segment(text)) if (s.isWordLike) words.push({ text: s.segment, start: s.index, end: s.index + s.segment.length });
  return words;
}

/** The index of the word that holds `offset`, or of the next word after it. */
function wordAt(words, offset) {
  for (let i = 0; i < words.length; i += 1) if (words[i].end > offset) return i;
  return words.length;
}

function find(entries, text, words, starts, ends) {
  const out = [];
  for (const entry of entries) {
    entry.pattern.lastIndex = 0;
    let m;
    while ((m = entry.pattern.exec(text))) {
      if (!m[0]) { entry.pattern.lastIndex += 1; continue; }
      const start = m.index;
      const end = start + m[0].length;
      if (entry.alignStart && !starts.has(start)) continue;
      if (entry.alignEnd && !ends.has(end)) continue;
      out.push({ start, end, first: wordAt(words, start), last: wordAt(words, end - 1) });
    }
  }
  return out;
}

/**
 * `b` comes after `a` with at most `gap` words between them, and every word
 * between is a bridge word ("a", "such", "stupid", "es", "は", ...) or a swear
 * word ("you stupid fucking ...").
 */
function bridged(a, b, words, bridge, swearWords, gap) {
  if (b.start <= a.start) return false;
  if (b.first <= a.last) return true;
  if (b.first - a.last - 1 > gap) return false;
  for (let i = a.last + 1; i < b.first; i += 1) if (!bridge.has(words[i].text) && !swearWords.has(i)) return false;
  return true;
}

function anyPair(lefts, rights, test) {
  for (const a of lefts) for (const b of rights) if (test(a, b)) return true;
  return false;
}

/** Non-overlapping vulgar matches (a longer phrase wins over a word inside it). */
function swearMatches(all) {
  const sorted = [...all].sort((x, y) => x.start - y.start || (y.end - y.start) - (x.end - x.start));
  const kept = [];
  let reach = -1;
  for (const m of sorted) if (m.start >= reach) { kept.push(m); reach = m.end; }
  return kept;
}

/**
 * Levels 2 and 3 for one string. Returns null (allowed) or
 * { refusal, rule, lang?, swears?, words? }; `rule` is insult, sexual or density.
 */
export function publicTextLevelOf(raw, { levels = loadPublicTextLevels(), density = true } = {}) {
  const text = normalizeLevelText(raw);
  if (!text.trim()) return null;
  const words = wordsOf(text);
  const starts = new Set(words.map((w) => w.start));
  const ends = new Set(words.map((w) => w.end));
  const mentions = [];
  MENTION.lastIndex = 0;
  for (let m; (m = MENTION.exec(text));) mentions.push({ start: m.index, end: m.index + m[0].length, first: wordAt(words, m.index + 1), last: wordAt(words, m.index + m[0].length - 1) });
  const vulgar = [];
  for (const lang of levels.languages) {
    const at = (category) => find(lang[category], text, words, starts, ends);
    const swear = at("swear"); const labels = at("labels"); const curses = at("curses");
    const aimed = at("aimed"); const sexual = at("sexual"); const body = at("body");
    vulgar.push(...swear, ...labels, ...curses, ...aimed, ...sexual, ...body);
    if (aimed.length) return { refusal: PUBLIC_TEXT_REFUSALS.AIMED, rule: "insult", lang: lang.lang };
    if (sexual.length) return { refusal: PUBLIC_TEXT_REFUSALS.AIMED, rule: "sexual", lang: lang.lang };
    if (!labels.length && !curses.length && !body.length) continue;
    const persons = [...at("targets"), ...mentions];
    const owners = [...persons, ...at("possessives")];
    const swearWords = new Set();
    for (const m of [...swear, ...labels, ...curses]) for (let i = m.first; i <= m.last; i += 1) swearWords.add(i);
    const near = (gap) => (a, b) => bridged(a, b, words, lang.bridge, swearWords, gap);
    if (anyPair(persons, labels, near(LEVEL_THRESHOLDS.AIM_GAP))) return { refusal: PUBLIC_TEXT_REFUSALS.AIMED, rule: "insult", lang: lang.lang };
    const liveCurses = curses.filter((c) => c.first === 0 || !lang.curseNot.has(words[c.first - 1]?.text));
    if (anyPair(liveCurses, owners, near(LEVEL_THRESHOLDS.CURSE_GAP))) return { refusal: PUBLIC_TEXT_REFUSALS.AIMED, rule: "insult", lang: lang.lang };
    if (anyPair(owners, body, near(LEVEL_THRESHOLDS.BODY_GAP))) return { refusal: PUBLIC_TEXT_REFUSALS.AIMED, rule: "sexual", lang: lang.lang };
  }
  if (!density) return null; // a name (#2840): levels 1 and 2 only
  const swears = swearMatches(vulgar).length;
  if (swears >= DENSITY.MIN_SWEARS && swears > DENSITY.MIN_SHARE * words.length) {
    return { refusal: PUBLIC_TEXT_REFUSALS.LESS_SWEARING, rule: "density", swears, words: words.length };
  }
  return null;
}

/**
 * Levels 2 and 3 over every string a write carries: an aimed text anywhere
 * wins over a dense one. null, or { refusal, rule, message, version }.
 * Density never applies to a name (#2840): `density: false` for every string,
 * or `names` (a Set) for the strings that are names in a mixed write.
 */
export function publicTextLevel(values, { levels = loadPublicTextLevels(), density = true, names = null } = {}) {
  const texts = (Array.isArray(values) ? values : [values]).filter((v) => typeof v === "string" && v.trim());
  let dense = null;
  for (const text of texts) {
    const hit = publicTextLevelOf(text, { levels, density: density && !(names && names.has(text)) });
    if (!hit) continue;
    if (hit.refusal === PUBLIC_TEXT_REFUSALS.AIMED) return { ...hit, message: AIMED_MESSAGE, version: levels.version };
    dense ||= hit;
  }
  return dense ? { ...dense, message: LESS_SWEARING_MESSAGE, version: levels.version } : null;
}
